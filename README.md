# NodeDR POS (`v1.7.0`)

Offline-first full-stack retail Point of Sale system built with **Next.js (App Router)**, **Express**, **Prisma 7 + SQLite (WAL)**, and an **MCP HTTP endpoint**.

## Quick Start (Local)

```bash
npm run install:all
npm run prisma:generate
npm run prisma:push
npm run build
npm start
```

- **Frontend**: `http://localhost:3000`
- **Backend API & MCP**: `http://localhost:4000` (`/api/*` and `/mcp` are proxied by Next.js)

## Cloud Deployment (Vercel Frontend + Render/Railway Backend)

Because `backend/` runs Express with persistent SQLite (`pos.db`) and background jobs, deploy the two services separately:

1. **Deploy `backend/` to Render** (using [render.yaml](render.yaml) & [backend/Dockerfile](backend/Dockerfile)):
   - Connect `Rohit2509-car/nodedr-pos` as a Render Blueprint or Docker Web Service.
   - Set `FRONTEND_ORIGIN` to your Vercel URL (e.g. `https://nodedr-pos.vercel.app`).
2. **Deploy `frontend/` to Vercel**:
   - Set **Root Directory** to `frontend`.
   - Add Environment Variable `BACKEND_URL` = your Render backend URL (e.g. `https://nodedr-pos-backend.onrender.com`).
   - Redeploy.
