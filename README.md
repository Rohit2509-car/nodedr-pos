# NodeDR POS (`v1.7.0`)

Offline-first full-stack retail Point of Sale system built with **Next.js (App Router)**, **Express**, **Prisma 7 + SQLite (WAL)**, and an **MCP HTTP endpoint**.

## Local Quick Start

```bash
npm run install:all
npm run prisma:generate
npm run prisma:push
npm run build
npm start
```

- **Frontend**: `http://localhost:3000`
- **Backend API & MCP**: `http://localhost:4000` (`/api/*` and `/mcp` are proxied by Next.js)

## Deploying to Vercel + Hosted Backend

Because the Express backend uses SQLite (`pos.db`), deploy **`backend/`** to a host with persistent disk (such as Render via `render.yaml`, Railway, or a VPS/tunnel) and deploy **`frontend/`** on Vercel:

1. Deploy **`backend/`** (using `render.yaml` / `backend/Dockerfile`) with:
   - `DATABASE_URL=file:/app/data/pos.db`
   - `FRONTEND_ORIGIN=https://nodedr-pos.vercel.app`
   - `COOKIE_SECURE=1`
   - `JWT_SECRET` and `MASTER_KEY`
2. In **Vercel → Project Settings → Environment Variables**, set:
   - `BACKEND_URL=https://<your-backend-host>` (no trailing slash)
3. Redeploy the Vercel frontend so `/api/*` and `/mcp` proxy to your hosted backend.

## Scripts

- `npm run dev` — Start backend (`--watch`) and frontend dev server
- `npm run build` — Build Next.js standalone production bundle
- `npm start` — Run production backend + frontend servers
- `npm test` — Run backend unit tests
