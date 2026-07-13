# WorkSphere

Internal workspace platform for small companies (5–50 employees): messaging, project management, calendar, voice calls, and employee directory.

## Repository

- **Remote:** https://github.com/H-oussem/Workshpere.git
- **Default branch:** `main`
- **Development branch:** `develop`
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
npx prisma migrate dev --name init
npx prisma db seed
npx prisma studio
```

**Seeded accounts (local only):** admin `houssem@worksphere.com` + 3 employees — password `password123`.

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

### 4. Verify (sessions 23–26)

```powershell
cd backend
npm run verify:all
```

### 5. Production deploy

See [docs/deploy-azure-vercel.md](docs/deploy-azure-vercel.md) — Vercel (frontend) + Azure App Service + PostgreSQL.

Mobile/production QA: [docs/mobile-qa-v1.md](docs/mobile-qa-v1.md).

## Git workflow

- Day-to-day work on **`develop`**
- Merge to **`main`** when stable
