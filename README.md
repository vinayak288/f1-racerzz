# APEX HORIZON // F1 Racerzz

A browser-based 3D multiplayer supercar & Formula racing game inspired by *Forza Horizon*, *Need for Speed*, and *F1*, powered by **Three.js**, **Rapier 3D Physics (WASM)**, **React + TypeScript**, **Node.js + Socket.IO**, and **Supabase**.

## Attractive Name Suggestions
While the project uses **F1 Racerzz** (`APEX HORIZON // F1 Racerzz`), suggested commercial titles include:
- **Apex Racerzz**
- **Nitro Horizon GP**
- **Redline Velocity**
- **Apex Horizon GP**

---

## Core Features

- **17 Unique Vehicles across 6 Categories**:
  - Original fictionalized designs inspired by Ferrari, Bugatti, Lamborghini, BMW, Mercedes-Benz, Aston Martin, McLaren, Porsche, Koenigsegg, Pagani, Lotus, Nissan GT-R, Toyota Supra, Ford Mustang, Chevrolet Corvette, Audi R8, and an open-wheel Formula 1 car (`Apex GP-26 Formula`).
  - Unique 3D extruded silhouettes, wheel physics, acceleration, top speed, braking, downforce, and procedural Web Audio engine sounds.
- **Rapier 3D Raycast Suspension Physics**:
  - Spring/damper wheel raycasts, weight transfer, speed-sensitive steering, drifting & handbrake slip angles, aerodynamic downforce, nitro boost, physical car-to-car & barrier collisions, sparks, smoke, dust, and optional crash damage.
- **6 Distinct 3D Maps**:
  1. **Metro Grand Prix** (City Racing — skyscrapers, bridge, street lights, moving traffic)
  2. **Alpine Touge Pass** (Mountain Racing — elevation climb, hairpin switchbacks, pine forest)
  3. **Sahara Velocity Highway** (Desert Racing — high-speed straights, mesas, sand dust)
  4. **Apex International Circuit** (Racing Circuit — FIA curbs, starting grid, grandstands, working pit lane repair)
  5. **Pacific Cliff Run** (Coastal Highway — animated ocean, bridges, lit mountain tunnel)
  6. **Neon Midnight Tokyo** (Night City — wet reflective neon roads, headlights, brake light glow)
- **Full Game Modes**: Solo vs AI, Quick Race, Time Trial, Map Challenges, Free Roam, and Real-Time 2–8 Player Online Multiplayer Rooms.
- **Customization Studio**: Paint color, finish (`Matte`, `Satin`, `Gloss`, `Metallic`, `Chrome`), 4 wheel designs + rim color, 4 spoilers, 4 body kits, neon underglow, window tint, and custom rear number plate.
- **Accounts, Progression & Leaderboards**: Sign up, login, password reset, Google OAuth (with Supabase), XP/Leveling, Credits, Achievements, Daily Challenges, Friends, and Global/Track Leaderboards.

---

## Tech Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Zustand, Three.js, `@dimforge/rapier3d-compat`, `socket.io-client`, `@supabase/supabase-js`
- **Multiplayer & API Server**: Node.js, Express, Socket.IO, TypeScript (`server/`)
- **Database & Auth**: Supabase PostgreSQL + Supabase Auth + Row Level Security (`supabase/migrations/001_initial_schema.sql`), with local JSON persistence fallback for local development.

---

## Local Development Setup

### Prerequisites
- Node.js 20+
- npm 10+

### 1. Install Frontend & Backend Dependencies
```bash
npm install
cd server && npm install && cd ..
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` in the root directory:
```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
VITE_MULTIPLAYER_WS_URL=http://localhost:4000
VITE_API_URL=http://localhost:4000
```

Copy `server/.env.example` to `server/.env`:
```env
PORT=4000
CORS_ORIGIN=http://localhost:5173
JWT_SECRET=replace-with-strong-random-secret
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
```
> Note: For local development without Supabase configured yet, the Express server automatically persists accounts, profiles, unlocked cars, customizations, and leaderboards to `server/data/store.json`. Never commit `.env` or service-role keys.

### 3. Run Both Servers
Terminal 1 (Multiplayer & API Server):
```bash
cd server
npm run dev
```

Terminal 2 (Frontend Vite Dev Server):
```bash
npm run dev
```

Open `http://localhost:5173`.

---

## Database Setup (Supabase)
1. Create a new Supabase project.
2. Open the **SQL Editor** in Supabase and execute `supabase/migrations/001_initial_schema.sql`, followed by `supabase/migrations/002_auth_and_query_optimizations.sql` (adds covering/partial/FK/GIN indexes, optimized `(select auth.uid())` RLS policies, and the `get_leaderboard` RPC).
3. Copy your **Project URL**, **anon/publishable key**, and **service_role key** into Vercel (frontend `VITE_*` only) and your external multiplayer server environment variables (`SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` server-side only; use Supabase's Supavisor transaction pooler string if connecting direct Postgres).

---

## Deployment Architecture

### Frontend -> Vercel
- Connect this GitHub repository to Vercel (Build Command: `npm run build`, Output Directory: `dist`).
- `vercel.json` handles SPA client routing rewrites.
- Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_URL`, and `VITE_MULTIPLAYER_WS_URL` in Vercel Environment Variables.

### Persistent Multiplayer Server -> Render / Railway / Fly.io
Vercel serverless functions are **not** used for persistent WebSocket game rooms. Deploy `server/` using the included `server/Dockerfile`, `render.yaml`, or `railway.json`, and point `VITE_API_URL` and `VITE_MULTIPLAYER_WS_URL` to its HTTPS URL.

---

## Controls

| Key / Control | Action |
|---|---|
| `W` / `↑` | Accelerate |
| `S` / `↓` | Brake / Reverse |
| `A` / `D` or `←` / `→` | Steer |
| `Space` | Handbrake / Drift |
| `Shift` | Nitro Boost |
| `C` | Switch Camera (Chase / Cockpit / Hood / Cinematic) |
| `R` | Reset Vehicle to Track |
| `Esc` | Pause Menu |
| Touch Screen | On-screen mobile steering & pedal controls |
