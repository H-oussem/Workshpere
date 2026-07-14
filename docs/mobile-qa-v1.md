# WorkSphere V1 — Mobile & Production QA Checklist

Fill **PASS** or **FAIL** for each row. Test on Chrome Android + Safari iOS where noted.

**2026-07-14 note:** the multi-tenant pivot (signup, workspace switcher, invite accept, choose-workspace) shipped this session without dedicated mobile device testing — only a desktop-browser viewport resize (375px) was done for the signup page, confirming layout correctness but not real touch/device behavior. Rows 14–17 below are net-new and currently unverified on real devices.

**Update, same day:** the workspace-switcher gap is fixed. Settings was actually already reachable on mobile via the always-visible `TopUtilityBar` user-avatar menu (that menu is not gated by the `lg` breakpoint — only `GlobalSidebar`, a separate element, is). Only the workspace switcher itself was missing, since `WorkspaceSwitcher` lives inside `GlobalSidebar`. Fixed by adding a "Workspaces" section to the existing `TopUtilityBar` user menu (list workspaces, current marked, switch on click, "+ Create workspace" link) — verified in-browser at a 375px viewport (dropdown fits, no overflow) but not yet on a real device. Row 16 below updated accordingly.

## Mobile (local or production)

| # | Flow | What to verify | Chrome Android | Safari iOS |
|---|------|----------------|----------------|------------|
| 1 | Login | Form usable, no horizontal scroll, submit reachable | | |
| 2 | Dashboard | Widgets stack single-column, scroll works, touch targets ≥ 44px | | |
| 3 | Messages list | Channel list full width on phone | | |
| 4 | Messages thread | Thread full width, back button returns to list | | |
| 5 | Composer | Visible above keyboard, can send message | | |
| 6 | Bottom nav | Tab bar visible, all 5 routes work | | |
| 7 | Incoming call | Modal fits viewport, accept/decline tappable | | |
| 8 | Directory | Grid collapses to 1 column | | |
| 9 | Safari login | Stay logged in after login (cookie on `centraspace.app`) | N/A | |
| 10 | Socket dot | Header dot green after login (PC + phone) | | |
| 11 | Mobile header | Title + icons fit; `+` opens create modal | | |
| 12 | New Project modal | Fits viewport on phone, scrollable | | |
| 13 | New Event modal | Fits viewport on phone, scrollable | | |
| 14 | Signup page | Brand panel hidden, form-only, no horizontal scroll | | |
| 15 | Choose-workspace page | Workspace list + create-workspace form usable on phone | | |
| 16 | Workspace switcher / Settings on mobile | Both reachable via the `TopUtilityBar` user-avatar menu (top right, always visible). Switch workspace from the list, confirm dashboard reloads scoped to the new workspace | | |
| 17 | Accept-invite page | Token-based accept flow usable on phone (new-account and existing-account branches) | | |

**2026-07-14 update:** SMTP (Brevo) is now configured both locally and on Azure production (`EMAIL_HOST`/`EMAIL_PORT`/`EMAIL_USER`/`EMAIL_PASS`/`EMAIL_FROM`). Verified end-to-end with real invite sends from both environments — email delivers, but currently lands in spam because Brevo's sender is only "single sender" verified (email confirmation), not domain-authenticated (SPF/DKIM DNS records for `centraspace.app`). Domain authentication is the next step to fix inbox placement; not yet done as of this note.

## Production smoke (after Azure + Vercel deploy)

| # | Test | Pass criteria | PASS/FAIL | Blocks v1.0.0? |
|---|------|---------------|-----------|----------------|
| 1 | Health | `GET /health` → 200 JSON | | Yes |
| 2 | Login | Dashboard loads, no instant logout | | Yes |
| 3 | Cookie | DevTools → Application → Cookies → `centraspace.app` → `token` (`Secure`, `SameSite=Lax`) | | Yes |
| 4 | WebSocket | DevTools → `socket.io` to **azurewebsites.net** stays open; header dot green | | Yes |
| 5 | SPA refresh | `/messages` hard refresh → no 404 | | Yes |
| 6 | Persistence | Create message → hard refresh → still there | | Yes |
| 7 | Real-time | DM while other user on dashboard → unread updates | | Yes |
| 8 | Cloudinary | Upload file in message | | If configured |
| 9 | Email | Invite/reset emails deliver | PASS (lands in spam — see note below) | No |
| 10 | TURN call | Wi-Fi vs hotspot | | Note PASS/FAIL |
| 11 | Call decline | Caller sees “declined” in bell, not “missed” | | Yes |

## FR-DASH-06 (two browsers)

| Test | PASS/FAIL |
|------|-----------|
| User A on dashboard, User B sends DM → A's Unread widget updates without navigation | |
| Admin pins announcement → Announcements widget updates without refresh | |
