# NodeDR POS (`v1.7.0`)

Offline-first full-stack retail Point of Sale system built with **Next.js (App Router)**, **Express**, **Prisma 7 + SQLite (WAL)**, and an **MCP HTTP endpoint**.

## Quick Start

```bash
npm run install:all
npm run prisma:generate
npm run prisma:push
npm run build
npm start
```

- **Frontend**: `http://localhost:3000`
- **Backend API & MCP**: `http://localhost:4000` (`/api/*` and `/mcp` are proxied by Next.js)

## Scripts

- `npm run dev` — Start backend (`--watch`) and frontend dev server
- `npm run build` — Build Next.js standalone production bundle
- `npm start` — Run production backend + frontend servers
- `npm test` — Run backend unit tests
