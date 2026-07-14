# WorkSphere V1 — Production Regression (Session 27 P4)

Run after deploy to **Vercel + Azure**. Use two browsers (normal + incognito) for realtime tests.

**2026-07-13/14 update:** the product was pivoted from single-tenant to multi-tenant SaaS (see section 6 below and `docs/session-plan-23-26.md`'s successor work — there is no single written plan doc committed to this repo for the pivot, it lived in a Claude Code plan file outside the repo). The commands below (`verify:session23`, `verify:session27`, `verify:session27-p4`) **predate the pivot and reference the old single-tenant seed accounts** (`houssem@worksphere.com` etc.) — they will fail against the current database until someone updates them to the multi-tenant fixture. Use `verify:session31` for anything current.

## Automated

```powershell
cd backend

# Multi-tenant ship gate — current, up to date, safe to re-run anytime
$env:API_BASE="https://centraspace.app"
$env:SOCKET_BASE="https://worksphere-api-houssem-hbg4hvhbhvekh0eg.francecentral-01.azurewebsites.net"
npm run verify:session31
```

The following predate the multi-tenant pivot and are currently broken against the live seed (kept here for when someone updates them, not as working commands):

```powershell
cd backend

# TURN / ICE config — hit Azure directly
$env:API_BASE_AZURE="https://worksphere-api-houssem-hbg4hvhbhvekh0eg.francecentral-01.azurewebsites.net"
$env:API_BASE=$env:API_BASE_AZURE
npm run verify:session23

# Full regression — production frontend domain (centraspace.app) + Azure socket
$env:API_BASE="https://centraspace.app"
$env:SOCKET_BASE="https://worksphere-api-houssem-hbg4hvhbhvekh0eg.francecentral-01.azurewebsites.net"
npm run verify:session27-p4
```

Also `npm run verify:session27` (realtime architecture smoke) — same caveat.

---

## 1. Auth

| # | Test | Pass criteria | PASS/FAIL |
|---|------|---------------|-----------|
| 1 | Login | Dashboard loads, no instant logout | pass|
| 2 | Cookie | DevTools → `centraspace.app` → `token` (`Secure`, `SameSite=Lax`) | pass|
| 3 | Logout | Returns to login, cookie cleared | pass|
| 4 | SPA refresh | Hard refresh `/messages`, `/projects/1` → no 404 | pass|
| 5 | Second user | Incognito login as Khalil simultaneously | pass|
| 6 | Safari iOS | Stay logged in after login (if available) | pass|

---

## 2. Messaging

| # | Test | Pass criteria | PASS/FAIL |
|---|------|---------------|-----------|
| 1 | DM send | Message persists after hard refresh |pass |
| 2 | Realtime | DM appears on other user without refresh |pass |
| 3 | Unread / FR-DASH-06 | Dashboard unread widget updates while on dashboard |pass |
| 4 | Search | ⌘K / search finds message by content |pass |
| 5 | Pin | Pin message → visible in thread |pass |
| 6 | Upload | File attachment in message (if Cloudinary configured) | pass|
| 7 | Mention | @mention notifies mentioned user in bell | pass|

---

## 3. Calendar

| # | Test | Pass criteria | PASS/FAIL |
|---|------|---------------|-----------|
| 1 | Create event | Event appears on grid | pass|
| 2 | Edit / delete | Changes persist after refresh |pass |
| 3 | Mobile New Event | Panel fits viewport, scrollable, submit reachable | pass|
| 4 | Meeting invite | Participant gets bell notification | pass|

---

## 4. Projects

| # | Test | Pass criteria | PASS/FAIL |
|---|------|---------------|-----------|
| 1 | Create project | Appears on grid |pass |
| 2 | Mobile New Project | Panel fits viewport, scrollable | pass|
| 3 | Kanban | Create task, move column, open drawer | pass|
| 4 | Members | Add/remove member | pass|

---

## 5. Calls, presence, directory

| # | Test | Pass criteria | PASS/FAIL |
|---|------|---------------|-----------|
| 1 | Socket dot | Green on PC + phone after login |pass |
| 2 | Network | One stable `socket.io` to `azurewebsites.net` (no loop) |pass|
| 3 | Presence | Directory shows **Available** for logged-in users | pass|
| 4 | Incoming call | Callee sees modal immediately (PC + phone) | pass|
| 5 | Accept | Two-way audio works | pass|
| 6 | Decline | Caller bell: “X declined your call”; Recent Calls: **Declined**; callee **no** missed notification | pass|
| 7 | Missed | Timeout/cancel → callee bell: missed call |pass |
| 8 | Mic while earpiece | Phone on earpiece → peer still hears your mic | |
| 9 | Speaker routing (Android) | Speaker on vs off → audible difference when listening to peer | |
| 10 | Phone + phone | Both directions hear each other on cellular (requires TURN) | pass* |
| 11 | Desktop call UI | No speaker button on PC — Mute + End only | |
| 12 | DM call event | System line in thread after call ends | pass|

\* Row 10 (2026-07-13): two phones on cellular data, both logged into `centraspace.app`, call connected both directions — no `?forceRelay=1` used, so this confirms calls work over cellular but doesn't conclusively prove TURN relay was the path taken (vs. a lucky direct/STUN connection). Re-run with `?forceRelay=1` on both phones for conclusive TURN proof.

Row 9 (Android speaker routing): code fix shipped (commit `8271ddd`) but unverified — no Android device available for a hands-on test yet.

---

## 6. Multi-tenant SaaS pivot (2026-07-13/14)

All rows below verified live against production (`centraspace.app` + the direct Azure socket origin) using the `seed-multi-tenant` fixture (Acme Inc, Globex Corp, and `dave@shared.test` as the dual-membership test user). Automated coverage for all of these is in `backend/scripts/verify-session31-multi-tenant-shipready.js` (`npm run verify:session31`), which passed 43/43 checks against production as of the last run.

| # | Test | Pass criteria | PASS/FAIL |
|---|------|---------------|-----------|
| 1 | Signup | New workspace + first ADMIN membership created atomically, lands on dashboard | pass |
| 2 | Login — single membership | Auto-selects the workspace, straight to dashboard | pass |
| 3 | Login — 2+ memberships | Partial session, routes to `/choose-workspace` | pass |
| 4 | Workspace switcher | Switch between workspaces from the sidebar; create an additional workspace inline | pass |
| 5 | Invite — new email | Sets name/password, joins workspace + announcement channel atomically | pass |
| 6 | Invite — existing email, matching login | Accepted with no password prompt | pass |
| 7 | Invite — existing email, wrong account logged in | `403`, does not attach to the wrong account | pass |
| 8 | Invite — existing email, unauthenticated | `401` + redirected to login with the invited email pre-filled | pass |
| 9 | Pending invites list + revoke | Admin sees outstanding invites, can revoke before acceptance | pass |
| 10 | Suspend / reactivate member | Suspended member excluded from their own login workspace list; explicit switch attempt into that workspace is `403`; status displays correctly on refresh (not stale) | pass |
| 11 | Tenant isolation — channels/projects | A user in two workspaces never sees the other workspace's channels/projects mixed in | pass |
| 12 | Tenant isolation — calendar | An event created in one workspace is `404` from the other, visible from its own | pass |
| 13 | Tenant isolation — calls | Calling a user who isn't in your active workspace is rejected | pass |
| 14 | Tenant isolation — call history | Recent-calls list only shows calls placed in the currently active workspace | pass |
| 15 | Tenant isolation — notifications | A multi-workspace user's notification inbox doesn't mix workspaces | pass |
| 16 | Realtime architecture survives the pivot | Socket-token bridge + direct-to-Azure socket still work post-cutover (`SocketStatusDot` green, "Realtime connected") | pass |

**Cutover mechanics, for whoever does the next one:** the schema changes for this pivot required a full production database reset (clean-slate migration style, no backward-compat transition) — Houssem ran `npx prisma migrate reset --force` against the Azure Postgres connection string himself, since neither Claude's tooling nor its safety classifier will run a destructive command against production directly. Two follow-up migrations since then (`Notification.workspaceId`, `CallLog.workspaceId`) did **not** need a full reset — they were self-contained (cleared only their own affected rows) and applied automatically via Azure's normal `prisma migrate deploy` boot step on push to `main`. Not every future migration will be this lucky; check whether a migration can run against a non-empty table before assuming a plain push is enough.

**Known non-blocking gap:** none currently open for the pivot itself — `Notification.workspaceId` and `CallLog.workspaceId` (the two isolation gaps found during Phase 4 and post-Phase-4 verification) are both fixed and verified as of this update.

---

## Session 27 fixes covered

| Phase | What shipped |
|-------|----------------|
| P0 | Direct Azure socket + token bridge, SocketStatusDot |
| P1 | Call signaling race fix (`attachCallHandlers`) |
| P2 | Mobile TopUtilityBar + modal viewport caps |
| P3 | `CALL_DECLINED` notification for caller |
| P4 | This checklist + `verify:session27-p4` |

---

## Sign-off

| Role | Name | Date | Result |
|------|------|------|--------|
| Developer | Houssem Sassi|6/18/2026 | PASS (with any noted exceptions)|
| QA (manual pillars) | Houssem Sassi| 6/18/2026| pass|
| Developer — multi-tenant pivot | Houssem Sassi | 7/14/2026 | PASS — section 6, `verify:session31` 43/43 against production |
