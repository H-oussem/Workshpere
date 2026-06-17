/**
 * Session 27 — Production realtime (socket direct to Azure + token bridge)
 */
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const { io } = require('socket.io-client');

const API_BASE = process.env.API_BASE || 'http://localhost:3001';
const SOCKET_BASE = process.env.SOCKET_BASE || API_BASE.replace(/\/api\/?$/, '');
const PASSWORD = 'password123';
const ADMIN_EMAIL = 'houssem@worksphere.com';
const ROOT = path.join(__dirname, '../..');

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
  if (!res.ok) throw new Error(data.error || 'Login failed');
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

function connectWithToken(token) {
  return new Promise((resolve, reject) => {
    const socket = io(SOCKET_BASE, {
      auth: { token },
      transports: ['polling', 'websocket'],
      timeout: 15000,
    });

    const timer = setTimeout(() => {
      socket.close();
      reject(new Error('Socket connect timeout'));
    }, 15000);

    socket.on('connect', () => {
      clearTimeout(timer);
      socket.disconnect();
      resolve();
    });

    socket.on('connect_error', (err) => {
      clearTimeout(timer);
      socket.close();
      reject(err);
    });
  });
}

async function main() {
  let failed = 0;
  const vercelJson = readRoot('frontend/vercel.json');
  const socketService = readRoot('frontend/src/services/socket.service.js');
  const authRoutes = readRoot('backend/src/routes/auth.routes.js');
  const socketIndex = readRoot('backend/src/socket/index.js');

  const staticChecks = [
    ['vercel.json has no socket.io rewrite', !vercelJson.includes('/socket.io')],
    ['GET /socket-token route exists', authRoutes.includes("'/socket-token'")],
    ['Socket handshake reads auth.token', socketIndex.includes('handshake.auth?.token')],
    ['Frontend fetches socket token in prod', socketService.includes('getSocketToken')],
    ['Frontend reconnect_attempt refreshes token', socketService.includes('reconnect_attempt')],
    ['Call handlers attach after socket ready', socketService.includes('attachCallHandlers')],
    ['socketStore exists', fs.existsSync(path.join(ROOT, 'frontend/src/store/socketStore.js'))],
  ];

  console.log('\n=== Session 27 — Static checks ===\n');
  for (const [label, ok] of staticChecks) {
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
    if (!ok) failed += 1;
  }

  console.log('\n=== Session 27 — Live checks ===\n');

  try {
    const health = await fetch(`${API_BASE}/health`);
    const healthOk = health.ok;
    console.log(`${healthOk ? 'PASS' : 'FAIL'}  GET ${API_BASE}/health → ${health.status}`);
    if (!healthOk) failed += 1;
  } catch (err) {
    console.log(`FAIL  GET ${API_BASE}/health (${err.message})`);
    failed += 1;
  }

  try {
    const { cookie } = await login(ADMIN_EMAIL);
    console.log('PASS  login via API_BASE');

    const token = await fetchSocketToken(cookie);
    console.log('PASS  GET /api/auth/socket-token');

    await connectWithToken(token);
    console.log(`PASS  socket.io connect to ${SOCKET_BASE}`);
  } catch (err) {
    console.log(`FAIL  realtime handshake (${err.message})`);
    failed += 1;
  }

  console.log(`\n${failed === 0 ? 'ALL CHECKS PASSED' : `${failed} CHECK(S) FAILED`}\n`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
