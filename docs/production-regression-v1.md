# WorkSphere V1 — Production Regression (Session 27 P4)

Run after deploy to **Vercel + Azure**. Use two browsers (normal + incognito) for realtime tests.

## Automated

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

Also run `npm run verify:session27` (realtime architecture smoke).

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
