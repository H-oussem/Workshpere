/**
 * Session 15 — Presence UX (Sidebar Status Control) verification
 */
process.env.PRESENCE_OFFLINE_GRACE_MS = '200';
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const { io } = require('../../frontend/node_modules/socket.io-client');
const prisma = require('../src/utils/prisma');

const BASE = process.env.API_BASE || 'http://localhost:3001';
const PASSWORD = 'password123';
const GRACE_MS = 200;
const SERVER_GRACE_MS = Number(process.env.SERVER_PRESENCE_GRACE_MS) || 15_000;

const USERS = {
  admin: 'houssem@worksphere.com',
  employee: 'khalil@worksphere.com',
};

function parseSetCookie(headers) {
  const raw = typeof headers.getSetCookie === 'function'
    ? headers.getSetCookie()
    : [headers.get('set-cookie')].filter(Boolean);
  return raw
    .map((entry) => String(entry).split(';')[0])
    .filter(Boolean)
    .join('; ');
}

class ApiClient {
  constructor() {
    this.cookie = '';
    this.userId = null;
  }

  async login(email) {
    const res = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: PASSWORD }),
    });
    this.cookie = parseSetCookie(res.headers);
    const data = await res.json();
    if (!res.ok) throw new Error(`Login failed: ${data.error}`);
    this.userId = data.data.user.id;
    return data.data.user;
  }

  async logout() {
    const res = await fetch(`${BASE}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: this.cookie },
    });
    this.cookie = '';
    return res.json();
  }

  async request(method, urlPath, body) {
    const res = await fetch(`${BASE}${urlPath}`, {
      method,
      headers: { 'Content-Type': 'application/json', Cookie: this.cookie },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    return { status: res.status, data };
  }
}

function connectSocketClient(cookie) {
  return io(BASE, {
    transports: ['websocket'],
    extraHeaders: { Cookie: cookie },
    reconnection: false,
  });
}

function waitForStatusUpdate(socket, { userId, status }, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off('user_status_update', handler);
      reject(new Error(`Timeout waiting for user ${userId} → ${status}`));
    }, timeoutMs);

    function handler(payload) {
      if (Number(payload.userId) === Number(userId) && payload.status === status) {
        clearTimeout(timer);
        socket.off('user_status_update', handler);
        resolve(payload);
      }
    }

    socket.on('user_status_update', handler);
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function read(rel) {
  return fs.readFileSync(path.join(__dirname, '../../frontend/src', rel), 'utf8');
}

function readBackend(rel) {
  return fs.readFileSync(path.join(__dirname, '../src', rel), 'utf8');
}

function createMockIo(connectedSocketIds = []) {
  const emissions = [];
  return {
    emissions,
    emit: (event, payload) => {
      emissions.push({ event, payload });
    },
    in: () => ({
      fetchSockets: async () => connectedSocketIds.map((id) => ({ id })),
    }),
  };
}

async function getDbStatus(userId) {
  const user = await prisma.user.findUnique({
    where: { id: Number(userId) },
    select: { status: true },
  });
  return user?.status;
}

async function setDbStatus(userId, status) {
  await prisma.user.update({
    where: { id: Number(userId) },
    data: { status },
  });
}

async function main() {
  const checks = [];
  const presenceSrc = readBackend('services/presence.service.js');
  const authRouteSrc = readBackend('routes/auth.routes.js');
  const globalSidebarSrc = read('components/layout/GlobalSidebar.jsx');

  checks.push([
    'Static: UserPresenceMenu.jsx exists',
    fs.existsSync(path.join(__dirname, '../../frontend/src/components/layout/UserPresenceMenu.jsx')),
  ]);
  checks.push([
    'Static: presenceDisplay.js exists',
    fs.existsSync(path.join(__dirname, '../../frontend/src/utils/presenceDisplay.js')),
  ]);
  checks.push([
    'Static: usePresenceStatus.js exists',
    fs.existsSync(path.join(__dirname, '../../frontend/src/hooks/usePresenceStatus.js')),
  ]);
  checks.push([
    'Static: GlobalSidebar imports UserPresenceMenu',
    globalSidebarSrc.includes('UserPresenceMenu'),
  ]);
  const presenceMenuSrc = read('components/layout/UserPresenceMenu.jsx');
  checks.push([
    'Static: escape hatch uses status !== AVAILABLE',
    presenceMenuSrc.includes("user?.status !== 'AVAILABLE'"),
  ]);
  checks.push([
    'Static: statusBeforeDisconnect absent from presence.service.js',
    !presenceSrc.includes('statusBeforeDisconnect'),
  ]);
  checks.push([
    'Static: markUserLoggedOut in presence service',
    presenceSrc.includes('markUserLoggedOut'),
  ]);
  checks.push([
    'Static: auth logout route calls markUserLoggedOut',
    authRouteSrc.includes('markUserLoggedOut'),
  ]);

  const { pathToFileURL } = require('url');
  const { formatPresenceLabel } = await import(
    pathToFileURL(path.join(__dirname, '../../frontend/src/utils/presenceDisplay.js')).href
  );
  checks.push(['Unit: formatPresenceLabel(AVAILABLE)', formatPresenceLabel('AVAILABLE') === 'Available']);
  checks.push(['Unit: formatPresenceLabel(OFFLINE)', formatPresenceLabel('OFFLINE') === 'Offline']);
  checks.push([
    'Unit: formatPresenceLabel(MEETING)',
    formatPresenceLabel('MEETING') === 'In a Meeting',
  ]);

  const testUser = await prisma.user.findFirst({
    where: { email: USERS.employee, isActive: true, deletedAt: null },
    select: { id: true, status: true },
  });

  if (!testUser) {
    console.error('Test user not found — seed database first');
    process.exit(1);
  }

  const presenceService = require('../src/services/presence.service');
  const savedTestUserStatus = testUser.status;

  presenceService._resetForTests();
  await setDbStatus(testUser.id, 'OFFLINE');
  const mockIo = createMockIo();
  presenceService.registerSocket(testUser.id, 'sock-reconnect');
  await presenceService.handleUserConnected(mockIo, testUser.id);
  const dbAfterOfflineReconnect = await getDbStatus(testUser.id);
  checks.push([
    'Reconnect after grace OFFLINE → AVAILABLE',
    dbAfterOfflineReconnect === 'AVAILABLE',
  ]);
  checks.push([
    'Reconnect after grace emits AVAILABLE',
    mockIo.emissions.some(
      (e) => e.event === 'user_status_update' && e.payload.status === 'AVAILABLE'
    ),
  ]);

  presenceService._resetForTests();
  await setDbStatus(testUser.id, 'BUSY');
  const graceIo = createMockIo();
  presenceService.registerSocket(testUser.id, 'sock-grace-1');
  presenceService.trackDisconnection(graceIo, testUser.id, 'sock-grace-1');
  presenceService.registerSocket(testUser.id, 'sock-grace-2');
  await presenceService.handleUserConnected(graceIo, testUser.id);
  await sleep(GRACE_MS + 100);
  const dbAfterGraceReconnect = await getDbStatus(testUser.id);
  checks.push([
    'Reconnect within grace, DB still BUSY',
    dbAfterGraceReconnect === 'BUSY',
  ]);
  checks.push([
    'Reconnect within grace: no spurious broadcast',
    !graceIo.emissions.some((e) => e.event === 'user_status_update'),
  ]);
  await setDbStatus(testUser.id, savedTestUserStatus);
  presenceService._resetForTests();

  const admin = new ApiClient();
  const employee = new ApiClient();
  await admin.login(USERS.admin);
  const employeeUser = await employee.login(USERS.employee);

  const originalEmployeeStatus = employeeUser.status;

  try {
    await employee.request('PATCH', '/api/users/me/status', { status: 'BUSY' });

    const listenerSocket = connectSocketClient(admin.cookie);
    const meetingPromise = waitForStatusUpdate(listenerSocket, {
      userId: employee.userId,
      status: 'MEETING',
    });

    await new Promise((resolve, reject) => {
      listenerSocket.on('connect', resolve);
      listenerSocket.on('connect_error', (err) => reject(err));
      setTimeout(() => reject(new Error('listener connect timeout')), 8000);
    });

    const patchRes = await employee.request('PATCH', '/api/users/me/status', { status: 'MEETING' });
    const event = await meetingPromise;
    checks.push(['PATCH override broadcasts to peer', event.status === 'MEETING']);
    checks.push(['PATCH override → 200', patchRes.status === 200]);

    const busySocket = connectSocketClient(employee.cookie);
    await new Promise((resolve, reject) => {
      busySocket.on('connect', resolve);
      busySocket.on('connect_error', (err) => reject(err));
      setTimeout(() => reject(new Error('busy socket connect timeout')), 8000);
    });
    busySocket.disconnect();
    await sleep(300);

    const logoutRes = await employee.logout();
    checks.push(['Logout succeeds', logoutRes.success === true]);

    const dbAfterLogout = await getDbStatus(employee.userId);
    checks.push(['Logout → immediate OFFLINE in DB', dbAfterLogout === 'OFFLINE']);

    const reloginUser = await employee.login(USERS.employee);
    const reloginSocket = connectSocketClient(employee.cookie);
    await new Promise((resolve, reject) => {
      reloginSocket.on('connect', resolve);
      reloginSocket.on('connect_error', (err) => reject(err));
      setTimeout(() => reject(new Error('relogin socket timeout')), 8000);
    });
    await sleep(500);
    const dbAfterRelogin = await getDbStatus(employee.userId);
    checks.push([
      'Logout → immediate relogin starts AVAILABLE',
      dbAfterRelogin === 'AVAILABLE' || reloginUser.status === 'AVAILABLE',
    ]);

    reloginSocket.disconnect();
    listenerSocket.disconnect();
  } finally {
    await setDbStatus(employee.userId, originalEmployeeStatus);
    presenceService._resetForTests();
  }

  let passed = 0;
  let failed = 0;
  for (const [label, ok] of checks) {
    console.log(`${ok ? 'PASS' : 'FAIL'}: ${label}`);
    if (ok) passed += 1;
    else failed += 1;
  }

  console.log(`\n${passed}/${checks.length} checks passed`);
  if (failed > 0) process.exit(1);
}

main()
  .catch((err) => {
    console.error('Verify script error:', err.message);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
