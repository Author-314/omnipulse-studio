-- Run once in Supabase SQL Editor. No browser role can read publisher grants.
create table if not exists public.studio_jobs (
 id uuid primary key, owner_id text not null, account_id text not null,
 destination text not null, platform text not null check(platform in ('youtube','instagram','facebook')),
 payload jsonb not null, credential text, run_at timestamptz not null, created_at timestamptz default now(),
 state text not null default 'scheduled' check(state in ('scheduled','processing','submitted','failed','checking','uncertain','paused')),
 claimed_at timestamptz, remote_id text, container text, error text, attempts integer not null default 0
);
create index if not exists studio_jobs_due on public.studio_jobs(state, run_at);
create index if not exists studio_jobs_owner on public.studio_jobs(owner_id,account_id);
alter table public.studio_jobs enable row level security;
revoke all on public.studio_jobs from public, anon, authenticated;
grant select, insert, update, delete on public.studio_jobs to service_role;

create or replace function public.claim_studio_jobs()
returns setof public.studio_jobs language plpgsql security invoker set search_path='' as $$
begin
 update public.studio_jobs set state='uncertain',error='Transfer interrupted. Check the platform before resubmitting.',credential=null
 where state='processing' and claimed_at<now()-interval '10 minutes';
 return query
 with due as (
 select id from public.studio_jobs where state in ('scheduled','checking') and run_at<=now()
 order by run_at limit 3 for update skip locked
 )
 update public.studio_jobs j set state='processing',claimed_at=now(),attempts=j.attempts+1
 from due where j.id=due.id returning j.*;
end $$;
revoke all on function public.claim_studio_jobs() from public,anon,authenticated;
grant execute on function public.claim_studio_jobs() to service_role;

create table if not exists public.studio_tickets (
 id uuid primary key, owner_id text not null, email text not null, subject text not null,
 message text not null, created_at timestamptz default now(), reply text
);
alter table public.studio_tickets enable row level security;
revoke all on public.studio_tickets from public, anon, authenticated;
grant select, insert, delete, update on public.studio_tickets to service_role;
create index if not exists studio_tickets_owner on public.studio_tickets(owner_id);
