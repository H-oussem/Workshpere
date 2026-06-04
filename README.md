# WorkSphere

Internal workspace platform for small companies (5–50 employees): messaging, project management, calendar, voice calls, and employee directory.

## Repository

- **Remote:** https://github.com/H-oussem/Workshpere.git
- **Default branch:** `main`
- **Development branch:** `develop`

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
npx prisma studio
```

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

## Git workflow

- Day-to-day work on **`develop`**
- Merge to **`main`** when stable
