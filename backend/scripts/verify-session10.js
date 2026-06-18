/**
 * Session 10 — Voice calls verification
 */
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const prisma = require('../src/utils/prisma');

const BASE = process.env.API_BASE || 'http://localhost:3001';
const PASSWORD = 'password123';

class ApiClient {
  constructor() {
    this.cookie = '';
  }

  async login(email) {
    const res = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: PASSWORD }),
    });
    const raw = typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : [res.headers.get('set-cookie')].filter(Boolean);
    this.cookie = raw.map((c) => String(c).split(';')[0]).filter(Boolean).join('; ');
    const data = await res.json();
    if (!res.ok) throw new Error(`Login failed: ${data.error}`);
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

function read(rel) {
  return fs.readFileSync(path.join(__dirname, '../../frontend/src', rel), 'utf8');
}

function readBackend(rel) {
  return fs.readFileSync(path.join(__dirname, '../src', rel), 'utf8');
}

async function main() {
  const checks = [];
  const root = path.join(__dirname, '../../frontend/src');

  const backendFiles = [
    'services/calls.service.js',
    'socket/callHandlers.js',
    'routes/calls.routes.js',
  ];

  const frontendFiles = [
    'store/callsStore.js',
    'services/webrtc.service.js',
    'components/calls/CallButton.jsx',
    'components/calls/IncomingCallModal.jsx',
    'components/calls/ActiveCallOverlay.jsx',
  ];

  for (const file of backendFiles) {
    checks.push([`Backend exists: ${file}`, fs.existsSync(path.join(__dirname, '../src', file))]);
  }

  for (const file of frontendFiles) {
    checks.push([`Frontend exists: ${file}`, fs.existsSync(path.join(root, file))]);
  }

  const callsServiceSrc = readBackend('services/calls.service.js');
  const callHandlersSrc = readBackend('socket/callHandlers.js');
  const socketSrc = readBackend('socket/index.js');
  const notifSrc = readBackend('services/notification.service.js');
  const emailSrc = readBackend('services/email.service.js');
  const callsStoreSrc = read('store/callsStore.js');
  const webrtcSrc = read('services/webrtc.service.js');
  const messageThreadSrc = read('components/messages/MessageThread.jsx');
  const notifPanelSrc = read('components/notifications/NotificationPanel.jsx');
  const appSrc = read('App.jsx');
  const socketFeSrc = read('services/socket.service.js');

  checks.push(['§A: ICE queue drain logic', callsStoreSrc.includes('pendingIceCandidates') && callsStoreSrc.includes('drainIceCandidateQueue')]);
  checks.push(['§A: queue before remoteDescriptionSet', callsStoreSrc.includes('remoteDescriptionSet') && callsStoreSrc.includes('queueOrAddIceCandidate')]);
  checks.push(['§B: track.stop in closePeerConnection', webrtcSrc.includes('track.stop()')]);
  checks.push(['§B: teardownCall in callsStore', callsStoreSrc.includes('teardownCall')]);
  checks.push(['§C: disconnect handler', socketSrc.includes("socket.on('disconnect'") && socketSrc.includes('handleUserDisconnect')]);
  checks.push(['§C: isUserInCall usage', callHandlersSrc.includes('isUserInCall') || socketSrc.includes('isUserInCall')]);
  checks.push(['§D: ring timeout 30000ms', callsServiceSrc.includes('30_000') && !callsServiceSrc.includes('45_000')]);
  checks.push(['§E: notifyCallMissed', notifSrc.includes('notifyCallMissed') && notifSrc.includes('CALL_MISSED')]);
  checks.push(['§E: notifyCallDeclined', notifSrc.includes('notifyCallDeclined') && notifSrc.includes('CALL_DECLINED')]);
  checks.push(['§E: decline handler notifies caller', callHandlersSrc.includes('notifyCallDeclined') && callHandlersSrc.includes("status: 'DECLINED'")]);
  checks.push(['§E: sendMissedCallEmail', emailSrc.includes('sendMissedCallEmail') && notifSrc.includes('sendMissedCallEmail')]);
  checks.push(['§E: offline room check', notifSrc.includes('rooms.get') && notifSrc.includes('prefCallMissed')]);
  checks.push(['§F: PERMISSION_DENIED state', callsStoreSrc.includes('PERMISSION_DENIED') && webrtcSrc.includes('NotAllowedError')]);
  checks.push(['§G: CONNECTION_FAILED + connecting timer', callsStoreSrc.includes('CONNECTION_FAILED') && callsStoreSrc.includes('CONNECTING_TIMEOUT_MS') && callsStoreSrc.includes('retryConnection')]);
  checks.push(['MessageThread CallButton', messageThreadSrc.includes('CallButton')]);
  checks.push(['NotificationPanel CALL_MISSED', notifPanelSrc.includes('CALL_MISSED') && notifPanelSrc.includes('dmUserId')]);
  checks.push(['NotificationPanel CALL_DECLINED', notifPanelSrc.includes('CALL_DECLINED') && notifPanelSrc.includes('declined your call')]);
  checks.push(['App global call overlays', appSrc.includes('IncomingCallModal') && appSrc.includes('ActiveCallOverlay') && appSrc.includes('initCallSocket')]);
  checks.push(['Socket call emit helpers', socketFeSrc.includes('emitCallInitiate') && socketFeSrc.includes('bindCallHandlers')]);

  const admin = new ApiClient();
  await admin.login('houssem@worksphere.com');

  const recentRes = await admin.request('GET', '/api/calls/recent?limit=5');
  checks.push([
    'API: GET /api/calls/recent',
    recentRes.status === 200 && Array.isArray(recentRes.data?.data?.calls),
  ]);

  console.log('\nSession 10 automated checks:\n');
  let failed = 0;
  for (const [name, pass] of checks) {
    console.log(`${pass ? 'PASS' : 'FAIL'} — ${name}`);
    if (!pass) failed += 1;
  }

  await prisma.$disconnect();

  if (failed > 0) {
    console.log(`\n${failed} check(s) failed.`);
    process.exit(1);
  }
  console.log('\nAll automated checks passed.');
}

main().catch(async (err) => {
  console.error('Session 10 verify error:', err.message);
  await prisma.$disconnect();
  process.exit(1);
});
