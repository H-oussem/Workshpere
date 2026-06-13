/**
 * Session 17 — Announcement & Mention Notifications verification
 */
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const { io } = require('../../frontend/node_modules/socket.io-client');
const prisma = require('../src/utils/prisma');
const { parseMentionedUserIds } = require('../src/utils/mentionParser');
const {
  queueBatchedEmail,
  flushBatchedEmailForTest,
  clearAllBatchesForTest,
  getBatchEventsForTest,
  BATCH_WINDOW_MS,
} = require('../src/utils/emailBatcher');

const BASE = process.env.API_BASE || 'http://localhost:3001';
const PASSWORD = 'password123';

const USERS = {
  admin: 'houssem@worksphere.com',
  employee: 'khalil@worksphere.com',
};

function read(rel) {
  return fs.readFileSync(path.join(__dirname, '../../frontend/src', rel), 'utf8');
}

function readBackend(rel) {
  return fs.readFileSync(path.join(__dirname, '../src', rel), 'utf8');
}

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
    this.user = null;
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
    this.user = data.data.user;
    return this.user;
  }

  async request(method, urlPath, body) {
    const res = await fetch(`${BASE}${urlPath}`, {
      method,
      headers: { 'Content-Type': 'application/json', Cookie: this.cookie },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => null);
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

async function waitForSocketConnect(socket, label = 'socket') {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} connect timeout`)), 8000);
    socket.on('connect', () => {
      clearTimeout(timer);
      resolve();
    });
    socket.on('connect_error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

async function getAnnouncementChannelId(admin) {
  const res = await admin.request('GET', '/api/channels');
  const channels = res.data?.data?.channels || [];
  const ann = channels.find((c) => c.type === 'ANNOUNCEMENT');
  return ann?.id ?? null;
}

async function getGroupChannelWithMembers(admin, employeeUserId) {
  const res = await admin.request('GET', '/api/channels');
  const channels = res.data?.data?.channels || [];
  const group = channels.find(
    (c) =>
      c.type === 'GROUP' &&
      c.members?.some((m) => Number(m.userId) === Number(employeeUserId))
  );
  return group?.id ?? null;
}

async function runStaticChecks() {
  const checks = [];

  checks.push([
    'File: messageDispatch.service.js',
    fs.existsSync(path.join(__dirname, '../src/services/messageDispatch.service.js')),
  ]);
  checks.push([
    'File: mentionParser.js',
    fs.existsSync(path.join(__dirname, '../src/utils/mentionParser.js')),
  ]);
  checks.push([
    'File: emailBatcher.js',
    fs.existsSync(path.join(__dirname, '../src/utils/emailBatcher.js')),
  ]);

  const dispatchSrc = readBackend('services/messageDispatch.service.js');
  const notifSrc = readBackend('services/notification.service.js');
  const emailSrc = readBackend('services/email.service.js');
  const batcherSrc = readBackend('utils/emailBatcher.js');
  const parserSrc = readBackend('utils/mentionParser.js');
  const channelsSrc = readBackend('services/channels.service.js');
  const routesSrc = readBackend('routes/channels.routes.js');
  const socketSrc = readBackend('socket/index.js');

  const broadcastCallIdx = dispatchSrc.indexOf('broadcastMessageNew(io');
  const guardIdx = dispatchSrc.indexOf("channel.type === 'ANNOUNCEMENT' && sender.role === 'EMPLOYEE'");
  checks.push([
    'FR-COMM-10: EMPLOYEE guard before broadcast',
    guardIdx !== -1 && broadcastCallIdx !== -1 && guardIdx < broadcastCallIdx,
  ]);

  checks.push([
    'FR-COMM-11: fetchAnnouncementRecipients uses active users query',
    notifSrc.includes('fetchAnnouncementRecipients') &&
      notifSrc.includes('prefAnnouncement: true') &&
      notifSrc.includes('isActive: true'),
  ]);

  checks.push([
    'FR-NOTIF-01: 15-min batch window',
    BATCH_WINDOW_MS === 15 * 60 * 1000 &&
      (batcherSrc.includes('15 * 60 * 1000') || batcherSrc.includes('900_000')),
  ]);

  checks.push([
    'Mention parser: sort by name length',
    parserSrc.includes('.sort') && parserSrc.includes('length'),
  ]);

  checks.push([
    'resolveChannelName exported',
    channelsSrc.includes('function resolveChannelName'),
  ]);

  checks.push([
    'REST uses dispatchNewMessage',
    routesSrc.includes('dispatchNewMessage'),
  ]);
  checks.push([
    'Socket uses dispatchNewMessage',
    socketSrc.includes('dispatchNewMessage'),
  ]);

  checks.push([
    'notifyAnnouncement + notifyChatMention exported',
    notifSrc.includes('notifyAnnouncement') && notifSrc.includes('notifyChatMention'),
  ]);

  checks.push([
    'Batched email helpers',
    emailSrc.includes('sendBatchedAnnouncementEmail') &&
      emailSrc.includes('sendBatchedChatMentionEmail'),
  ]);

  checks.push([
    'Offline uses queueBatchedEmail',
    notifSrc.includes('queueBatchedEmail'),
  ]);

  const notifPanel = read('components/notifications/NotificationPanel.jsx');
  const chatWs = read('pages/ChatWorkspace.jsx');
  const composer = read('components/messages/MessageComposer.jsx');

  checks.push([
    'NotificationPanel ANNOUNCEMENT + CHAT_MENTION',
    notifPanel.includes("case 'ANNOUNCEMENT'") && notifPanel.includes("case 'CHAT_MENTION'"),
  ]);
  checks.push([
    'ChatWorkspace channelId param',
    chatWs.includes("searchParams.get('channelId')"),
  ]);
  checks.push([
    'MessageComposer @ picker',
    composer.includes('mentionPicker') && composer.includes('mentionCandidates'),
  ]);

  const mentionIds = parseMentionedUserIds(
    'Hello @Khalil and @Houssem Sassi',
    [
      { userId: 1, user: { id: 1, name: 'Houssem Sassi', isActive: true, deletedAt: null } },
      { userId: 2, user: { id: 2, name: 'Khalil', isActive: true, deletedAt: null } },
    ],
    1
  );
  checks.push([
    'Parser unit: longest name + excludes sender',
    mentionIds.length === 1 && mentionIds[0] === 2,
  ]);

  return checks;
}

async function runLiveChecks() {
  const checks = [];

  try {
    await fetch(`${BASE}/health`);
  } catch {
    checks.push(['Live: API reachable', false]);
    return checks;
  }

  const admin = new ApiClient();
  const employee = new ApiClient();
  await admin.login(USERS.admin);
  await employee.login(USERS.employee);

  const annChannelId = await getAnnouncementChannelId(admin);
  checks.push(['Live: announcement channel exists', Boolean(annChannelId)]);

  if (annChannelId) {
    const employeeSocket = connectSocketClient(employee.cookie);
    await waitForSocketConnect(employeeSocket, 'employee listener');
    const received = [];
    employeeSocket.on('notification_receive', (payload) => {
      received.push(payload);
    });
    await new Promise((resolve) => setTimeout(resolve, 300));

    const postRes = await admin.request('POST', `/api/channels/${annChannelId}/messages`, {
      content: `[S17TEST] Announcement ${Date.now()}`,
    });
    checks.push(['Live: admin posts announcement', postRes.status === 201]);

    await new Promise((resolve) => setTimeout(resolve, 800));

    const annNotif = received.find((n) => n.type === 'ANNOUNCEMENT');
    checks.push(['Live: employee receives ANNOUNCEMENT socket', Boolean(annNotif)]);

    const empPost = await employee.request('POST', `/api/channels/${annChannelId}/messages`, {
      content: 'Should be blocked',
    });
    checks.push(['Live: FR-COMM-10 employee REST blocked', empPost.status === 403]);

    const empSocket = connectSocketClient(employee.cookie);
    await waitForSocketConnect(empSocket, 'employee poster');
    let socketBlocked = false;
    await new Promise((resolve) => {
      empSocket.on('session_error', (err) => {
        if (err?.error?.includes('admins and managers')) socketBlocked = true;
      });
      empSocket.emit('message_send', {
        channelId: annChannelId,
        content: 'Socket blocked test',
      });
      setTimeout(resolve, 1000);
    });
    checks.push(['Live: FR-COMM-10 employee socket blocked', socketBlocked]);
    empSocket.disconnect();
    employeeSocket.disconnect();
  }

  let groupId = await getGroupChannelWithMembers(admin, employee.user.id);
  if (!groupId) {
    const createRes = await admin.request('POST', '/api/channels', {
      name: `S17 Group ${Date.now()}`,
      memberIds: [employee.user.id],
    });
    groupId = createRes.data?.data?.id ?? createRes.data?.data?.channel?.id;
  }

  if (groupId) {
    const employeeUser = await prisma.user.findFirst({
      where: { email: USERS.employee },
      select: { name: true },
    });

    const empSocket = connectSocketClient(employee.cookie);
    await waitForSocketConnect(empSocket, 'mention listener');
    const mentions = [];
    empSocket.on('notification_receive', (payload) => {
      if (payload.type === 'CHAT_MENTION') mentions.push(payload);
    });
    await new Promise((resolve) => setTimeout(resolve, 300));

    await admin.request('POST', `/api/channels/${groupId}/messages`, {
      content: `Ping @${employeeUser.name} from session 17`,
    });

    await new Promise((resolve) => setTimeout(resolve, 800));
    checks.push(['Live: CHAT_MENTION received', mentions.length >= 1]);

    const selfMentions = [];
    await new Promise((resolve) => {
      empSocket.off('notification_receive');
      empSocket.on('notification_receive', (payload) => {
        if (payload.type === 'CHAT_MENTION') selfMentions.push(payload);
      });
      setTimeout(resolve, 300);
    });
    await employee.request('POST', `/api/channels/${groupId}/messages`, {
      content: `@${employeeUser.name} self`,
    });
    await new Promise((resolve) => setTimeout(resolve, 800));
    checks.push(['Live: self-mention skipped', selfMentions.length === 0]);
    empSocket.disconnect();
  }

  clearAllBatchesForTest();
  queueBatchedEmail({
    userId: 999,
    eventType: 'ANNOUNCEMENT',
    to: 'test@example.com',
    name: 'Test',
    eventPayload: { title: 'One', actorName: 'Admin' },
  });
  queueBatchedEmail({
    userId: 999,
    eventType: 'ANNOUNCEMENT',
    to: 'test@example.com',
    name: 'Test',
    eventPayload: { title: 'Two', actorName: 'Admin' },
  });
  const batched = getBatchEventsForTest(999, 'ANNOUNCEMENT');
  checks.push(['Live: FR-NOTIF-01 queues multiple events', batched.length === 2]);
  await flushBatchedEmailForTest(999, 'ANNOUNCEMENT');
  checks.push([
    'Live: FR-NOTIF-01 flush clears batch',
    getBatchEventsForTest(999, 'ANNOUNCEMENT').length === 0,
  ]);
  clearAllBatchesForTest();

  return checks;
}

async function main() {
  console.log('\nSession 17 — Notifications verification\n');

  const staticChecks = await runStaticChecks();
  let failed = 0;

  console.log('Static checks:');
  for (const [name, pass] of staticChecks) {
    console.log(`${pass ? 'PASS' : 'FAIL'} — ${name}`);
    if (!pass) failed += 1;
  }

  console.log('\nLive checks:');
  const liveChecks = await runLiveChecks();
  for (const [name, pass] of liveChecks) {
    console.log(`${pass ? 'PASS' : 'FAIL'} — ${name}`);
    if (!pass) failed += 1;
  }

  await prisma.$disconnect();

  if (failed > 0) {
    console.log(`\n${failed} check(s) failed.\n`);
    process.exit(1);
  }

  console.log('\n✅ Session 17 notifications verification passed.\n');
}

main().catch(async (err) => {
  console.error('Session 17 verify error:', err.message);
  await prisma.$disconnect();
  process.exit(1);
});
