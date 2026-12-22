# OmniPulse Studio

**Live Site:** https://frontend-seven-weld-tnnpnlcoql.vercel.app/

Multi-account social media command center for **YouTube**, **Instagram**, and **Facebook** — deployed on Vercel with Next.js App Router API routes and an optional standalone Express + TypeScript backend.

## Features
- **Front Page & Google OAuth 2.0 Login** (`/`): Production Google OAuth sign-in with HMAC-SHA256 signed `HttpOnly` session cookies and automatic YouTube channel import.
- **API Setup Guide** (`/how-to`): Step-by-step tutorial for obtaining Google OAuth, YouTube Data/Analytics API, Instagram Graph API, and Facebook Pages API credentials.
- **Multi-Account Management** (`/accounts`): Connect, pause, and track multiple YouTube channels, Instagram accounts, and Facebook pages from one dashboard.
- **Live Views & Traffic Sources (90s Sync)** (`/dashboard`): Live view velocity, delta since last sync, and traffic source attribution (30s serverless polling on Vercel or SSE via `/api/live/stream` with the Express backend).
- **Channel Insights & Advanced Mode** (`/analytics/hub_overview`): Overview, Content, and Audience analytics with interactive time-series charts, active-hours heatmap, and CSV export.
- **Unified Scheduler** (`/scheduler`): Schedule Posts, Long-Form Videos, and Shorts/Reels across multiple accounts in one queue.

## Deployment (Vercel)
Connected directly to `Author-314/omnipulse-studio` (`main`, Root Directory: `frontend`):
- **Production URL:** https://frontend-seven-weld-tnnpnlcoql.vercel.app/
- **Required Vercel Environment Variables:**
  - `GOOGLE_CLIENT_ID`
  - `GOOGLE_CLIENT_SECRET`
  - `SESSION_SECRET`

## Quick Start (Local Development)
```bash
npm run install:all
npm run dev           # starts backend (:4000) and frontend (:3000) together
```
