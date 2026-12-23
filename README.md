# SkillLoop

**SkillLoop** is an end-to-end **Student Skill Exchange and Peer Learning Platform** designed around a warm, editorial campus aesthetic (paper `#FAFAF7`, limestone `#EFE9E2`, charcoal ink `#1D1B19`, and brick terracotta `#A6481F`) with zero gradients and zero bloat.

---

## What It Includes

- **Editorial Landing Showcase** — Photo-led asymmetric hero, alternating limestone tracks, scroll-drawn dotted terracotta timeline, full terracotta credit section, featured peer mentors linked to live Skill Passports, quotes, and quick facts.
- **Auth & Student Profiles** — Salted `scrypt` password hashing, HMAC-signed `HttpOnly` session cookies stored server-side, weekly availability slots, bio/department/year, and public shareable **Skill Passports**.
- **Skill Management** — Technical and non-technical skill taxonomy (`Can Teach` vs `Want to Learn` with proficiency levels, goals, urgency, plus custom skill support).
- **Graph Matching & Circular Skill Loops** — Deterministic rule-based compatibility scorer enhanced with **TF-IDF cosine similarity** and a **graph cycle detector** that uncovers both **2-way direct swaps** and **3-peer circular learning loops** (`A → B → C → A`).
- **Learning Requests Board** — Publish, search, filter, cancel, or click **Offer to teach** to atomically create a scheduled session.
- **In-Built Session Room (No Default Recording, No YouTube)**
  - **Pre-Session Waiting Overview** assembled deterministically from the skill catalog and learner goals.
  - **Real WebRTC Video / Audio / Screen Share** relayed over the built-in WebSocket signaling server (with graceful preview fallback when no camera is attached).
  - **Collaborative Excalidraw Whiteboard** (`@excalidraw/excalidraw`) synced live over WebSocket with persistent DB snapshot saving.
  - **Live Topic-by-Topic Timeline** — Automatically starts on **`Intro`** when live, shows a non-blocking nudge after 5 minutes (configurable via `INTRO_NUDGE_SECONDS`), supports manual switching, nested **sub-topics**, **Pause / Resume**, accurate durations, and automatic close-out when ending the session.
- **Atomic Skill Credits Ledger & Feedback** — New students start with **2 starter credits**. Teachers earn credits atomically for sessions of **10+ minutes** with an idempotent ledger and a **+0.5 quality bonus** for ratings **≥ 4.5 / 5**.
- **Dashboard & Optional Self-Check Quizzes** — KPI strip, upcoming/live sessions, expandable completed timelines, credit ledger, per-skill progress monitor, and curated multiple-choice self-checks that update your Skill Profile and suggest peers when a topic scores below 65%.

---

## Tech Stack

- **Frontend:** React 19, Vite, TypeScript, Tailwind CSS v4, Motion (`motion/react`), `lucide-react`, `@excalidraw/excalidraw`, React Router.
- **Backend:** Express, TypeScript (`tsx`), WebSocket (`ws`) for real-time signaling, whiteboard sync, and live timeline broadcasts, `zod` validation.
- **Database:** Built-in Node 24 SQLite (`node:sqlite` `DatabaseSync`) with WAL mode, foreign keys, and `BEGIN IMMEDIATE` ACID transactions — zero native build steps or Docker required.

---

## Quick Start

Requires **Node.js 22.5+ / 24+**.

```bash
# 1. Install dependencies (server + client)
npm run install:all

# 2. Seed database (also runs automatically on first server start)
npm run seed

# 3. Start API (port 4000) + Vite client (port 5173)
npm run dev
```

Open `http://localhost:5173`.

### Production Build & Single-Server Start

```bash
npm run build
npm start
```

When `client/dist` exists, Express serves the built frontend and API together on `http://localhost:4000`.

### Tests & Typecheck

```bash
npm test
npm run typecheck
```

---

## Demo Accounts

All seeded accounts share the password **`skillloop123`**:

| Name | Email | Highlights |
| --- | --- | --- |
| **Ananya Rao** | `ananya@campus.edu` | Teaches SQL, React, Python · 2-way swap with Devon + 3-peer circular loops |
| **Devon Brooks** | `devon@campus.edu` | Teaches Figma, Graphic Design, CSS · Upcoming Figma session with Ananya |
| **Mei-Ling Zhou** | `mei@campus.edu` | Teaches Video Editing, Public Speaking, Photography |
| **Tomas Herrera** | `tomas@campus.edu` | Teaches Machine Learning, Data Analytics, Statistics |
| **Priya Menon** | `priya@campus.edu` | Part of 3-peer React → Video Editing → Public Speaking loop |
| **Samira Haddad** | `samira@campus.edu` | Part of 3-peer Python → Graphic Design → Figma loop |

*Tip:* Sign in as Ananya in one browser window and Devon in an incognito window to test live WebRTC video, Excalidraw whiteboard sync, and real-time `Intro` → topic/sub-topic timeline switching side by side.

---

## Environment Variables (`.env.example`)

- `PORT` (default `4000`)
- `SESSION_SECRET` (set a long random string in production)
- `DATABASE_PATH` (default `./data/skillloop.sqlite`)
- `INTRO_NUDGE_SECONDS` (default `300`, i.e., 5 minutes)
- `VITE_TURN_URL` / `VITE_TURN_USERNAME` / `VITE_TURN_CREDENTIAL` *(optional — only needed for restrictive campus firewalls; STUN works out of the box)*
