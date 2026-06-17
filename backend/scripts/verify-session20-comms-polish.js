/**
 * Session 20 — Comms Polish verification
 * (message delete UI, notification pagination, call history UI)
 */
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const prisma = require('../src/utils/prisma');
const notificationsInboxService = require('../src/services/notificationsInbox.service');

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

  async login(email, password = PASSWORD) {
    const res = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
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

async function getGroupChannelId(client) {
  const res = await client.request('GET', '/api/channels');
  const channels = res.data?.data?.channels || [];
  const group = channels.find((c) => c.type === 'GROUP');
  return group?.id;
}

async function apiReachable() {
  try {
    const res = await fetch(`${BASE}/health`);
    return res.ok;
  } catch {
    return false;
  }
}

async function main() {
  const checks = [];

  const inboxSvc = readBackend('services/notificationsInbox.service.js');
  const notifRoutes = readBackend('routes/notifications.routes.js');
  const messagesStore = read('store/messagesStore.js');
  const messagesServiceFe = read('services/messages.service.js');
  const socketSvc = read('services/socket.service.js');
  const messageThread = read('components/messages/MessageThread.jsx');
  const messageStreamItems = read('components/shared/MessageStreamItems.jsx');
  const notifStore = read('store/notificationsStore.js');
  const notifServiceFe = read('services/notifications.service.js');
  const notifPanel = read('components/notifications/NotificationPanel.jsx');
  const callsServiceFe = read('services/calls.service.js');
  const callsHistoryStore = read('store/callsHistoryStore.js');
  const recentCallsSection = read('components/messages/RecentCallsSection.jsx');
  const messagesSubSidebar = read('components/messages/MessagesSubSidebar.jsx');
  const callsStore = read('store/callsStore.js');
  const channelsSvc = readBackend('services/channels.service.js');
  const messagesRoutes = readBackend('routes/messages.routes.js');

  checks.push(['Frontend: deleteMessage client', messagesServiceFe.includes('deleteMessage')]);
  checks.push(['Frontend: deleteMessage store action', messagesStore.includes('deleteMessage:')]);
  checks.push(['Frontend: applyMessageDeleted helper', messagesStore.includes('applyMessageDeleted')]);
  checks.push(['Frontend: local lastMessage derivation', messagesStore.includes('getLastMessagePreview(last)')]);
  checks.push(['Frontend: fetchChannels fallback only when cache empty', messagesStore.includes('fetchChannelsFallback')]);
  checks.push(['Frontend: message_deleted socket listener', socketSvc.includes("'message_deleted'")]);
  checks.push(['Frontend: onMessageDeleted handler', messagesStore.includes('onMessageDeleted')]);
  checks.push(['Frontend: delete gated in MessageThread', messageThread.includes("user?.role === 'ADMIN'")]);
  checks.push(['Frontend: ConfirmDialog for delete (no window.confirm)', messageThread.includes('ConfirmDialog') && !messageThread.includes('window.confirm')]);
  checks.push(['Frontend: MessageItemActions for pin+delete', messageStreamItems.includes('MessageItemActions')]);
  checks.push(['Frontend: DeleteButton in MessageStreamItems', messageStreamItems.includes('DeleteButton')]);
  checks.push(['Backend: broadcastMessageDeleted export', channelsSvc.includes('function broadcastMessageDeleted')]);
  checks.push(['Backend: delete fan-out to user rooms', channelsSvc.includes("io.to(`user:${userId}`).emit('message_deleted'")]);
  checks.push(['Backend: DELETE route uses broadcastMessageDeleted', messagesRoutes.includes('broadcastMessageDeleted')]);
  checks.push(['Backend: DELETE route uses getChannelMemberUserIds', messagesRoutes.includes('getChannelMemberUserIds')]);
  checks.push(['Backend: DELETE route no raw channel-only emit', !messagesRoutes.match(/router\.delete[\s\S]*io\.to\(`channel:\$\{result\.channelId\}`\)\.emit\('message_deleted'/)]);
  checks.push(['Backend: beforeId id lt cursor (no findFirst ref lookup)', inboxSvc.includes('where.id = { lt: Number(beforeId) }') && !inboxSvc.includes('findFirst({\n    where: { id: Number(beforeId)')]);
  checks.push(['Backend: beforeId route validator', notifRoutes.includes("'beforeId'")]);
  checks.push(['Frontend: beforeId in notifications service', notifServiceFe.includes('beforeId')]);
  checks.push(['Frontend: loadMoreNotifications', notifStore.includes('loadMoreNotifications')]);
  checks.push(['Frontend: hasMore after load-more', notifStore.includes('hasMore: older.length === NOTIFICATION_LIMIT')]);
  checks.push(['Frontend: Load older in NotificationPanel', notifPanel.includes('Load older')]);
  checks.push(['Frontend: getRecentCalls service', callsServiceFe.includes('getRecentCalls')]);
  checks.push(['Frontend: callsHistoryStore', callsHistoryStore.includes('refreshRecentCalls')]);
  checks.push(['Frontend: RecentCallsSection component', fs.existsSync(path.join(__dirname, '../../frontend/src/components/messages/RecentCallsSection.jsx'))]);
  checks.push(['Frontend: RecentCallsSection in sidebar', messagesSubSidebar.includes('RecentCallsSection')]);
  checks.push(['Frontend: call_end triggers refresh', callsStore.includes('refreshRecentCalls')]);
  checks.push(['Frontend: announcement loadMore re-sort', messagesStore.includes('sortAnnouncementMessages(merged)')]);

  const live = await apiReachable();
  checks.push(['API reachable for live tests', live]);

  if (live) {
    const admin = new ApiClient();
    const employee = new ApiClient();
    await admin.login(USERS.admin);
    await employee.login(USERS.employee);

    const groupChannelId = await getGroupChannelId(admin);
    checks.push(['Live: group channel exists', Boolean(groupChannelId)]);

    if (groupChannelId) {
      const stamp = Date.now();
      const postRes = await admin.request('POST', `/api/channels/${groupChannelId}/messages`, {
        content: `Session20 delete verify ${stamp}`,
      });
      const messageId = postRes.data?.data?.id;
      checks.push(['Live: admin posts group message', postRes.status === 201 && Boolean(messageId)]);

      if (messageId) {
        const delRes = await admin.request('DELETE', `/api/messages/${messageId}`);
        checks.push(['Live: admin deletes own message', delRes.status === 200]);

        const listRes = await admin.request('GET', `/api/channels/${groupChannelId}/messages?limit=50`);
        const messages = listRes.data?.data?.messages || [];
        checks.push(['Live: deleted message absent from list', !messages.some((m) => m.id === messageId)]);

        const post2 = await admin.request('POST', `/api/channels/${groupChannelId}/messages`, {
          content: `Session20 employee delete test ${stamp}`,
        });
        const adminMsgId = post2.data?.data?.id;

        if (adminMsgId) {
          const empDel = await employee.request('DELETE', `/api/messages/${adminMsgId}`);
          checks.push(['Live: employee cannot delete admin message (403)', empDel.status === 403]);

          const adminDel = await admin.request('DELETE', `/api/messages/${adminMsgId}`);
          checks.push(['Live: admin deletes employee-target message', adminDel.status === 200]);
        }
      }
    }

    const recentRes = await admin.request('GET', '/api/calls/recent?limit=5');
    const calls = recentRes.data?.data?.calls;
    checks.push([
      'Live: GET /api/calls/recent shape',
      recentRes.status === 200 &&
        Array.isArray(calls) &&
        (calls.length === 0 || (calls[0].peer?.id && calls[0].status)),
    ]);

    const userId = admin.user.id;
    const seedType = 'TASK_ASSIGNED';
    const existingCount = await prisma.notification.count({ where: { userId } });
    const toCreate = Math.max(0, 55 - existingCount);
    if (toCreate > 0) {
      const rows = Array.from({ length: toCreate }, (_, i) => ({
        userId,
        type: seedType,
        payload: { title: `Session20 pagination seed ${i}` },
      }));
      await prisma.notification.createMany({ data: rows });
    }

    const page1 = await notificationsInboxService.listNotifications(userId, { limit: 50 });
    checks.push(['Live: notifications page1 returns 50', page1.length === 50]);

    const oldestId = page1[page1.length - 1].id;
    const page2 = await notificationsInboxService.listNotifications(userId, {
      limit: 50,
      beforeId: oldestId,
    });
    checks.push(['Live: notifications page2 with beforeId', page2.length > 0]);
    checks.push([
      'Live: page2 ids all less than cursor',
      page2.every((n) => n.id < oldestId),
    ]);

    const apiPage2 = await admin.request('GET', `/api/notifications?limit=50&beforeId=${oldestId}`);
    checks.push([
      'Live: API beforeId pagination',
      apiPage2.status === 200 && Array.isArray(apiPage2.data?.data?.notifications),
    ]);
  } else {
    checks.push(['Live: skipped (API down)', true]);
  }

  let passed = 0;
  let failed = 0;

  console.log('\nSession 20 — Comms Polish\n');
  for (const [label, ok] of checks) {
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
    if (ok) passed += 1;
    else failed += 1;
  }

  console.log(`\n${passed}/${passed + failed} passed\n`);

  await prisma.$disconnect();
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
