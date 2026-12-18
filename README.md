# Hojohborolo (Kernel 1.0) — Live Judging & Scoring Platform

Official live stage timer, crowd-powered peer voting, and OC judging platform for **Hojohborolo (Kernel 1.0) — Grand Finale** (Department of Information Technology, Jadavpur University).

---

## Features

- **250-Point Evaluation Model:**
  - **Organizing Committee (24% — 60 pts):** 2 OC admins score `0–30` each.
  - **Peer Crowd Voting (76% — 190 pts):** Remaining 19 finalist teams score `0–10` each (`1 vote per team`, self-voting blocked at both API and PostgreSQL `CHECK` constraint levels).
- **Live Stage Choreography:**
  - Admin chooses the presenting team → **3:00 pitch countdown** starts across all connected devices (server-clock synced).
  - Full admin controls: **Pause / Resume**, **Reset Timer**, **Start Voting Early**, **Auto-open voting at 0:00** toggle, **Force Close Voting**, **Re-open Voting (45s)**, and **Clear Podium**.
  - Live `"X / 19 Teams Voted • Y / 2 OC Judges Scored"` counter + admin-only real-time 20-team submission checklist.
- **Anonymity & Security:**
  - Individual team votes remain hidden from all participants (admins can audit full breakdown & export CSV).
  - Leaderboard stays **hidden (admins only)** until an admin explicitly publishes it.
  - Credentials (`accounts`) and raw votes (`votes`) are locked behind server-side HMAC-SHA256 `HttpOnly` sessions with zero public `anon` RLS exposure.
- **Dual Deployment:** Runs natively on **Vercel + Supabase** (with Supabase Realtime) **or** self-hosted via **Docker Compose** / Node.js + PostgreSQL (automatic 2s polling fallback).

---

## 1. Configure Roster & Access Codes (Before Event Day)

Edit [`src/config/roster.ts`](src/config/roster.ts):
1. Update `ADMIN_ROSTER` with the **2 OC judge emails** and their access codes.
2. Update `TEAM_ROSTER` with the **20 finalist team names, leader emails, and unique team access codes**.
3. Timing or scoring constants (such as the `45_000` ms voting duration) can be adjusted in [`src/config/event.ts`](src/config/event.ts).

> Re-running `npm run db:seed` updates team names, leader emails, and access codes **without** deleting recorded votes.

---

## 2. Option A — Deploy with Supabase + Vercel (Recommended)

1. **Create a Supabase project**, then run the SQL in [`supabase/migrations/001_init.sql`](supabase/migrations/001_init.sql) inside the **Supabase SQL Editor** (or locally via `npm run db:migrate`).
2. Copy `.env.example` to `.env.local` and fill in:
   - `DATABASE_URL`: Your Supabase **Transaction Pooler** connection string (`port 6543`).
   - `SESSION_SECRET`: Any random 32+ character string (`openssl rand -hex 32`).
   - `NEXT_PUBLIC_SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_ANON_KEY`: From Supabase Project Settings → API.
3. Seed the 20 teams & 2 admins:
   ```bash
   npm install
   npm run db:seed
   ```
4. **Deploy to Vercel:**
   - Import the repo in Vercel and add the same 4 environment variables (`DATABASE_URL`, `SESSION_SECRET`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`).
   - Deploy — Vercel handles HTTPS and scaling for 50+ concurrent users out of the box.

---

## 3. Option B — Self-Hosting (Docker Compose or Local LAN)

To run completely offline/self-hosted on a VPS or campus laptop with PostgreSQL 16:

```bash
# 1. Start PostgreSQL + Next.js standalone app (migration runs automatically on DB init)
docker compose up -d --build

# 2. Seed the 20 teams and 2 admin accounts
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/hojohborolo npm run db:seed
```

The app runs on `http://localhost:3000`. When `NEXT_PUBLIC_SUPABASE_URL` is omitted, clients automatically switch to lightweight 2-second polling (`Auto Sync`).

---

## 4. Routes

| Route | Purpose |
| :--- | :--- |
| `/` | Email + Access Code login for Team Leaders & OC Admins |
| `/vote` | Mobile-first Team Leader podium countdown, `0–10` voting grid & public leaderboard |
| `/admin` | OC Admin stage controller, `0–30` judge scoring, live 20-team checklist, audit & CSV export |
| `/stage` | Auditorium 16:9 projector view (timer, live vote bar, and final leaderboard reveal) |

---

## 5. Verification Commands

```bash
npm test        # Unit tests (scoring math, self-vote guard, timer state, HMAC sessions)
npm run typecheck
npm run lint
npm run build
```
