# Napkin Runbook

## Curation Rules
- Re-prioritize on every read.
- Keep recurring, high-value notes only.
- Max 10 items per category.
- Each item includes date + "Do instead".

## Execution & Validation (Highest Priority)
1. **[2026-12-23] GitHub MCP Server appears missing after chat compaction or on a new turn**
   Do instead: call `lookup_skills` for the GitHub MCP Server skill AND/OR `retriever:expand_tools` on `push_files` before ever claiming GitHub is unavailable or falling back to local git commands.
2. **[2026-12-23] Always verify live Vercel production routes after pushing**
   Do instead: poll every modified route (`/`, `/dashboard`, `/accounts`, `/analytics/hub_overview`, `/scheduler`, `/how-to`, `/api/health`) until the new build is live and confirm HTTP 200 before claiming success.
3. **[2026-12-23] Check shared component props across all tabs before pushing**
   Do instead: inspect `OverviewTab`, `ContentTab`, and `AudienceTab` together when editing `DateRangeControl` or `DeltaBadge` so optional props don't break Next.js TypeScript builds.

## User Directives
1. **[2026-12-23] Zero purple, violet, indigo, aurora, or gradient classes anywhere**
   Do instead: enforce pure monochrome obsidian (`#09090b`, `#111113`, `#18181b`, `#27272a`, `#fafafa`) + functional semantic colors only (`#22c55e`, `#ef4444`, `#f59e0b`, `#38bdf8`) and grep before pushing.
2. **[2026-12-23] Use napkin, ponytail, and verification-before-completion on every coding session**
   Do instead: read/update `.claude/napkin.md` every session, keep changes minimal, verify live output, and end with Ponytail's 1–2 line unverified/risk note.
