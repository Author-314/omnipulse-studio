# OmniPulse Studio

Multi-account social media command center for **YouTube**, **Instagram**, and **Facebook** — built referencing `Author-314/reelpulse-studio` with a dedicated Express + TypeScript backend (`nodejs-backend-patterns`) and hardened via Cloudflare's `security-audit` workflow.

## Features
- **Front Page & Google OAuth 2.0 Login** (`/`): Sign in with Google credentials (`HttpOnly` signed session cookie) or explore locally in Demo Mode.
- **API Setup Guide** (`/how-to`): Step-by-step tutorial for obtaining Google OAuth, YouTube Data/Analytics API, Instagram Graph API, and Facebook Pages API credentials.
- **Multi-Account Management** (`/accounts`): Connect, pause, and track multiple YouTube channels, Instagram accounts, and Facebook pages from one dashboard.
- **Live Views & Traffic Sources (90s Sync)** (`/dashboard`): Background telemetry poller (configurable `60–120s`, default `90s`) with Server-Sent Events (`/api/live/stream`) showing live view counts, delta since last sync, and live traffic sources.
- **Channel Insights & Advanced Mode** (`/analytics/hub_overview`): YouTube Studio–style Overview, Content, and Audience analytics with interactive time-series charts, active-hours heatmap, and CSV export.
- **Unified Scheduler** (`/scheduler`): Schedule Posts, Long-Form Videos, and Shorts/Reels across multiple accounts in one queue.

## Quick Start
```bash
npm run install:all
npm run dev           # starts backend (:4000) and frontend (:3000) together
```

## Environment Variables (`backend/.env`)
- `PORT` (default `4000`)
- `CORS_ORIGIN` / `FRONTEND_URL` (default `http://localhost:3000`)
- `LIVE_SYNC_INTERVAL_SEC` (`60` to `120`, default `90`)
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GOOGLE_REDIRECT_URI` / `SESSION_SECRET`
- `STUDIO_API_KEY` (optional shared secret checked via timing-safe comparison)
- `YOUTUBE_API_KEY` / `META_ACCESS_TOKEN` (optional live platform polling keys)
- `NEXT_PUBLIC_API_URL` (default `http://localhost:4000`)
