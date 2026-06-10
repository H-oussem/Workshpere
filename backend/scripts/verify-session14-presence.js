/**
 * Session 14 — Real-time presence broadcast verification
 *
 * SERVER_GRACE_MS must match the grace period of the running server
 * (PRESENCE_OFFLINE_GRACE_MS, default 15s). Override via env when the
 * server was started with a shorter grace for faster test runs.
 */
// Short grace for the locally required presence.service (unit tests only).
// Must be set before the service is required; does not affect the server.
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
  const socketSrc = readBackend('socket/index.js');
  const usersRouteSrc = readBackend('routes/users.routes.js');
  const socketFeSrc = read('services/socket.service.js');
  const projectsStoreSrc = read('store/projectsStore.js');
  const appSrc = read('App.jsx');

  checks.push(['presence.service.js exists', fs.existsSync(path.join(__dirname, '../src/services/presence.service.js'))]);
  checks.push(['Set-based socket tracking', presenceSrc.includes('connectionsByUser') && presenceSrc.includes('Set')]);
  checks.push(['OFFLINE grace period', presenceSrc.includes('OFFLINE_GRACE_MS') && presenceSrc.includes('offlineTimers')]);
  checks.push(['statusBeforeDisconnect removed', !presenceSrc.includes('statusBeforeDisconnect')]);
  checks.push(['try/catch on handleUserConnected', presenceSrc.includes('handleUserConnected failed')]);
  checks.push(['PATCH uses presenceService only', usersRouteSrc.includes('presenceService.setUserStatus') && !usersRouteSrc.includes('updateStatus(')]);
  checks.push(['Socket registerSocket with socket.id', socketSrc.includes('registerSocket') && socketSrc.includes('socket.id')]);
  checks.push(['Socket trackDisconnection', socketSrc.includes('trackDisconnection')]);
  checks.push(['user_status_update in socket.service', socketFeSrc.includes("user_status_update")]);
  checks.push(['Fan-out from socket.service not messagesStore init', socketFeSrc.includes('useDirectoryStore') && !socketFeSrc.includes('onUserStatusUpdate')]);
  checks.push(['Null assignee guard', projectsStoreSrc.includes('task.assignee?.id')]);
  checks.push(['App.jsx global initGlobalSocket', appSrc.includes('initGlobalSocket()')]);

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

  // Unit: mock io emissions (real user id)
  presenceService._resetForTests();
  const mockIo = createMockIo();
  await presenceService.setUserStatus(mockIo, testUser.id, 'BUSY');
  checks.push([
    'Unit: setUserStatus emits user_status_update',
    mockIo.emissions.some(
      (e) =>
        e.event === 'user_status_update' &&
        Number(e.payload.userId) === Number(testUser.id) &&
        e.payload.status === 'BUSY'
    ),
  ]);
  await setDbStatus(testUser.id, savedTestUserStatus);

  presenceService._resetForTests();
  await setDbStatus(testUser.id, 'OFFLINE');
  presenceService.registerSocket(testUser.id, 'sock-a');
  checks.push([
    'Unit: first connection tracked',
    presenceService._getConnectionCount(testUser.id) === 1,
  ]);

  await presenceService.handleUserConnected(mockIo, testUser.id);

  presenceService.trackDisconnection(mockIo, testUser.id, 'sock-a');
  await sleep(GRACE_MS + 100);
  checks.push([
    'Unit: grace offline emits OFFLINE',
    mockIo.emissions.some(
      (e) => e.event === 'user_status_update' && e.payload.status === 'OFFLINE'
    ),
  ]);

  presenceService._resetForTests();
  await setDbStatus(testUser.id, 'BUSY');
  const multiTabIo = createMockIo(['sock-2']);
  presenceService.registerSocket(testUser.id, 'sock-1');
  presenceService.registerSocket(testUser.id, 'sock-2');
  presenceService.trackDisconnection(multiTabIo, testUser.id, 'sock-1');
  await sleep(GRACE_MS + 100);
  checks.push([
    'Unit: multi-tab — one disconnect does not offline',
    !multiTabIo.emissions.some(
      (e) =>
        Number(e.payload?.userId) === Number(testUser.id) &&
        e.payload?.status === 'OFFLINE'
    ),
  ]);
  presenceService.trackDisconnection(multiTabIo, testUser.id, 'sock-2');
  await setDbStatus(testUser.id, savedTestUserStatus);
  presenceService._resetForTests();

  const admin = new ApiClient();
  const employee = new ApiClient();
  const adminUser = await admin.login(USERS.admin);
  await employee.login(USERS.employee);

  const originalAdminStatus = adminUser.status;
  const originalEmployeeStatus = await getDbStatus(employee.userId);

  try {
    const unauthRes = await fetch(`${BASE}/api/users/me/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'BUSY' }),
    });
    checks.push(['API: unauthenticated PATCH → 401', unauthRes.status === 401]);

    const invalidRes = await admin.request('PATCH', '/api/users/me/status', { status: 'INVALID' });
    checks.push(['API: invalid status → 400', invalidRes.status === 400]);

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

    checks.push(['API: PATCH status → 200', patchRes.status === 200 && patchRes.data?.data?.user?.status === 'MEETING']);
    checks.push([
      'Socket: peer receives user_status_update',
      Number(event.userId) === Number(employee.userId) && event.status === 'MEETING',
    ]);

    await setDbStatus(employee.userId, 'BUSY');
    const offlinePromise = waitForStatusUpdate(
      listenerSocket,
      { userId: employee.userId, status: 'OFFLINE' },
      SERVER_GRACE_MS + 5000
    );

    const busySocket = connectSocketClient(employee.cookie);
    await new Promise((resolve, reject) => {
      busySocket.on('connect', resolve);
      busySocket.on('connect_error', (err) => reject(err));
      setTimeout(() => reject(new Error('busy socket connect timeout')), 8000);
    });

    busySocket.disconnect();
    const offlineEvent = await offlinePromise;
    await sleep(500);

    const dbAfterGrace = await getDbStatus(employee.userId);
    checks.push(['BUSY disconnect: OFFLINE broadcast after grace', offlineEvent.status === 'OFFLINE']);
    checks.push(['BUSY disconnect: DB is OFFLINE until reconnect restore', dbAfterGrace === 'OFFLINE']);

    const availableRestorePromise = waitForStatusUpdate(listenerSocket, {
      userId: employee.userId,
      status: 'AVAILABLE',
    });

    const reconnectSocket = connectSocketClient(employee.cookie);
    await new Promise((resolve, reject) => {
      reconnectSocket.on('connect', resolve);
      reconnectSocket.on('connect_error', (err) => reject(err));
      setTimeout(() => reject(new Error('reconnect timeout')), 8000);
    });
    const availableRestoreEvent = await availableRestorePromise;
    const dbAfterReconnect = await getDbStatus(employee.userId);

    checks.push([
      'OFFLINE reconnect after grace: broadcasts AVAILABLE',
      availableRestoreEvent.status === 'AVAILABLE',
    ]);
    checks.push(['OFFLINE reconnect after grace: DB is AVAILABLE', dbAfterReconnect === 'AVAILABLE']);

    reconnectSocket.disconnect();
    listenerSocket.disconnect();
  } finally {
    await setDbStatus(admin.userId, originalAdminStatus);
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
