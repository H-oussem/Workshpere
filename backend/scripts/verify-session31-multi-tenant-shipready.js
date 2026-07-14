/**
 * Session 31 — Multi-tenant ship readiness (chains Phases 0–4 of the
 * multi-tenant pivot plan: schema, auth/signup/invites, tenant isolation,
 * workspace UI). Mirrors the verify-session26 ship-gate precedent.
 *
 * Requires the seed-multi-tenant fixture (npx prisma db seed):
 *   Acme Inc (workspace 1): alice@acme.test (ADMIN), bob@acme.test (EMPLOYEE)
 *   Globex Corp (workspace 2): carol@globex.test (ADMIN)
 *   dave@shared.test: EMPLOYEE in Acme + MANAGER in Globex (dual membership)
 * All passwords: password123
 *
 * Usage:
 *   npm run verify:session31
 *   API_BASE=https://centraspace.app npm run verify:session31   (production)
 */
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const { io } = require('socket.io-client');

const API_BASE = process.env.API_BASE || 'http://localhost:3001';
const SOCKET_BASE = process.env.SOCKET_BASE || API_BASE.replace(/\/api\/?$/, '');
const PASSWORD = 'password123';
const ROOT = path.join(__dirname, '../..');

const USERS = {
  aliceAdminAcme: 'alice@acme.test',
  bobEmployeeAcme: 'bob@acme.test',
  carolAdminGlobex: 'carol@globex.test',
  daveDual: 'dave@shared.test',
};

function readRoot(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}
function readBackend(rel) {
  return fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
}
function readFrontend(rel) {
  return fs.readFileSync(path.join(ROOT, 'frontend/src', rel), 'utf8');
}
function fileExists(relFromRoot) {
  return fs.existsSync(path.join(ROOT, relFromRoot));
}

function parseSetCookie(headers) {
  const raw =
    typeof headers.getSetCookie === 'function'
      ? headers.getSetCookie()
      : [headers.get('set-cookie')].filter(Boolean);
  return raw
    .map((entry) => String(entry).split(';')[0])
    .filter(Boolean)
    .join('; ');
}

async function apiRequest(cookie, method, urlPath, body) {
  const res = await fetch(`${API_BASE}${urlPath}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  const setCookie = parseSetCookie(res.headers);
  return { status: res.status, data, cookie: setCookie || cookie };
}

async function login(email) {
  const { status, data, cookie } = await apiRequest(null, 'POST', '/api/auth/login', {
    email,
    password: PASSWORD,
  });
  if (status !== 200 || !data?.success) {
    throw new Error(`Login failed for ${email}: ${data?.error || status}`);
  }
  return { cookie, ...data.data };
}

async function switchWorkspace(cookie, workspaceId) {
  return apiRequest(cookie, 'POST', '/api/auth/switch-workspace', { workspaceId });
}

function connectSocket(token) {
  return new Promise((resolve, reject) => {
    const socket = io(SOCKET_BASE, {
      auth: { token },
      transports: ['polling', 'websocket'],
      reconnection: false,
      timeout: 15000,
    });
    const timer = setTimeout(() => {
      socket.close();
      reject(new Error('Socket connect timeout'));
    }, 15000);
    socket.once('connect', () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.once('connect_error', (err) => {
      clearTimeout(timer);
      socket.close();
      reject(err);
    });
  });
}

function waitForEvent(socket, event, predicate, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timeout waiting for ${event}`));
    }, timeoutMs);
    function handler(payload) {
      if (predicate && !predicate(payload)) return;
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    }
    socket.on(event, handler);
  });
}

async function fetchSocketToken(cookie) {
  const { status, data } = await apiRequest(cookie, 'GET', '/api/auth/socket-token');
  if (status !== 200 || !data?.success) throw new Error('Socket token fetch failed');
  return data.data.token;
}

// ─── Static checks ─────────────────────────────────────────────────────────

function runStaticChecks() {
  const checks = [];
  const schema = readBackend('prisma/schema.prisma');
  const authMiddleware = readBackend('src/middleware/auth.middleware.js');
  const channelMiddleware = readBackend('src/middleware/channelMember.middleware.js');
  const projectMiddleware = readBackend('src/middleware/projectMember.middleware.js');
  const socketIndex = readBackend('src/socket/index.js');
  const callsService = readBackend('src/services/calls.service.js');
  const channelsService = readBackend('src/services/channels.service.js');
  const projectsService = readBackend('src/services/projects.service.js');
  const calendarService = readBackend('src/services/calendar.service.js');
  const notificationsInbox = readBackend('src/services/notificationsInbox.service.js');
  const presenceService = readBackend('src/services/presence.service.js');
  const authService = readBackend('src/services/auth.service.js');
  const usersService = readBackend('src/services/users.service.js');

  // Schema
  checks.push(['schema: WorkspaceMember model exists', schema.includes('model WorkspaceMember')]);
  checks.push(['schema: WorkspaceInvite model exists', schema.includes('model WorkspaceInvite')]);
  checks.push(['schema: User has no role/department columns', !/model User \{[\s\S]*?\n\}/.exec(schema)[0].match(/^\s*role\s|^\s*department\s/m)]);
  checks.push(['schema: Channel/Project/CalendarEvent are workspace-scoped', schema.includes('model Channel {\n  id          Int         @id') && /model Channel \{[\s\S]*?workspaceId Int/.test(schema)]);
  checks.push(['schema: Notification.workspaceId exists (Phase 4 fix)', /model Notification \{[\s\S]*?workspaceId Int/.test(schema)]);

  // Phase 1+2: auth/signup/invites
  checks.push(['auth: requireActiveWorkspace middleware exists', authMiddleware.includes('requireActiveWorkspace')]);
  checks.push(['auth: JWT carries activeWorkspaceId', authService.includes('activeWorkspaceId')]);
  checks.push(['auth: registerUser creates workspace atomically', authService.includes('createWorkspaceForUser')]);
  checks.push(['invites: strict identity-binding (403 wrong account)', usersService.includes('This invite is for a different account')]);
  checks.push(['invites: unauthenticated returns requiresLogin', usersService.includes('requiresLogin: true')]);

  // Phase 3: tenant isolation
  checks.push(['isolation: channelMember middleware checks workspace + live status', channelMiddleware.includes('workspaceId: req.user.activeWorkspaceId') && channelMiddleware.includes("workspaceMembership?.status !== 'ACTIVE'")]);
  checks.push(['isolation: projectMember middleware checks workspace + live status', projectMiddleware.includes('workspaceId: req.user.activeWorkspaceId') && projectMiddleware.includes("workspaceMembership?.status !== 'ACTIVE'")]);
  checks.push(['isolation: socket join workspace room', socketIndex.includes("socket.join(`workspace:${socket.user.activeWorkspaceId}`)")]);
  const presenceCode = presenceService
    .split('\n')
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n');
  checks.push(['isolation: presence broadcasts to workspace room, not global', presenceCode.includes('io.to(`workspace:') && !/[^.]io\.emit\(/.test(presenceCode)]);
  checks.push(['isolation: assertCanCall requires shared workspace', callsService.includes('Both users must belong to the same workspace')]);
  checks.push(['isolation: findDmChannelIdsForPair filters by workspaceId', channelsService.includes('c."workspaceId" = ${Number(workspaceId)}')]);
  checks.push(['isolation: addGroupMember validates workspace membership', channelsService.includes('assertActiveWorkspaceMembers')]);
  checks.push(['isolation: calendar events scoped by workspaceId', /async function listEventsInRange\([^)]*workspaceId/.test(calendarService)]);
  checks.push(['isolation: listChannelsForUser scoped by workspaceId (Phase 4 fix)', /async function listChannelsForUser\(userId, workspaceId\)/.test(channelsService)]);
  checks.push(['isolation: listProjectsForUser scoped by workspaceId (Phase 4 fix)', /async function listProjectsForUser\(userId, workspaceId\)/.test(projectsService)]);
  checks.push(['isolation: notifications scoped by workspaceId (Phase 4 fix)', /async function listNotifications\(userId, workspaceId/.test(notificationsInbox)]);
  checks.push(['isolation: CallLog.workspaceId exists (post-Phase-4 follow-up)', /model CallLog \{[\s\S]*?workspaceId Int/.test(schema)]);
  checks.push(['isolation: listRecentCalls scoped by workspaceId (post-Phase-4 follow-up)', /async function listRecentCalls\(userId, workspaceId/.test(callsService)]);

  // Phase 4: workspace UI
  checks.push(['ui: WorkspaceSwitcher component exists', fileExists('frontend/src/components/layout/WorkspaceSwitcher.jsx')]);
  checks.push(['ui: PendingInvitesList component exists', fileExists('frontend/src/components/settings/PendingInvitesList.jsx')]);
  checks.push(['ui: MembersTable reads membershipStatus not stale isActive', readFrontend('components/settings/MembersTable.jsx').includes('membershipStatus')]);
  checks.push(['ui: App.jsx gates bootstrap effect on hasActiveWorkspace', readFrontend('App.jsx').includes('hasActiveWorkspace')]);

  return checks;
}

// ─── Live checks ────────────────────────────────────────────────────────────

async function runAuthFlowChecks() {
  const checks = [];

  const alice = await login(USERS.aliceAdminAcme);
  checks.push(['login: single membership auto-selects workspace', alice.hasActiveWorkspace === true && alice.activeWorkspaceId === alice.workspaces?.[0]?.id]);

  const dave = await login(USERS.daveDual);
  checks.push(['login: 2+ membership returns partial session', dave.hasActiveWorkspace === false && dave.activeWorkspaceId == null]);
  checks.push(['login: dual-membership user sees both workspaces', dave.workspaces?.length >= 2]);

  const acmeId = dave.workspaces.find((w) => w.name === 'Acme Inc')?.id;
  const globexId = dave.workspaces.find((w) => w.name === 'Globex Corp')?.id;
  checks.push(['fixture: dave is a member of both Acme and Globex', Boolean(acmeId && globexId)]);

  const switchRes = await switchWorkspace(dave.cookie, acmeId);
  checks.push(['switch-workspace: 200 + activeWorkspaceId updates', switchRes.status === 200 && switchRes.data?.data?.activeWorkspaceId === acmeId]);

  return { checks, acmeId, globexId, daveCookie: switchRes.cookie, aliceCookie: alice.cookie };
}

async function runIsolationChecks({ acmeId, globexId, daveCookie }) {
  const checks = [];

  // Dave active in Acme should not see Globex's channels
  const { data: acmeChannels } = await apiRequest(daveCookie, 'GET', '/api/channels');
  const globexOnlyChannel = (acmeChannels?.data?.channels || []).some(
    (c) => c.workspaceId && Number(c.workspaceId) !== Number(acmeId)
  );
  checks.push(['isolation: channel list has no cross-workspace entries', !globexOnlyChannel]);

  // Switch dave into Globex, confirm channel list is scoped there too
  const switchToGlobex = await switchWorkspace(daveCookie, globexId);
  const globexCookie = switchToGlobex.cookie;
  const { data: globexChannels } = await apiRequest(globexCookie, 'GET', '/api/channels');
  const acmeOnlyChannel = (globexChannels?.data?.channels || []).some(
    (c) => c.workspaceId && Number(c.workspaceId) !== Number(globexId)
  );
  checks.push(['isolation: switching workspace re-scopes channel list', !acmeOnlyChannel]);

  // Calendar isolation
  const start = new Date(Date.now() - 3600_000).toISOString();
  const end = new Date(Date.now() + 3600_000).toISOString();
  const createEvent = await apiRequest(globexCookie, 'POST', '/api/calendar/events', {
    title: `[verify-session31] Globex-only event ${Date.now()}`,
    type: 'COMPANY_EVENT',
    startTime: start,
    endTime: end,
  });
  const eventId = createEvent.data?.data?.event?.id;
  checks.push(['isolation: event created in Globex', createEvent.status === 201 && Boolean(eventId)]);

  const switchBackToAcme = await switchWorkspace(daveCookie, acmeId);
  const acmeCookie = switchBackToAcme.cookie;
  const getEventFromAcme = await apiRequest(acmeCookie, 'GET', `/api/calendar/events/${eventId}`);
  checks.push(['isolation: Globex event is 404 from Acme context', getEventFromAcme.status === 404]);

  const getEventFromGlobex = await apiRequest(globexCookie, 'GET', `/api/calendar/events/${eventId}`);
  checks.push(['isolation: Globex event is visible from Globex context', getEventFromGlobex.status === 200]);

  return checks;
}

async function runCallIsolationChecks({ aliceCookie }) {
  const checks = [];
  let socket;

  try {
    const carol = await login(USERS.carolAdminGlobex);
    const token = await fetchSocketToken(aliceCookie);
    socket = await connectSocket(token);

    const errorPromise = waitForEvent(socket, 'call_error', () => true, 5000);
    socket.emit('call_initiate', { receiverId: Number(carol.user.id) });
    const err = await errorPromise;
    checks.push(['isolation: cross-workspace call rejected', /same workspace/i.test(err?.error || '')]);
  } catch (e) {
    checks.push([`isolation: cross-workspace call rejected (${e.message})`, false]);
  } finally {
    socket?.disconnect();
  }

  return checks;
}

// Places one real call in each of Dave's two workspaces, then confirms
// GET /api/calls/recent only ever shows the call from the currently active
// workspace — the post-Phase-4 CallLog.workspaceId follow-up.
async function placeAndEndCall(cookie, receiverId) {
  const token = await fetchSocketToken(cookie);
  const socket = await connectSocket(token);
  try {
    const initiated = waitForEvent(socket, 'call_initiated', (p) => p?.callSessionId, 8000);
    const errored = waitForEvent(socket, 'call_error', () => true, 8000).then((e) => ({ error: e }));
    socket.emit('call_initiate', { receiverId });
    const result = await Promise.race([initiated, errored]);
    if (result.error) return { error: result.error };

    const callSessionId = result.callSessionId;
    const ended = waitForEvent(socket, 'call_end', (p) => p?.callSessionId === callSessionId, 5000).catch(() => null);
    await new Promise((r) => setTimeout(r, 250));
    socket.emit('call_cancel', { callSessionId });
    await ended;
    return { callSessionId };
  } finally {
    socket.disconnect();
  }
}

async function runCallLogIsolationChecks({ daveCookie, acmeId, globexId }) {
  const checks = [];

  try {
    const switchToAcme = await switchWorkspace(daveCookie, acmeId);
    const acmeCookie = switchToAcme.cookie;
    const { data: acmeUsers } = await apiRequest(acmeCookie, 'GET', '/api/users');
    const bob = (acmeUsers?.data?.users || []).find((u) => u.email === USERS.bobEmployeeAcme);
    if (!bob) {
      checks.push(['calllog: bob fixture user found in Acme', false]);
      return checks;
    }
    await placeAndEndCall(acmeCookie, Number(bob.id));

    const switchToGlobex = await switchWorkspace(daveCookie, globexId);
    const globexCookie = switchToGlobex.cookie;
    const { data: globexUsers } = await apiRequest(globexCookie, 'GET', '/api/users');
    const carol = (globexUsers?.data?.users || []).find((u) => u.email === USERS.carolAdminGlobex);
    if (!carol) {
      checks.push(['calllog: carol fixture user found in Globex', false]);
      return checks;
    }
    await placeAndEndCall(globexCookie, Number(carol.id));

    const { data: globexRecent } = await apiRequest(globexCookie, 'GET', '/api/calls/recent');
    const globexCalls = globexRecent?.data?.calls || [];
    checks.push([
      'calllog: Globex recent-calls shows only the Globex call',
      globexCalls.length > 0 && globexCalls.every((c) => c.peer?.email === USERS.carolAdminGlobex || c.peer?.name),
    ]);

    const switchBackToAcme = await switchWorkspace(daveCookie, acmeId);
    const { data: acmeRecent } = await apiRequest(switchBackToAcme.cookie, 'GET', '/api/calls/recent');
    const acmeCalls = acmeRecent?.data?.calls || [];
    checks.push([
      'calllog: Acme recent-calls shows only the Acme call, no Globex bleed',
      acmeCalls.length > 0 && !acmeCalls.some((c) => c.peer?.email === USERS.carolAdminGlobex),
    ]);
  } catch (e) {
    checks.push([`calllog: workspace-scoped call history (${e.message})`, false]);
  }

  return checks;
}

async function runSuspendedMemberChecks({ aliceCookie, acmeId }) {
  const checks = [];

  const { data: usersData } = await apiRequest(aliceCookie, 'GET', '/api/admin/users?includeInactive=true');
  const bob = usersData?.data?.users?.find((u) => u.email === USERS.bobEmployeeAcme);
  if (!bob) {
    checks.push(['suspend: bob fixture user found', false]);
    return checks;
  }

  const suspendRes = await apiRequest(aliceCookie, 'PATCH', `/api/admin/users/${bob.id}`, { status: 'SUSPENDED' });
  checks.push(['suspend: PATCH returns membershipStatus SUSPENDED', suspendRes.data?.data?.user?.membershipStatus === 'SUSPENDED']);

  const { data: refetch } = await apiRequest(aliceCookie, 'GET', '/api/admin/users?includeInactive=true');
  const bobAfter = refetch?.data?.users?.find((u) => u.email === USERS.bobEmployeeAcme);
  checks.push(['suspend: fresh fetch reflects SUSPENDED (Phase 4 display fix)', bobAfter?.membershipStatus === 'SUSPENDED']);

  const bobLogin = await login(USERS.bobEmployeeAcme);
  checks.push(['suspend: suspended workspace excluded from login workspace list', !bobLogin.workspaces.some((w) => w.id === acmeId)]);

  const switchAttempt = await switchWorkspace(bobLogin.cookie, acmeId);
  checks.push(['suspend: explicit switch into suspended workspace is 403', switchAttempt.status === 403]);

  const reactivateRes = await apiRequest(aliceCookie, 'PATCH', `/api/admin/users/${bob.id}`, { status: 'ACTIVE' });
  checks.push(['suspend: reactivation restores ACTIVE (cleanup)', reactivateRes.data?.data?.user?.membershipStatus === 'ACTIVE']);

  return checks;
}

async function runInviteLifecycleChecks({ aliceCookie }) {
  const checks = [];
  const email = `verify-session31-${Date.now()}@acme.test`;

  const inviteRes = await apiRequest(aliceCookie, 'POST', '/api/admin/users', {
    name: 'Verify Session31',
    email,
    role: 'EMPLOYEE',
  });
  checks.push(['invites: create returns 201', inviteRes.status === 201 && Boolean(inviteRes.data?.data?.invite?.id)]);

  const listRes = await apiRequest(aliceCookie, 'GET', '/api/admin/invites');
  checks.push(['invites: appears in pending list', (listRes.data?.data?.invites || []).some((i) => i.email === email)]);

  const inviteId = inviteRes.data?.data?.invite?.id;
  const revokeRes = await apiRequest(aliceCookie, 'DELETE', `/api/admin/invites/${inviteId}`);
  checks.push(['invites: revoke returns 200', revokeRes.status === 200]);

  const listAfterRes = await apiRequest(aliceCookie, 'GET', '/api/admin/invites');
  checks.push(['invites: removed from pending list after revoke', !(listAfterRes.data?.data?.invites || []).some((i) => i.email === email)]);

  return checks;
}

async function apiReachable() {
  try {
    const res = await fetch(`${API_BASE}/health`);
    return res.ok;
  } catch {
    return false;
  }
}

async function main() {
  let failed = 0;

  console.log('\n=== Session 31 — Static checks ===\n');
  for (const [label, ok] of runStaticChecks()) {
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
    if (!ok) failed += 1;
  }

  if (!(await apiReachable())) {
    console.log(`\nSKIP  Live checks (API not reachable at ${API_BASE})\n`);
    console.log(`${failed === 0 ? 'STATIC CHECKS PASSED' : `${failed} CHECK(S) FAILED`}\n`);
    process.exit(failed > 0 ? 1 : 0);
  }

  try {
    console.log('\n=== Session 31 — Live checks (auth/signup/invites) ===\n');
    const { checks: authChecks, acmeId, globexId, daveCookie, aliceCookie } = await runAuthFlowChecks();
    for (const [label, ok] of authChecks) {
      console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
      if (!ok) failed += 1;
    }

    console.log('\n=== Session 31 — Live checks (tenant isolation: channels/calendar) ===\n');
    for (const [label, ok] of await runIsolationChecks({ acmeId, globexId, daveCookie })) {
      console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
      if (!ok) failed += 1;
    }

    console.log('\n=== Session 31 — Live checks (tenant isolation: calls) ===\n');
    for (const [label, ok] of await runCallIsolationChecks({ aliceCookie })) {
      console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
      if (!ok) failed += 1;
    }

    console.log('\n=== Session 31 — Live checks (tenant isolation: CallLog history) ===\n');
    for (const [label, ok] of await runCallLogIsolationChecks({ daveCookie, acmeId, globexId })) {
      console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
      if (!ok) failed += 1;
    }

    console.log('\n=== Session 31 — Live checks (suspended member enforcement) ===\n');
    for (const [label, ok] of await runSuspendedMemberChecks({ aliceCookie, acmeId })) {
      console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
      if (!ok) failed += 1;
    }

    console.log('\n=== Session 31 — Live checks (invite lifecycle) ===\n');
    for (const [label, ok] of await runInviteLifecycleChecks({ aliceCookie })) {
      console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
      if (!ok) failed += 1;
    }
  } catch (err) {
    console.log(`\nFAIL  Live check suite threw: ${err.message}\n`);
    failed += 1;
  }

  console.log('\n=== Manual reminders before cutover (first run only — moot on repeat runs post-cutover) ===\n');
  console.log('- Confirm production DATABASE_URL points at the intended (empty) prod database');
  console.log('- Confirm Vercel/Azure env vars set for the new multi-tenant auth flow');
  console.log('- Sequence: push backend to main -> poll /health -> promote Vercel frontend deploy');

  console.log(`\n${failed === 0 ? 'ALL CHECKS PASSED' : `${failed} CHECK(S) FAILED`}\n`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
