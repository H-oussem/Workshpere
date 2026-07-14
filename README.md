# WorkSphere

Multi-tenant SaaS workspace platform for small companies (5–50 employees): messaging, project management, calendar, voice calls, and employee directory. Anyone can sign up and create their own workspace, then invite teammates by email — a person can belong to multiple workspaces and switch between them.

## Repository

- **Remote:** https://github.com/H-oussem/Workshpere.git
- **Default branch:** `main` — all work happens here, `develop` is stale (see Git workflow below)
- **Production:** https://centraspace.app (frontend, custom domain on Vercel) — backend stays on the `*.azurewebsites.net` Azure host

## Monorepo structure

```
/frontend   React + Vite (port 5173)
/backend    Node.js + Express + Prisma (port 3001)
/.cursor    Cursor AI project rules
```

## Getting started

### 1. Environment

Copy example env files and fill in values:

```powershell
copy frontend\.env.example frontend\.env
copy backend\.env.example backend\.env
```

Set `DATABASE_URL` in `backend/.env` to your PostgreSQL 17 connection string.

### 2. Database (after credentials are configured)

```powershell
cd backend
npx prisma migrate deploy
npx prisma db seed
npx prisma studio
```

**Seeded accounts (local only):** two workspaces — Acme Inc (`alice@acme.test` ADMIN, `bob@acme.test` EMPLOYEE) and Globex Corp (`carol@globex.test` ADMIN), plus `dave@shared.test` who belongs to both workspaces (useful for testing cross-workspace behavior). Password `password123` for all.

**Production:** never run default seed. See [deploy guide](docs/deploy-azure-vercel.md).

### 3. Run locally

```powershell
# Terminal 1 — API
cd backend
npm run dev

# Terminal 2 — Frontend
cd frontend
npm run dev
```

- Frontend: http://localhost:5173
- API health: http://localhost:3001/health

### 4. Verify

```powershell
cd backend
npm run verify:session31   # multi-tenant ship-gate — schema, auth, tenant isolation, workspace UI
```

The pre-pivot session23–27 verify scripts (single-tenant era) hardcoded logins to the old seed accounts and were deleted 2026-07-14 — `verify:session31` is the only automated verify script now.

### 5. Production deploy

See [docs/deploy-azure-vercel.md](docs/deploy-azure-vercel.md) — Vercel (frontend) + Azure App Service + PostgreSQL.

Mobile/production QA: [docs/mobile-qa-v1.md](docs/mobile-qa-v1.md).

## Git workflow

- All work happens directly on **`main`** — pushing auto-deploys backend (Azure) and frontend (Vercel)
- `develop` still exists in the repo but is stale and not part of the actual workflow
