# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

WorkSphere — multi-tenant SaaS workspace platform for small companies (5–50 employees): messaging, project management, shared calendar, voice calls, employee directory. Anyone can sign up and create their own workspace (Slack/Notion-style), then invite teammates by email; a person can belong to multiple workspaces and switch between them. Solo developer: Houssem Sassi. Full spec is `WorkSphere_PRD_v1.2_EN.docx` in the repo root — written for the original single-tenant version, so treat it as historical context for feature scope, not as ground truth on the current tenancy model.

**Status:** V1 (single-tenant) was tagged `v1.0.0` and deployed to production. On 2026-07-13/14 the product was pivoted to multi-tenant SaaS — schema, auth/signup/invites, tenant isolation, and a workspace-switcher UI all shipped and verified live at **https://centraspace.app** (custom domain on Vercel — backend stays on the `*.azurewebsites.net` Azure host). Feature work has continued on top of the pivot since (2026-07-15/16): message editing (sender-only), reactions, reply-to-message, a right-click/long-press message menu, typing indicators, voice notes, and persisted + batched email notifications for DMs — see Data model and Notifications below. AI features (channel summarization, task extraction) shipped 2026-07-16 via Google Gemini's free tier — see AI features below. All work happens directly on `main` — `develop` exists but is stale and not part of the actual workflow despite what the README implies. Pushing to `main` auto-deploys the backend to Azure via `.github/workflows/deploy.yml` and the frontend via Vercel; the backend's `start:azure` script runs `prisma migrate deploy` on every boot, so a migration-bearing commit ships to production automatically the moment it reaches `main` — no separate manual step, unless the migration needs a full DB reset first (as the original multi-tenant cutover did; follow-up column additions since then have not).

Current-state docs (check these before assuming something is done or broken):
- `docs/production-regression-v1.md` — post-launch regression checklist, PASS/FAIL per row, now includes the multi-tenant pivot
- `docs/mobile-qa-v1.md` — mobile QA checklist, separate from the above, also live
- `docs/session-plan-23-26.md` — the roadmap that closed the last PRD gaps before v1.0.0 (single-tenant era, historical)
- `docs/deploy-azure-vercel.md` — deployment steps and the frozen production realtime architecture
- `backend/scripts/verify-session31-multi-tenant-shipready.js` — chained ship-gate script for the multi-tenant pivot (schema/auth/isolation/UI), safe to re-run anytime as a regression check, not just pre-cutover

## Commands

### Backend (`/backend`, port 3001)

```powershell
npm run dev              # nodemon src/index.js
npm start                # node src/index.js
npx prisma migrate dev --name <name>   # create + apply a migration (schema changes only go through Prisma)
npx prisma db seed       # seed-multi-tenant.js — Acme Inc + Globex Corp workspaces, password123
npx prisma studio
```

**Seeded fixture** (`backend/scripts/seed-multi-tenant.js`): `alice@acme.test` (ADMIN, Acme Inc), `bob@acme.test` (EMPLOYEE, Acme Inc), `carol@globex.test` (ADMIN, Globex Corp), `dave@shared.test` (member of *both* workspaces — the fixture for testing cross-workspace isolation). All passwords `password123`. The old single-tenant seed (`seed-team-users.js`, `houssem@worksphere.com` etc.) still exists on disk but is no longer wired to `npx prisma db seed` and predates the schema — don't use it.

There is no unit test suite (`npm test` is a stub). Verification is done via a live script that hits a running server + seeded DB:

```powershell
$env:API_BASE="http://localhost:3001"; node scripts/verify-session31-multi-tenant-shipready.js
```

or via `npm run verify:session31`. Needs extra env vars (`SOCKET_BASE`, `API_BASE_AZURE`) when pointed at production — see `docs/production-regression-v1.md`. The six pre-pivot session23–27-p4 scripts (and the `verify:all` aggregate) were deleted 2026-07-14 — they hardcoded logins to the old single-tenant seed accounts (`houssem@worksphere.com` etc.) and had drifted too far from the current multi-tenant fixture shape to fix cheaply; recoverable via git history if ever needed.

### Frontend (`/frontend`, port 5173)

```powershell
npm run dev
npm run build
npm run lint
```

## Architecture

**Stack:** React 19 + Vite (frontend), Node/Express 5 + Prisma (backend), PostgreSQL 17, Socket.io (realtime), WebRTC (calls), Cloudinary (files), Zustand (client state), Tailwind (styling, no UI libraries).

**API shape:** every response is `{ success: true, data }` or `{ success: false, error: "message" }`.

**Auth:** JWT in an httpOnly cookie — never localStorage, never an `Authorization` header. The browser attaches it automatically; the React app never reads or sets the token. `backend/src/middleware/auth.middleware.js` validates it on every protected route. The JWT payload carries `{userId, activeWorkspaceId, role}` — `role` is the caller's role *in that active workspace* (from `WorkspaceMember`, not a column on `User`). A session can be partial (`activeWorkspaceId` absent) right after login for a user with 2+ workspace memberships, until they pick one on `/choose-workspace`; `requireActiveWorkspace` middleware (in `auth.middleware.js`) gates every workspace-scoped router against that case, returning a clean `409` instead of letting a route crash on an undefined workspace id. Switching workspaces (`POST /api/auth/switch-workspace`) re-signs the cookie and the frontend does a full page reload rather than a live in-place refetch.

**Backend layering:** `routes/` (one file per resource) delegate to `services/` (all Prisma queries live here, never in a route handler) which use `utils/*Select.js` helpers to shape returned fields (e.g. never select password hashes). All schema changes go through Prisma migrations, never manual SQL. Soft delete via `deletedAt` on users/messages/tasks/projects/channels — never hard-delete. `workspace.routes.js` (singular) and `workspaces.routes.js` (plural) are deliberately separate, not a typo: singular is active-workspace-scoped (directory/department queries, gated by `requireActiveWorkspace`), plural is cross-workspace (create an additional workspace, used pre- or post-active-selection).

**Realtime (`backend/src/socket/index.js` + `callHandlers.js`):** one Socket.io server handling both chat and WebRTC call signaling. Auth middleware accepts `handshake.auth.token` (used in production, since the `centraspace.app` cookie can't reach the Azure socket origin) or falls back to the cookie (local dev), and does a **live** `WorkspaceMember` status lookup on every handshake rather than trusting the JWT's role claim — sockets are long-lived, so this is where a mid-session suspension actually takes effect. Every socket joins rooms `user:{userId}` and `workspace:{activeWorkspaceId}` (the latter is how presence broadcasts stay workspace-scoped instead of going out via a bare `io.emit()`); channel messaging additionally uses `channel:{channelId}` rooms joined via `channel_join`/`channel_leave`. Socket.io event names are snake_case (`message_send`, `channel_read_update`, etc.). `backend/src/services/typing.service.js` backs ephemeral typing-indicator events — not persisted, in-memory per channel only.

Dashboard realtime is inconsistent by design-gap, not by architecture choice: only `messagesStore.js` has socket subscriptions today, so the unread-messages widget updates live but the tasks/announcements/projects widgets on `Dashboard.jsx` only refresh on mount/route change (`dashboardStore.js` and `projectsStore.js` have no socket listeners). Don't assume a widget is realtime just because the dashboard as a whole is described that way.

**Production topology (frozen since Session 27 — do not change without reading `docs/deploy-azure-vercel.md` first):**
- REST: `centraspace.app` `/api/*` rewrites proxy to Azure (Vercel rewrite config, unaffected by the custom domain) — this keeps the JWT cookie first-party on the frontend's domain.
- Socket.io: frontend connects **directly** to the Azure `*.azurewebsites.net` origin. Never re-add a Vercel `/socket.io` rewrite — WebSocket proxying through Vercel is unreliable and was previously ripped out for this reason.
- Because of the split origin, the socket can't use the REST cookie; the frontend first calls `GET /api/auth/socket-token` (proxied, cookie-authenticated) to get a short-lived JWT, then passes it as `handshake.auth.token`.

**Calls (WebRTC):** peer-to-peer audio, signaled over the same socket. TURN credentials are backend-only env vars (`TURN_URL(S)`, `TURN_USERNAME`, `TURN_CREDENTIAL`) — never exposed as `VITE_TURN_*`, since anything in `VITE_*` is baked into the public JS bundle. The frontend fetches ICE server config from an authenticated `GET /api/calls/ice-config` endpoint instead.

**Frontend structure:** `pages/` are route-level screens (routed in `src/App.jsx`; includes `SignupPage`, `ChooseWorkspacePage`, `AcceptInvitePage` alongside the older `LoginPanel`/`Dashboard`/etc.), `components/<domain>/` (calendar, calls, dashboard, directory, layout, messages, projects, settings, shared) hold one component per file — `layout/WorkspaceSwitcher.jsx` and `settings/PendingInvitesList.jsx` are new since the pivot, `store/` has one Zustand store per domain (`authStore`, `messagesStore`, `callsStore`, `socketStore`, `notificationsStore`, `workspaceStore`, `calendarStore`, `projectsStore`, `directoryStore`, `dashboardStore`, `callsHistoryStore`) — Zustand only, never React Context, for anything global or realtime-driven (Context re-renders every subscriber on each socket event). `authStore` now carries `workspaces`/`activeWorkspaceId`/`hasActiveWorkspace` alongside `user`; `App.jsx`'s socket/channel/notification bootstrap effect is gated on `hasActiveWorkspace` — don't remove that gate, it exists because those calls are workspace-scoped and will 409 without it (see the partial-session case under Auth above). `services/` wrap all HTTP calls (`fetch`/axios) — components never call `fetch` directly. Data-fetching components show a loading skeleton, not a spinner.

**Design system (UI/UX Ledger v3.1):** Tailwind token classes only (`bg-warm-canvas`, `text-ink-primary`, `bg-accent-warm`, etc. — defined in `tailwind.config.js`), never hardcoded hex in components, no inline `style={}` except genuinely dynamic values (e.g. a progress bar width). Display font Plus Jakarta Sans, body font Inter. No MUI/Ant Design/Chakra/etc.

**Data model** (`backend/prisma/schema.prisma`): `Workspace` is the tenant; `WorkspaceMember` is the per-workspace join table carrying `role`/`department`/`status` (`ACTIVE`/`SUSPENDED`/`INVITED`, though `INVITED` is currently unused — invites live in `WorkspaceInvite` until accepted, no membership row exists before that) — `role`/`department` are **not** columns on `User` anymore, a person can hold a different role in each workspace they belong to. `WorkspaceInvite` is separate from `EmailToken`, targets an email+workspace+role triple (not a `User` row) so an invite can be sent before an account exists. `Channel`, `Project`, `CalendarEvent`, `Notification`, and `CallLog` all carry a required `workspaceId` — **every** query that lists or looks up rows in these tables must filter by the caller's `activeWorkspaceId`, not just by user/channel/project membership, or it leaks across tenants (this was the single most common bug class during the pivot — see the several `[Phase 4 fix]`/`[post-Phase-4 follow-up]` entries in `verify-session31-multi-tenant-shipready.js` for the specific incidents). Channels are DM/GROUP/ANNOUNCEMENT with a DB-level constraint capping DM channels at 2 members (the DM-pair lookup is workspace-filtered raw SQL, not just a Prisma query — see `channels.service.js`'s `findDmChannelIdsForPair`); messages carry a generated `search_vector` tsvector column (GIN-indexed) for full-text search rather than `ILIKE`; call events post into the message thread as `MessageType.CALL_EVENT`; `EmailToken` now backs only password-reset (the old admin-invite `EmailTokenType` was dropped from the enum when `WorkspaceInvite` replaced it).

`Message` also carries `editedAt` (set on sender-only edit; `messages.service.js` explicitly rejects editing a `CALL_EVENT` message), `replyToId` (self-relation `MessageReplies`, one level deep — no reply chains), and a `MessageReaction` join model (message × user × emoji). There is no separate `MessageType` for voice notes — they're a regular `TEXT` message with an audio-mime attachment (`upload.middleware.js`'s `AUDIO_MIMES` set: webm/mp4/ogg/mpeg/x-m4a), reusing the same Cloudinary attachment pipeline as files/images, rendered client-side via `VoiceNotePlayer.jsx`.

**Notifications:** `User` carries six `prefX` booleans (`prefTaskAssigned`, `prefMeetingInvite`, `prefAnnouncement`, `prefChatMention`, `prefCallMissed`, `prefDirectMessage`) checked before any in-app or email notification is sent — always check the relevant pref in `notification.service.js` before adding a new trigger. Emails (via `email.service.js`, nodemailer/SMTP) only fire for a recipient who is offline (live socket-room check, not a DB flag) and are throttled by `backend/src/utils/emailBatcher.js` to at most one email per `userId:eventType` pair per 15-minute window — don't bypass the batcher by calling the mailer directly from a new route.

**AI features** (`backend/src/services/ai.service.js`, added 2026-07-16): **Google Gemini** (`@google/genai`), not Claude/Anthropic — same lazy-init pattern as `email.service.js`: presence of `GEMINI_API_KEY` is the enable switch, no separate feature flag. Two endpoints under `/api/ai` (`ai.routes.js`, rate-limited per-user at 15/15min): `POST /channels/:channelId/summarize` and `POST /messages/:messageId/extract-task` (structured JSON via Gemini's `responseSchema`, then created through the *existing* `POST /api/projects/:projectId/tasks` — no schema changes, no new permission model). Frontend entry points: a "Summarize" button in `MessageThread.jsx`'s header, and "Extract task" threaded through *both* `MessageActionsMenu.jsx` (DM right-click/long-press menu) and `MessageStreamItems.jsx`'s inline `MessageItemActions` (group/announcement channels use a different, menu-less action pattern than DMs) — hidden entirely, not just erroring, for non-ADMIN/MANAGER users.

Hard-won Gemini gotchas from initial setup: default model is `gemini-flash-latest` (`GEMINI_MODEL` env var) — `gemini-2.0-flash` and `gemini-2.5-flash` both 404 ("no longer available to new users") on newer Google Cloud projects. Google migrated API keys from `AIzaSy...` to a new `AQ.`-prefixed "Auth key" format in mid-2026; some `AQ.` keys hit a genuine Google-side rollout bug returning `401 ACCESS_TOKEN_TYPE_UNSUPPORTED` even on a correctly-formed raw request (confirmed via curl bypassing the SDK entirely) — if that happens it's not our code, try a fresh AI Studio project/key. `callGemini()` retries once (1.5s delay) on a `503 UNAVAILABLE` "model overloaded" response before failing — observed for real against production, not hypothetical. Production needs `GEMINI_API_KEY`/`GEMINI_MODEL` set separately in Azure App Service → Configuration (not deployed via git; `.env` is gitignored).
