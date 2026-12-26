# Smart Staff Attendance System (QR-Based PWA)

A modern, portfolio-quality, installable web app (**PWA**) that rebuilds a classic diploma project (originally Java Swing + MySQL) for real-world small-college pilots.

---

## Why This Rebuild Is Much Stronger

| Area | Old Java Swing App | New Web App (PWA) |
| :--- | :--- | :--- |
| **QR Security** | Static personal QR (easy to screenshot) | **Rotating kiosk QR every 30s**, HMAC-SHA256 signed on the server |
| **Buddy Punching** | Anyone could scan a friend's QR | **Strict 1:1 device binding** (one phone ↔ one active staff account) + Admin Reset |
| **Location Check** | None | **Server-side Haversine geofence** against configurable campus radius (`150 m` default) |
| **Timekeeping** | Local PC clock | **Server time only** stored in UTC, displayed in **`Asia/Kolkata` (IST)** |
| **Missing Check-Out** | Left blank | Flagged as **`missing_checkout` (`needs_review = true`)** — never silently counted as present or absent |
| **Short Shifts** | Not flagged | `< 7h` = `half_day`; `< 4h` = `half_day` + **`needs_review = true`** |
| **Staff Removal** | Hard delete (wiped history!) | **Soft deactivate (`is_active = false`)** — keeps full attendance history |
| **Approvals & Edits** | Direct DB updates | **Atomic Postgres RPCs** — data change and immutable `attendance_audit_logs` entry succeed or fail together |
| **Auth & DB Security** | Hardcoded admin login | **Supabase Auth** + **RLS on every table** + **least-privilege GRANTs** + forced temp password change |
| **Reports** | Basic print view | Daily & Monthly reports with toggleable columns + **Excel (`.xlsx`)** & **PDF (`.pdf`)** export |

---

## Tech Stack

- **Frontend:** Next.js 16 (App Router, `proxy.ts`), TypeScript, Tailwind CSS v4, Radix UI / `shadcn/ui` components, `lucide-react`, `next-themes` (light/dark mode)
- **Backend / Database / Auth / Storage:** Supabase (Postgres, Auth, Storage) using Supabase's new **publishable** and **secret** keys
- **Validation:** `zod`
- **QR Display & Scan:** `qrcode` (kiosk) + `html5-qrcode` (mobile camera)
- **Charts:** `recharts`
- **Exports:** `exceljs` (`.xlsx`) + `jspdf` & `jspdf-autotable` (`.pdf`)
- **PWA:** Web App Manifest (`src/app/manifest.ts`), icons, offline fallback page, and safe service worker (`public/sw.js` — never caches `/api/*` or authenticated pages)

---

## Architecture Overview

```mermaid
flowchart LR
    K["Kiosk Tablet (/kiosk)"] -->|"GET /api/kiosk/qr-token"| API["Next.js Server Routes"]
    API -->|"Signed 30s QR Token"| K
    P["Staff Phone PWA (/staff/scan)"] -->|"Scans QR + sends GPS & shared device token"| API
    API -->|"Verify HMAC, 1:1 device, Haversine radius, IST server time"| DB["Supabase Postgres + RLS"]
    A["Admin Portal (/admin/*)"] -->|"Atomic RPCs (leaves, corrections, manual edits)"| DB
    DB -->|"Immutable Audit Logs"| A
```

---

## Exact SQL Files to Run (In Order)

Run these inside **Supabase Dashboard → SQL Editor → New query**:

1. **`supabase/migrations/0001_initial_schema.sql`** — Creates all 13 tables, constraints, both 1:1 `staff_devices` unique indexes, guard triggers, helper functions, and the 3 atomic review/edit RPCs.
2. **`supabase/migrations/0002_rls_and_storage.sql`** — Enables Row Level Security (RLS) on every table (blocking inactive users and `must_change_password = true` users) and configures the private `staff-photos` storage bucket.
3. **`supabase/migrations/0003_grants.sql`** — Applies least-privilege PostgreSQL `GRANT`s for Supabase Data API roles (`anon` = nothing; `authenticated` = exact RLS needs, audit logs read-only; `service_role` = server route needs).
4. *(Optional — for portfolio screenshots/testing only)* **`supabase/seed_demo.sql`** — Inserts **100% fake demo data** (`DEMO-` codes, `@demo.smartcollege.test` emails, UUID prefix `00000000-d000-4000-8000-...`). **Never modifies or deletes your real accounts, settings, or records.**
5. *(Optional — cleanup before a real college pilot)* **`supabase/remove_demo_data.sql`** — Surgically removes **only** the fake demo rows from `seed_demo.sql` while leaving all real data untouched.

---

## Local Setup (Beginner-Friendly)

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Create `.env.local`** by copying `.env.example` and filling in your values from **Supabase Dashboard → Project Settings → API Keys**:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_KEY_HERE
   SUPABASE_SECRET_KEY=sb_secret_YOUR_KEY_HERE
   QR_SIGNING_SECRET=LONG_RANDOM_SECRET_HERE
   ```
   Generate `QR_SIGNING_SECRET` with:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
3. **Run the SQL files** (`0001` → `0002` → `0003`) in Supabase SQL Editor.
4. **Create your first Admin login:**
   - Supabase Dashboard → **Authentication → Users → Add user → Create new user** (check **Auto Confirm User**).
   - Copy its **UUID** and run in SQL Editor:
     ```sql
     INSERT INTO public.profiles (id, email, full_name, role, must_change_password, is_active)
     VALUES ('PASTE-USER-UUID', 'admin@college.edu', 'College Admin', 'admin', false, true);
     ```
5. **Start the dev server:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

> **Privacy note:** `old-screenshots/` and `.env*` (except `.env.example`) are excluded in `.gitignore`. Double-check `git status` before pushing to GitHub.

---

## Deployment Guide (Vercel + Supabase)

> Camera, GPS, and PWA install **require HTTPS**. Vercel provides HTTPS automatically on free hobby plans.

1. **Clean up demo data (if piloting at a real college):**
   - Run `supabase/remove_demo_data.sql` in Supabase SQL Editor so only real accounts/records remain.
2. **Push your code to GitHub:**
   - Verify `.env.local` and `old-screenshots/` are **not** in your repo (`git status`).
   - Create a GitHub repository and push the `master` (or `main`) branch.
3. **Import into Vercel:**
   - Go to https://vercel.com/new → import your GitHub repo.
   - Framework Preset: **Next.js** (auto-detected).
4. **Add Environment Variables in Vercel** (*Settings → Environment Variables*):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SECRET_KEY` *(server-only — never prefix with `NEXT_PUBLIC_`)*
   - `QR_SIGNING_SECRET` *(generate a fresh 32-byte random hex string for production!)*
5. **Click Deploy** and wait for your live `https://your-app.vercel.app` URL.
6. **Update Supabase Auth URLs:**
   - In Supabase Dashboard → **Authentication → URL Configuration**:
     - Set **Site URL** to `https://your-app.vercel.app`
     - Add `https://your-app.vercel.app/**` to **Redirect URLs**
7. **Post-Deploy Smoke Test Checklist:**
   - [ ] Log in as **Admin** on desktop → verify Dashboard, Settings (`150 m` radius & college coordinates), Shifts, and Staff pages load cleanly.
   - [ ] Open `/kiosk` on a gate tablet/screen using a **Kiosk** account → confirm rotating QR, live IST clock, and Wake Lock stay active.
   - [ ] Open `https://your-app.vercel.app` on a **Staff phone** → tap **Add to Home Screen / Install App** (PWA).
   - [ ] Test Check-In → duplicate scan block → Check-Out confirmation dialog → Admin `/admin/reports` Excel/PDF export.
   - [ ] Verify `/admin/audit-logs` records approvals and manual edits with **who, when, old value, new value, reason**.
   - [ ] Test on a second staff account on the **same phone** → confirm 1:1 device lock rejects it.

---

## Future Expansion (Designed For, Not Built Yet)

Adding **Student Attendance per Lecture** requires zero breaking changes to existing tables:
- `profiles.role` already accepts `'student'`.
- `kiosks.location_type` already accepts `'classroom'`.
- The signed QR payload already contains `context` (`'staff'` | `'lecture'`) and `session_id`.
- Future tables to add: `student_profiles`, `subjects`, `timetable_slots`, `lecture_sessions`, and `lecture_attendance`.
