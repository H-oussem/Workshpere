# WorkSphere — Azure + Vercel Deployment Guide

Step-by-step guide for first-time cloud deployment. Stack: **Vercel** (frontend) + **Azure App Service** (backend) + **Azure PostgreSQL** (database). Region: **West Europe**.

**Historical note (2026-07-14):** the `develop`-first branch strategy described below is what happened for the *original* deploy — that migration to `main`-only is long complete (see "After v1.0.0" at the bottom). All work happens directly on `main` now; treat the `develop`-branch steps here as a record of what was done, not instructions to repeat. The realtime topology (Part 3, frozen since Session 27) is still exactly current and survived the 2026-07-13/14 multi-tenant pivot unchanged.

## Before you start

1. Code on `develop` branch pushed to GitHub
2. [Azure for Students](https://azure.microsoft.com/free/students/) — $100 credit active
3. [Vercel](https://vercel.com) account linked to GitHub
4. Part 1 code changes merged/pushed (cookies, `start:azure`, seed guard, etc.)

**Branch strategy:**

| Phase | Branch |
|-------|--------|
| First deploy | `develop` |
| After v1.0.0 merge | `main` (switch both Azure and Vercel) |

---

## Part 1 — Azure PostgreSQL

### 1.1 Resource group

1. https://portal.azure.com → search **Resource groups** → **Create**
2. Name: `worksphere-rg`, Region: **West Europe** → Create

### 1.2 PostgreSQL Flexible Server

1. Search **Azure Database for PostgreSQL flexible servers** → **Create**
2. Basics: resource group `worksphere-rg`, unique server name, **West Europe**, PostgreSQL 16+, **Burstable B1ms**, 32 GB
3. Set admin username + strong password (save in password manager)
4. Networking: Public access, **Allow Azure services**, **Add your current IP**
5. Create → wait 5–10 minutes

### 1.3 Connection string

Build `DATABASE_URL` for Prisma:

```
postgresql://USER:ENCODED_PASSWORD@SERVER.postgres.database.azure.com:5432/postgres?sslmode=require&connection_limit=5
```

**URL-encode the password** if it contains `@`, `!`, `#`, etc. PowerShell:

```powershell
[System.Uri]::EscapeDataString("YourRawPassword!")
```

### 1.4 Test from your PC

```powershell
cd backend
$env:DATABASE_URL="postgresql://...?sslmode=require&connection_limit=5"
npx prisma migrate deploy
```

Must succeed before App Service deploy.

---

## Part 2 — Azure App Service

### 2.1 App Service Plan

- Name: `worksphere-plan`, OS: **Linux**, Region: **West Europe**, Tier: **Basic B1** (not Free F1)

### 2.2 Web App

- Name: `worksphere-api` → `https://worksphere-api.azurewebsites.net`
- Runtime: **Node 20 LTS**, Linux, plan `worksphere-plan`

### 2.3 GitHub deploy

1. **Deployment Center** → GitHub → repo `Workshpere` → branch **`develop`**
2. **Monorepo path** — check UI for "Application root" / working directory:
   - If present: set `backend`
   - If absent: edit generated `.github/workflows/*.yml` → `working-directory: backend`
3. **Startup command fallback** if deploy fails with module errors:

```
cd backend && npm run start:azure
```

or (if build already scopes to backend):

```
npm run start:azure
```

### 2.4 Environment variables

| Name | Value |
|------|-------|
| `DATABASE_URL` | with `sslmode=require&connection_limit=5` |
| `JWT_SECRET` | random 32+ chars |
| `NODE_ENV` | `production` |
| `FRONTEND_URL` | Vercel URL (after Part 3; no trailing slash) |
| `CLOUDINARY_*` | from Cloudinary dashboard |
| `EMAIL_HOST` / `EMAIL_PORT` / `EMAIL_USER` / `EMAIL_PASS` / `EMAIL_FROM` | Configured 2026-07-14 with Brevo SMTP relay (`smtp-relay.brevo.com:587`). `EMAIL_FROM` is the verified sender (`invites@centraspace.app`), separate from `EMAIL_USER` (the SMTP login). Working end-to-end but currently lands in spam — Brevo sender is only single-sender-verified, not domain-authenticated; see `docs/mobile-qa-v1.md`'s 2026-07-14 note |
| `TURN_USERNAME` | Metered.ca dashboard username |
| `TURN_CREDENTIAL` | Metered.ca dashboard credential |
| `TURN_URLS` | Comma-separated: UDP + TCP + TLS URLs from Metered dashboard |

**Required for phone-to-phone calls on cellular.** After adding or changing TURN vars: **Save → Restart** App Service.

Verify with [WebRTC Trickle ICE](https://webrtc.github.io/samples/src/content/peerconnection/trickle-ice/) — paste ice-config JSON; confirm `relay` candidates appear.

Do not set `PORT` — Azure injects it.

### 2.5 Critical toggles (Configuration → General settings)

| Setting | Value |
|---------|-------|
| **Startup Command** | `npm run start:azure` or `cd backend && npm run start:azure` |
| **Always On** | **On** (required — without it Socket.io dies after idle) |
| **Web sockets** | **On** |
| **Health check path** | `/health` |

### 2.6 Verify backend

Open `https://worksphere-api.azurewebsites.net/health` → `{ "success": true }`

Check **Log stream** if 503/timeout.

---

## Part 3 — Vercel frontend

1. Import `H-oussem/Workshpere` → **Root Directory:** `frontend`
2. **Production branch:** `main`
3. Env: `VITE_API_URL` = your Azure regional API URL (**before** first build)
4. Deploy → copy URL
5. Update Azure `FRONTEND_URL` to Vercel URL → Save
6. **Custom domain:** production frontend is served at **https://centraspace.app** (custom domain attached to this Vercel project) — the default `*.vercel.app` URL Vercel assigns still exists underneath it. If `FRONTEND_URL` on Azure or CORS config ever needs updating, use `centraspace.app`, not the old `workshpere.vercel.app` references elsewhere in this doc.

### Production architecture (frozen — Session 27)

| Traffic | Route | Notes |
|---------|-------|-------|
| REST API | Vercel `/api/*` → Azure proxy | First-party httpOnly cookie on Vercel domain (`SameSite=Lax`) — domain is now `centraspace.app` |
| Socket.io | **Direct** to `*.azurewebsites.net` | **Do not** add `/socket.io` rewrite on Vercel — WebSockets cannot be proxied reliably |
| Socket auth | `GET /api/auth/socket-token` (proxied) → short-lived JWT → `handshake.auth.token` | Session cookie on `centraspace.app` is not sent to `azurewebsites.net` |

UI: green dot in header = realtime connected (`SocketStatusDot`).

---

## Part 4 — Production smoke test

| Test | Pass criteria | Blocks v1.0.0? |
|------|---------------|----------------|
| Health | `/health` → 200 | Yes |
| Login | Dashboard loads, no instant logout | Yes |
| Cookie | DevTools → `centraspace.app` → `token` (`Secure`, `SameSite=Lax`) | Yes |
| WebSocket | DevTools → filter `socket.io` → connection to **`azurewebsites.net`** stays open; header dot **green** | Yes |
| SPA refresh | `/messages` hard refresh → no 404 | Yes |
| Persistence | Create message → refresh → still there | Yes |
| Cloudinary upload | File in message | If configured |
| Email | Forgot password | No — when SMTP ready |
| Safari iOS | Login stays logged in | Yes |

```powershell
cd backend
$env:API_BASE="https://worksphere-api.azurewebsites.net"
npm run verify:session26
```

Multi-tenant ship gate (current, use this one):

```powershell
cd backend
$env:API_BASE="https://centraspace.app"
$env:SOCKET_BASE="https://worksphere-api-houssem-hbg4hvhbhvekh0eg.francecentral-01.azurewebsites.net"
npm run verify:session31
```

Session 27 P4 (production regression) — **predates the multi-tenant pivot, references the old single-tenant seed accounts, currently fails against the live database:**

```powershell
cd backend

# TURN check — Azure direct
$env:API_BASE_AZURE="https://worksphere-api-houssem-hbg4hvhbhvekh0eg.francecentral-01.azurewebsites.net"
$env:API_BASE=$env:API_BASE_AZURE
npm run verify:session23

# Full regression — production frontend domain + Azure socket
$env:API_BASE="https://centraspace.app"
$env:SOCKET_BASE="https://worksphere-api-houssem-hbg4hvhbhvekh0eg.francecentral-01.azurewebsites.net"
npm run verify:session27-p4
```

See [production-regression-v1.md](./production-regression-v1.md) for the manual checklist, including the new multi-tenant section.

---

## Troubleshooting

| Symptom | Fix |
|---------|-----|
| `prisma: command not found` | `prisma` in dependencies + `postinstall` |
| Login then instant logout | `FRONTEND_URL` exact match; cookie on Vercel domain |
| Socket reconnect loop / all offline | Remove Vercel `/socket.io` rewrite; socket connects direct to Azure; check header dot; Azure **Web sockets** On |
| Socket.io drops | **Always On** + **Web sockets** both On |
| DB connection failed | Firewall + URL-encode password + `sslmode=require` |
| Wrong package on deploy | `cd backend && npm run start:azure` or fix workflow working-directory |
| Frontend wrong API | Redeploy Vercel after changing `VITE_API_URL` |
| Upload fails "unknown api key" | Verify `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` in Azure match local `.env` exactly (no quotes/spaces) → Save → Restart Web App. Check Log Stream for `[Cloudinary] Credentials verified` or invalid warning on boot |

---

## Rollback

- **Azure:** Deployment Center → redeploy previous commit
- **Vercel:** Deployments → Promote previous to Production

---

## After v1.0.0

1. Merge `develop` → `main`
2. Switch Azure Deployment Center branch to `main`
3. Switch Vercel production branch to `main`
4. Tag `v1.0.0` on `main`
