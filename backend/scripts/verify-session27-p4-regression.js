/**
 * Session 27 P4 — Production regression (static + live realtime/calls)
 *
 * Usage (production):
 *   API_BASE=https://workshpere.vercel.app
 *   SOCKET_BASE=https://<your-app>.azurewebsites.net
 *   npm run verify:session27-p4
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
  caller: 'houssem@worksphere.com',
  callee: 'khalil@worksphere.com',
};

function readRoot(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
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

async function login(email) {
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  const cookie = parseSetCookie(res.headers);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Login failed for ${email}`);
  return { cookie, user: data.data.user };
}

async function fetchSocketToken(cookie) {
  const res = await fetch(`${API_BASE}/api/auth/socket-token`, {
    headers: { Cookie: cookie },
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error || 'Socket token failed');
  }
  return data.data.token;
}

async function fetchNotifications(cookie) {
  const res = await fetch(`${API_BASE}/api/notifications`, {
    headers: { Cookie: cookie },
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error || 'Notifications fetch failed');
  }
  return data.data.notifications || [];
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

function waitForEvent(socket, event, predicate, timeoutMs = 12000) {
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

function runStaticChecks() {
  const checks = [];
  const vercelJson = readRoot('frontend/vercel.json');
  const socketService = readRoot('frontend/src/services/socket.service.js');
  const topBar = readRoot('frontend/src/components/layout/TopUtilityBar.jsx');
  const newProject = readRoot('frontend/src/components/projects/NewProjectModal.jsx');
  const newEvent = readRoot('frontend/src/components/calendar/NewEventModal.jsx');
  const notifPanel = readRoot('frontend/src/components/notifications/NotificationPanel.jsx');
  const notifService = readRoot('backend/src/services/notification.service.js');
  const callHandlers = readRoot('backend/src/socket/callHandlers.js');
  const schema = readRoot('backend/prisma/schema.prisma');
  const callAudio = readRoot('frontend/src/utils/callAudioOutput.js');

  checks.push(['P0: no socket.io Vercel rewrite', !vercelJson.includes('/socket.io')]);
  checks.push(['P0: socket token + attachCallHandlers', socketService.includes('getSocketToken') && socketService.includes('attachCallHandlers')]);
  checks.push(['P2: compact create button on mobile', topBar.includes('CreateActionButton') && topBar.includes('lg:hidden')]);
  checks.push(['P2: icon-only search on mobile', topBar.includes('hidden lg:inline') && topBar.includes('aria-label="Search"')]);
  checks.push(['P2: New Project modal viewport cap', newProject.includes('90dvh')]);
  checks.push(['P2: New Event modal viewport cap', newEvent.includes('90dvh')]);
  checks.push(['P3: CALL_DECLINED enum', schema.includes('CALL_DECLINED')]);
  checks.push(['P3: notifyCallDeclined service', notifService.includes('notifyCallDeclined')]);
  checks.push(['P3: NotificationPanel decline copy', notifPanel.includes('declined your call')]);
  const declineHandler = callHandlers.match(/socket\.on\('call_decline'[\s\S]*?\n  \}\);/)?.[0] || '';
  checks.push(['P3: decline handler notifies caller only', declineHandler.includes('notifyCallDeclined') && !declineHandler.includes('notifyCallMissed')]);
  checks.push(['Speaker: iOS-safe playback util', callAudio.includes('applySpeakerPlayback') && callAudio.includes('volume')]);

  return checks;
}

async function runLiveChecks() {
  const checks = [];

  try {
    const health = await fetch(`${API_BASE}/health`);
    checks.push(['Live: API health', health.ok]);
  } catch (err) {
    checks.push(['Live: API health', false]);
    return checks;
  }

  let callerSocket;
  let calleeSocket;

  try {
    const caller = await login(USERS.caller);
    const callee = await login(USERS.callee);
    checks.push(['Live: login both users', true]);

    const callerToken = await fetchSocketToken(caller.cookie);
    const calleeToken = await fetchSocketToken(callee.cookie);
    checks.push(['Live: socket tokens', Boolean(callerToken && calleeToken)]);

    callerSocket = await connectSocket(callerToken);
    calleeSocket = await connectSocket(calleeToken);
    checks.push(['Live: dual socket connect to Azure', callerSocket.connected && calleeSocket.connected]);

    const incomingPromise = waitForEvent(
      calleeSocket,
      'call_incoming',
      (p) => p?.callSessionId && p?.caller?.id
    );

    const initiatedPromise = waitForEvent(
      callerSocket,
      'call_initiated',
      (p) => p?.callSessionId && p?.receiver?.id
    );

    callerSocket.emit('call_initiate', { receiverId: Number(callee.user.id) });

    const [incoming, initiated] = await Promise.all([incomingPromise, initiatedPromise]);
    checks.push(['Live: call_incoming reaches callee', incoming.callSessionId === initiated.callSessionId]);

    const declinedEndPromise = waitForEvent(
      callerSocket,
      'call_end',
      (p) => p?.status === 'DECLINED'
    );

    calleeSocket.emit('call_decline', { callSessionId: incoming.callSessionId });
    await declinedEndPromise;
    checks.push(['Live: caller receives call_end DECLINED', true]);

    await new Promise((r) => setTimeout(r, 500));

    const callerNotifications = await fetchNotifications(caller.cookie);
    const declinedNotif = callerNotifications.find((n) => n.type === 'CALL_DECLINED');
    checks.push(['Live: caller has CALL_DECLINED notification', Boolean(declinedNotif)]);

    const calleeNotifications = await fetchNotifications(callee.cookie);
    const recentMissed = calleeNotifications.find(
      (n) => n.type === 'CALL_MISSED' && n.createdAt && Date.now() - new Date(n.createdAt).getTime() < 5000
    );
    checks.push(['Live: callee has no fresh CALL_MISSED on decline', !recentMissed]);
  } catch (err) {
    checks.push([`Live: call decline flow (${err.message})`, false]);
  } finally {
    callerSocket?.disconnect();
    calleeSocket?.disconnect();
  }

  return checks;
}

async function main() {
  let failed = 0;

  console.log('\n=== Session 27 P4 — Static checks ===\n');
  for (const [label, ok] of runStaticChecks()) {
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
    if (!ok) failed += 1;
  }

  console.log('\n=== Session 27 P4 — Live checks ===\n');
  for (const [label, ok] of await runLiveChecks()) {
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
    if (!ok) failed += 1;
  }

  console.log('\n=== Manual five-pillar QA (see docs/production-regression-v1.md) ===\n');
  console.log('- Auth: SPA refresh, Safari iOS cookie persistence');
  console.log('- Messaging: DM realtime, search, pins, uploads');
  console.log('- Calendar: edit/delete events, mobile New Event');
  console.log('- Projects: kanban drag, mobile New Project');
  console.log('- Calls: missed path, speaker-off mic on iOS, phone + desktop');

  console.log(`\n${failed === 0 ? 'ALL AUTOMATED CHECKS PASSED' : `${failed} CHECK(S) FAILED`}\n`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
