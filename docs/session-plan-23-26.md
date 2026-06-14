# WorkSphere V1 Closure — Sessions 23–26 Master Plan

**Version:** 1.0  
**PRD reference:** WorkSphere PRD v1.2  
**Status:** Source of truth for V1 gap closure  
**Date:** June 2026  

This document is the agreed roadmap to move from ~85% V1 to **PRD-complete** (v1.2).

## Context

**Already shipped (Sessions 1–22):** Auth core, messaging, projects, calendar, directory, voice calls (STUN-only), dashboard, notifications, admin settings, uploads, iCal, presence, comms polish.

**Remaining V1 FRs:** FR-CALL-06, FR-COMM-03, FR-COMM-05, FR-COMM-08, FR-COMM-09, FR-AUTH-04, FR-AUTH-05, FR-DASH-03, FR-DASH-06, plus PRD Section 10 ship criteria.

```mermaid
flowchart LR
  S23[Session23 TURN+Search]
  S24[Session24 Receipts+AuthEmail]
  S25[Session25 Groups+Dashboard]
  S26[Session26 Ship]
  S23 --> S24 --> S25 --> S26
  S26 --> Done[V1 PRD Complete]
```

---

## Session 23 — TURN Config + Message Search

**Goal:** Enable voice calls on restricted networks and deliver PRD-mandated full-text message search across the workspace.

**FRs to close (in order):**

1. **FR-CALL-06** — TURN server configured for calls on restricted networks
2. **FR-COMM-05** — Message history searchable by keyword (PostgreSQL tsvector/tsquery; content, sender name, channel name; ranked by recency)

### High-level task breakdown

**Part A — TURN (FR-CALL-06)** — **locked decision: server-side ICE config only**

TURN credentials must **not** appear in frontend env vars (`VITE_*` is baked into the JS bundle and exposed in DevTools). Delivery method:

- Add TURN env vars to `backend/.env.example` only: `TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL` (Metered.ca or equivalent for dev/demo)
- New authenticated endpoint: `GET /api/calls/ice-config` in `backend/src/routes/calls.routes.js` — returns `{ iceServers: [...] }` with STUN always + TURN when backend env is set
- Update `frontend/src/services/webrtc.service.js`: fetch ICE config from API before creating `RTCPeerConnection` (cache for session lifetime); remove hardcoded STUN-only constant as sole source
- `frontend/src/store/callsStore.js`: ensure ICE config is loaded before call initiation
- Document manual smoke-test step: call between two devices on different networks (mobile hotspot vs Wi‑Fi)
- **Do not** add `VITE_TURN_*` to `frontend/.env.example`

**Part B — Message search (FR-COMM-05)**

- **Migration:** Add `search_vector tsvector` column on `messages` (or generated column); GIN index; backfill existing rows; trigger on insert/update of `content` (exclude soft-deleted messages)
- **Service:** New `backend/src/services/search.service.js` — `searchMessages(userId, { q, limit, beforeId })`:
  - Scope to channels where user is a member (respect DM privacy)
  - Join sender (`users.name`) and channel (`channels.name`, `channels.type`) into searchable document
  - Use `plainto_tsquery` / `websearch_to_tsquery` + `ts_rank`; secondary sort by `created_at DESC`
  - Return: message id, content snippet, channelId, channelName, channelType, sender, createdAt
- **Route:** New search endpoint (e.g. `GET /api/messages/search?q=&limit=`) in `backend/src/routes/messages.routes.js` or dedicated `search.routes.js`; validate query length; auth required
- **Frontend:**
  - New `SearchModal` component (keyboard shortcut Cmd/Ctrl+K)
  - Wire placeholder button in `frontend/src/components/layout/TopUtilityBar.jsx` (lines 124–131)
  - Add `searchMessages()` to `frontend/src/services/messages.service.js`
  - Result click navigates to `/messages?channelId=` and scrolls/highlights if feasible (minimum: open channel)
- **Verify script:** `backend/scripts/verify-session23-prd-gaps.js`

### Verify script checklist — Session 23

**Static (file presence / patterns):**

- [ ] `GET /api/calls/ice-config` route exists, protected by `verifyToken`
- [ ] TURN env vars documented in `backend/.env.example` only (no `VITE_TURN_*` in frontend)
- [ ] `webrtc.service.js` fetches ICE config from API (not from frontend env)
- [ ] Prisma migration exists for `search_vector` + GIN index
- [ ] `search.service.js` uses tsvector/tsquery (not `ILIKE`-only)
- [ ] Search route registered and protected by `verifyToken`
- [ ] Frontend: `SearchModal` exists; `TopUtilityBar` opens it; `messages.service` has search function

**Live (API reachable, seeded users):**

- [ ] `GET /api/messages/search?q=...` returns 401 without cookie
- [ ] Search returns only messages from channels the caller belongs to
- [ ] Search matches message content
- [ ] Search matches sender name (post a message, search by sender first name)
- [ ] Search matches channel name (group channel)
- [ ] Results ordered by recency (newer message ranks above older for same keyword)
- [ ] Empty/whitespace query returns 400
- [ ] `GET /api/calls/ice-config` returns 401 without cookie; returns STUN + TURN when backend env set
- [ ] TURN: manual hotspot call documented as PASS/FAIL in script output

---

## Session 24 — Read Receipts + Auth Email Flows

**Goal:** Show sent/read ticks in DMs and replace manual password sharing with self-service reset and email-based admin invites.

**FRs to close (in order):**

1. **FR-COMM-03** — Read receipts in DMs (single tick = sent, double tick = read)
2. **FR-AUTH-05** — Password reset via email link
3. **FR-AUTH-04** — Admin invite via email link (one-time token, 48h validity)

### High-level task breakdown

**Part A — Read receipts (FR-COMM-03)** — do first while messaging context is fresh

- **Design decision (locked):** Use existing `channel_members.lastReadAt`; do **not** activate `MessageRead` table for V1
- **Backend:** `backend/src/routes/channels.routes.js` already emits `channel_read_update` with `{ channelId, userId, lastReadAt }` — no change needed on emit
- **Frontend — socket handler fix:** `frontend/src/store/messagesStore.js` `onChannelReadUpdate` currently ignores events where `readUserId !== authUserId` (line ~520). Change to:
  - If reader is self → clear unread count (existing behavior)
  - If channel is DM and reader is peer → store peer `lastReadAt` on channel object in state
- **Frontend — UI:** `frontend/src/components/messages/MessageBubble.jsx` — for own messages in DM channels only: single tick by default; double tick when `peerLastReadAt >= message.createdAt`
- **Channel list API:** Ensure `getChannelById` / channel list items expose other member's `lastReadAt` for DMs (may need to extend `backend/src/services/channels.service.js` `loadChannelListItem`)
- **Verify script:** `backend/scripts/verify-session24-prd-gaps.js`

**Part B — Shared email token infrastructure**

- New Prisma model `EmailToken` (or `PasswordResetToken` + `InviteToken`): `id`, `userId`, `type` (RESET | INVITE), `tokenHash`, `expiresAt`, `usedAt`, `createdAt`
- New `backend/src/services/emailToken.service.js`: generate, hash, validate, consume (single-use)
- Extend `backend/src/services/email.service.js`: `sendPasswordResetEmail`, `sendInviteEmail` with link to frontend routes

**Part C — Password reset (FR-AUTH-05)**

- Routes in `backend/src/routes/auth.routes.js`: `POST /forgot-password` (email), `POST /reset-password` (token + newPassword)
- Frontend: "Forgot password?" on `frontend/src/pages/LoginPanel.jsx`; `ResetPasswordPage` at `/reset-password?token=`
- Token expiry: 48h (align with invite)

**Part D — Email invite (FR-AUTH-04)**

- Replace manual temp-password flow in `frontend/src/components/settings/InviteMemberModal.jsx` and `backend/src/services/users.service.js` `inviteUser`
- Admin submits name + email + role + department only; backend creates inactive/pending user, sends invite link
- Invite link → set-password page (reuse reset UI with invite token type)
- Remove "share temporary password" UX from `frontend/src/pages/settings/SettingsMembers.jsx`

### Verify script checklist — Session 24

**Read receipts:**

- [ ] `messagesStore.onChannelReadUpdate` updates peer `lastReadAt` for DM when reader is not self
- [ ] `MessageBubble` renders tick UI for own DM messages only
- [ ] Live: User A sends DM → User B opens channel → User A sees double tick (after B's read marks `lastReadAt`)
- [ ] Live: Group channel messages do **not** show read receipts

**Password reset:**

- [ ] Migration for email token table
- [ ] `POST /api/auth/forgot-password` accepts email; returns generic success (no enumeration)
- [ ] `POST /api/auth/reset-password` validates token, enforces min 8 chars, marks token used
- [ ] Expired/used token rejected
- [ ] Login works with new password

**Email invite:**

- [ ] `POST /api/admin/users` no longer requires password in body
- [ ] Invite email sent (or logged when EMAIL_* unset, with script skip note)
- [ ] Invite link activates account and sets password
- [ ] Re-invite inactive user sends new token (existing reactivate behavior preserved)

---

## Session 25 — Group Management + Dashboard FRs

**Goal:** Complete remaining communication and dashboard requirements for group channels and live widget updates.

**FRs to close (in order):**

1. **FR-COMM-08** — Group creator can add/remove members
2. **FR-COMM-09** — Message pinning in group channels
3. **FR-DASH-03** — Today's meetings widget (current day only)
4. **FR-DASH-06** — Dashboard widgets update in real time without page refresh *(lowest priority — see slip rule below)*

**Session 25 priority / slip rule:** Parts A–C are must-ship. Part D (FR-DASH-06) is the most architecturally complex item in the plan (socket-driven derived widget state across multiple stores). If Session 25 runs long, **cut Part D first** and carry FR-DASH-06 to Session 26 Part F — do not compress deploy, seed, or mobile QA to save dashboard real-time work.

### High-level task breakdown

**Part A — Group member management (FR-COMM-08)**

- Backend routes on `backend/src/routes/channels.routes.js`:
  - `POST /:channelId/members` — add user (creator or admin only)
  - `DELETE /:channelId/members/:userId` — remove user (creator or admin; cannot remove self if sole admin)
- Service methods in `backend/src/services/channels.service.js`: validate GROUP type, creator check, emit `channel_member_added` / `channel_member_removed` socket events
- Frontend: `GroupMembersModal` (mirror `frontend/src/components/projects/ProjectMembersModal.jsx`); entry point from group channel header or sub-sidebar context menu
- Only channel creator (or admin) sees manage UI

**Part B — Group pinning (FR-COMM-09)**

- Relax `backend/src/services/messages.service.js` `setMessagePinned` — allow `GROUP` channels; permission: channel creator, admin, or manager
- Reuse existing pin UI in `frontend/src/components/shared/MessageStreamItems.jsx` (currently announcement-only via `canPin` prop)
- Pin order in group threads: pinned first, then chronological (same pattern as announcements)

**Part C — Today's meetings (FR-DASH-03)**

- Update `frontend/src/utils/eventDisplay.js`: add `filterTodayEvents()` using local timezone day bounds
- Rename `frontend/src/components/dashboard/UpcomingEventsWidget.jsx` title to "Today's Meetings"; use today filter instead of 7-day upcoming range
- Empty state copy: "No meetings scheduled today"

**Part D — Dashboard real-time (FR-DASH-06)** — *lowest priority; may slip to Session 26*

- Extend socket handlers in `frontend/src/store/messagesStore.js` and `frontend/src/store/dashboardStore.js`:
  - `message_new` / `channel_read_update` → refresh unread messages widget data (channel list already partial)
  - `notification_receive` with `MEETING_INVITE` → refresh today's meetings (partial today)
  - `message_pinned` on announcements → refresh announcements widget
  - Task assignment notifications → my tasks widget (partial today)
- Wire `frontend/src/components/dashboard/UnreadMessagesWidget.jsx` to react to `messagesStore.channels` changes without remount
- Avoid full dashboard refetch on every socket event — update derived state from existing stores

**Verify script:** `backend/scripts/verify-session25-prd-gaps.js`

### Verify script checklist — Session 25

**Group members:**

- [ ] Routes exist for add/remove member
- [ ] Non-creator employee gets 403 on add/remove
- [ ] Live: creator adds member → new member sees channel in list via `channel_new` or refetch
- [ ] Live: creator removes member → removed user loses access (403 on messages)

**Group pinning:**

- [ ] `setMessagePinned` allows GROUP type
- [ ] Live: pin message in group → appears first in thread
- [ ] Announcement pinning still works (regression)

**Dashboard (FR-DASH-03 — required):**

- [ ] Widget title is "Today's Meetings"
- [ ] Widget shows only events with `startTime` on current local day

**Dashboard real-time (FR-DASH-06 — required if Part D completed; otherwise deferred to Session 26):**

- [ ] `UnreadMessagesWidget` updates on `message_new` without navigation
- [ ] Announcements widget updates on `message_pinned` / announcement notification

---

## Session 26 — Ship Readiness (PRD Section 10)

**Goal:** Meet PRD technical and product success metrics — deployable, seeded, testable, mobile-usable.

**Scope (PRD Section 10 + Phase 10):**

- Application deployable to production (Railway, Render, or VPS)
- Voice calls work between users on different networks (TURN validated in prod)
- New employee operational within 5 minutes (official seed)
- No critical security gaps for V1 scope
- Mobile browsers functional for core flows

### High-level task breakdown

**Part A — Database seed**

- Wire `backend/scripts/seed-team-users.js` as official Prisma seed in `backend/package.json` (`prisma.seed` field)
- Document in README: `npx prisma db seed` after migrate

**Part B — Deploy**

- Add deployment config (Railway `railway.toml` or Render blueprint or Dockerfile — pick one target)
- Production env checklist: `DATABASE_URL`, `JWT_SECRET`, `FRONTEND_URL`, `CLOUDINARY_*`, `EMAIL_*`, `VITE_API_URL`, `TURN_URL` / `TURN_USERNAME` / `TURN_CREDENTIAL` (backend only)
- HTTPS enforced; cookie `secure: true` in production (already conditional in `backend/src/routes/auth.routes.js`)
- Health check: `/health`

**Part C — Minimal test suite**

- Promote core verify scripts into npm scripts, e.g. `npm run verify:session23` … `verify:session25`
- Optional: add GitHub Actions workflow running verify scripts against CI Postgres (stretch)

**Part D — Mobile pass**

- Manual QA checklist (document in session plan):
  - Login, dashboard scroll, messages thread + composer, incoming call overlay, directory grid
  - Fix blocking layout issues only (sidebar collapse, overflow, touch targets)
- Target: Chrome mobile / Safari iOS — latest versions per PRD NFR

**Part F — Dashboard real-time (FR-DASH-06) if slipped from Session 25**

- Same scope as Session 25 Part D: wire `message_new`, `channel_read_update`, `notification_receive`, `message_pinned`, and task events to update widget derived state without full refetches
- Must complete before v1.0.0 tag if not done in Session 25

**Part G — V1 sign-off**

- Run all verify scripts 23–25 green (+ FR-DASH-06 checks whether completed in 25 or 26)
- Manual QA matrix: all FR IDs ticked
- Merge `develop` → `main`; tag `v1.0.0`

**Verify script:** `backend/scripts/verify-session26-ship-readiness.js`

### Verify script checklist — Session 26

- [ ] `package.json` has `prisma.seed` pointing to seed script
- [ ] `npx prisma db seed` creates admin + 3 employees without error
- [ ] Deploy config file exists and documents env vars
- [ ] README updated with production deploy steps
- [ ] `npm run verify:session23` through `verify:session25` all pass
- [ ] Health endpoint returns 200 on deployed URL (or localhost for local ship check)
- [ ] Mobile checklist section present in docs (PASS/FAIL table to fill manually)
- [ ] FR-DASH-06 complete (here or Session 25): unread + announcements widgets update via socket without navigation

---

## V1 completion definition

After Session 26, all rows below must be true:

| FR / Criterion | Session |
|----------------|---------|
| FR-CALL-06 TURN | 23 |
| FR-COMM-05 Search | 23 |
| FR-COMM-03 Read receipts | 24 |
| FR-AUTH-05 Password reset | 24 |
| FR-AUTH-04 Email invite | 24 |
| FR-COMM-08 Group members | 25 |
| FR-COMM-09 Group pin | 25 |
| FR-DASH-03 Today's meetings | 25 |
| FR-DASH-06 Real-time dashboard | 25 (or 26 if slipped) |
| Section 10 deploy + seed + mobile | 26 |

**Explicitly out of scope (V2):** Video calls, screen sharing, AI features, SSO, Elasticsearch/pgvector semantic search.
