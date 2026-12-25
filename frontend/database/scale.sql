-- Apply after queue.sql. All RPCs are server-only and use static SQL.
begin;

create index if not exists studio_jobs_owner_time on public.studio_jobs(owner_id,run_at,id);
create index if not exists studio_tickets_owner_time on public.studio_tickets(owner_id,created_at desc,id);
create index if not exists channel_snapshots_channel_time on public.channel_snapshots(channel_id,captured_at desc);

create table if not exists public.studio_schedule_requests (
  owner_id text not null,
  request_key uuid not null,
  fingerprint text not null,
  response jsonb,
  created_at timestamptz not null default now(),
  primary key (owner_id,request_key)
);
alter table public.studio_schedule_requests enable row level security;
revoke all on public.studio_schedule_requests from public,anon,authenticated;
grant select,insert,update,delete on public.studio_schedule_requests to service_role;

create or replace function public.studio_enqueue(p_owner text,p_key uuid,p_fingerprint text,p_jobs jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  saved public.studio_schedule_requests%rowtype;
  output jsonb;
begin
  insert into public.studio_schedule_requests(owner_id,request_key,fingerprint)
    values (p_owner,p_key,p_fingerprint) on conflict do nothing;
  select * into strict saved from public.studio_schedule_requests
    where owner_id=p_owner and request_key=p_key for update;
  if saved.fingerprint<>p_fingerprint then return jsonb_build_object('conflict',true); end if;
  if saved.response is not null then return jsonb_build_object('schedules',saved.response); end if;

  with inserted as (
    insert into public.studio_jobs(id,owner_id,account_id,destination,platform,payload,run_at,credential)
    select j.id,p_owner,j.account_id,j.destination,j.platform,j.payload,j.run_at,j.credential
      from jsonb_to_recordset(p_jobs) as j(id uuid,account_id text,destination text,platform text,payload jsonb,run_at timestamptz,credential text)
    returning id,account_id,platform,payload,state,run_at,error,remote_id
  )
  select coalesce(jsonb_agg(to_jsonb(inserted)),'[]'::jsonb) into output from inserted;
  update public.studio_schedule_requests set response=output where owner_id=p_owner and request_key=p_key;
  return jsonb_build_object('schedules',output);
end $$;

create or replace function public.studio_schedule_page(p_owner text,p_after_at timestamptz,p_after_id uuid,p_limit int,p_search text)
returns table(id uuid,account_id text,platform text,payload jsonb,state text,run_at timestamptz,error text,remote_id text)
language sql stable security invoker set search_path='' as $$
 select j.id,j.account_id,j.platform,j.payload,j.state,j.run_at,j.error,j.remote_id
 from public.studio_jobs j
 where j.owner_id=p_owner and (p_after_at is null or (j.run_at,j.id)>(p_after_at,p_after_id))
   and (p_search='' or strpos(lower(concat_ws(' ',j.payload->>'title',j.platform,j.state)),lower(p_search))>0)
 order by j.run_at,j.id limit greatest(1,least(101,p_limit))
$$;

create or replace function public.studio_snapshots(p_rows jsonb)
returns integer language plpgsql security invoker set search_path='' as $$
declare
  snapshot record;
  total integer := 0;
  inserted integer;
begin
  for snapshot in
    select * from jsonb_to_recordset(p_rows) as s(channel_id text,views bigint,subscribers bigint,video_count bigint) order by channel_id
  loop
    perform pg_advisory_xact_lock(hashtextextended(snapshot.channel_id,67648));
    insert into public.channel_snapshots(channel_id,views,subscribers,video_count,captured_at)
      select snapshot.channel_id,snapshot.views,snapshot.subscribers,snapshot.video_count,clock_timestamp()
      where not exists (
        select 1 from public.channel_snapshots
        where channel_id=snapshot.channel_id and captured_at>clock_timestamp()-interval '55 seconds'
      );
    get diagnostics inserted=row_count;
    total:=total+inserted;
  end loop;
  return total;
end $$;

revoke all on function public.studio_enqueue(text,uuid,text,jsonb),public.studio_schedule_page(text,timestamptz,uuid,int,text),public.studio_snapshots(jsonb) from public,anon,authenticated;
grant execute on function public.studio_enqueue(text,uuid,text,jsonb),public.studio_schedule_page(text,timestamptz,uuid,int,text),public.studio_snapshots(jsonb) to service_role;

create table if not exists public.studio_rate_windows (
  bucket text primary key,
  hits integer not null,
  expires_at timestamptz not null
);
alter table public.studio_rate_windows enable row level security;
revoke all on public.studio_rate_windows from public,anon,authenticated;
grant select,insert,update,delete on public.studio_rate_windows to service_role;
create index if not exists studio_rate_expiry on public.studio_rate_windows(expires_at);
create or replace function public.studio_take_rate(p_bucket text)
returns integer language sql security invoker set search_path='' as $$
  insert into public.studio_rate_windows(bucket,hits,expires_at)
  values(p_bucket,1,date_trunc('minute',now())+interval '1 minute')
  on conflict (bucket) do update set
    hits=case when public.studio_rate_windows.expires_at<=now() then 1 else least(public.studio_rate_windows.hits+1,1000000) end,
    expires_at=excluded.expires_at
  returning hits
$$;
revoke all on function public.studio_take_rate(text) from public,anon,authenticated;
grant execute on function public.studio_take_rate(text) to service_role;
commit;
