# WorkSphere V1 — Production Regression (Session 27 P4)

Run after deploy to **Vercel + Azure**. Use two browsers (normal + incognito) for realtime tests.

## Automated

```powershell
cd backend
$env:API_BASE="https://workshpere.vercel.app"
$env:SOCKET_BASE="https://worksphere-api-houssem-hbg4hvhbhvekh0eg.francecentral-01.azurewebsites.net"
npm run verify:session27-p4
```

Also run `npm run verify:session27` (realtime architecture smoke).

---

## 1. Auth

| # | Test | Pass criteria | PASS/FAIL |
|---|------|---------------|-----------|
| 1 | Login | Dashboard loads, no instant logout | |
| 2 | Cookie | DevTools → `workshpere.vercel.app` → `token` (`Secure`, `SameSite=Lax`) | |
| 3 | Logout | Returns to login, cookie cleared | |
| 4 | SPA refresh | Hard refresh `/messages`, `/projects/1` → no 404 | |
| 5 | Second user | Incognito login as Khalil simultaneously | |
| 6 | Safari iOS | Stay logged in after login (if available) | |

---

## 2. Messaging

| # | Test | Pass criteria | PASS/FAIL |
|---|------|---------------|-----------|
| 1 | DM send | Message persists after hard refresh | |
| 2 | Realtime | DM appears on other user without refresh | |
| 3 | Unread / FR-DASH-06 | Dashboard unread widget updates while on dashboard | |
| 4 | Search | ⌘K / search finds message by content | |
| 5 | Pin | Pin message → visible in thread | |
| 6 | Upload | File attachment in message (if Cloudinary configured) | |
| 7 | Mention | @mention notifies mentioned user in bell | |

---

## 3. Calendar

| # | Test | Pass criteria | PASS/FAIL |
|---|------|---------------|-----------|
| 1 | Create event | Event appears on grid | |
| 2 | Edit / delete | Changes persist after refresh | |
| 3 | Mobile New Event | Panel fits viewport, scrollable, submit reachable | |
| 4 | Meeting invite | Participant gets bell notification | |

---

## 4. Projects

| # | Test | Pass criteria | PASS/FAIL |
|---|------|---------------|-----------|
| 1 | Create project | Appears on grid | |
| 2 | Mobile New Project | Panel fits viewport, scrollable | |
| 3 | Kanban | Create task, move column, open drawer | |
| 4 | Members | Add/remove member | |

---

## 5. Calls, presence, directory

| # | Test | Pass criteria | PASS/FAIL |
|---|------|---------------|-----------|
| 1 | Socket dot | Green on PC + phone after login | |
| 2 | Network | One stable `socket.io` to `azurewebsites.net` (no loop) | |
| 3 | Presence | Directory shows **Available** for logged-in users | |
| 4 | Incoming call | Callee sees modal immediately (PC + phone) | |
| 5 | Accept | Two-way audio works | |
| 6 | Decline | Caller bell: “X declined your call”; Recent Calls: **Declined**; callee **no** missed notification | |
| 7 | Missed | Timeout/cancel → callee bell: missed call | |
| 8 | Speaker off (iOS) | Phone speaker off → PC still hears caller mic | |
| 9 | DM call event | System line in thread after call ends | |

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
| Developer | | | |
| QA (manual pillars) | | | |
