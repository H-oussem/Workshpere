/**
 * Session 18 — Persistent Notification Inbox verification
 */
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const { io } = require('../../frontend/node_modules/socket.io-client');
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

async function getAnnouncementChannelId(admin) {
  const res = await admin.request('GET', '/api/channels');
  const channels = res.data?.data?.channels || [];
  const announcement = channels.find((c) => c.type === 'ANNOUNCEMENT');
  return announcement?.id;
}

async function getFirstProjectId(admin) {
  const res = await admin.request('GET', '/api/projects');
  const projects = res.data?.data?.projects || [];
  return projects[0]?.id;
}

async function assignTaskToEmployee(admin, projectId, employeeId) {
  const createRes = await admin.request('POST', `/api/projects/${projectId}/tasks`, {
    title: `Session18 verify ${Date.now()}`,
    status: 'TODO',
    priority: 'MEDIUM',
    assigneeId: employeeId,
  });
  return createRes.data?.data?.task;
}

async function ensureProjectMember(admin, projectId, userId) {
  await admin.request('POST', `/api/projects/${projectId}/members`, { userId });
}

async function main() {
  const checks = [];

  // ── Static checks ──
  const schema = fs.readFileSync(
    path.join(__dirname, '../prisma/schema.prisma'),
    'utf8'
  );
  checks.push(['Schema: Notification model', schema.includes('model Notification')]);
  checks.push(['Schema: NotificationType enum', schema.includes('enum NotificationType')]);

  const inboxSrc = readBackend('services/notificationsInbox.service.js');
  checks.push(['Inbox: deliverNotification export', inboxSrc.includes('deliverNotification')]);
  checks.push(
    ['Inbox: no GET-side cleanup', !inboxSrc.includes('deleteMany') && !inboxSrc.includes('delete(')]
  );
  checks.push(['Inbox: V2 retention TODO', inboxSrc.includes('TODO: V2 cron for retention')]);

  const notifSrc = readBackend('services/notification.service.js');
  checks.push(['Notifiers: use deliverNotification', notifSrc.includes('deliverNotification')]);
  checks.push(
    ['Notifiers: no direct notification_receive emit',
      !notifSrc.includes("emit('notification_receive'")]
  );

  const routesSrc = readBackend('routes/notifications.routes.js');
  checks.push(['Routes: GET /', routesSrc.includes("router.get(") && routesSrc.includes("'/'")]);
  checks.push(['Routes: PATCH read-all', routesSrc.includes("'/read-all'")]);
  checks.push(['Routes: ownership findFirst userId', inboxSrc.includes('userId: Number(userId)')]);

  const indexSrc = fs.readFileSync(path.join(__dirname, '../src/index.js'), 'utf8');
  checks.push(['Index: mount /api/notifications', indexSrc.includes('/api/notifications')]);

  const socketSrc = readBackend('socket/index.js');
  checks.push(['Socket: user room join', socketSrc.includes('socket.join(`user:${socket.user.userId}`)')]);

  const storeSrc = read('store/notificationsStore.js');
  checks.push(['Store: hydrate replaces', storeSrc.includes('hydrate: (notifications, unreadCount) => set({ notifications, unreadCount })')]);
  checks.push(['Store: pushNotification dedupe by id', storeSrc.includes('item.id === notification.id')]);
  checks.push(['Store: markAllRead rollback', storeSrc.includes('catch') && storeSrc.includes('prev.unreadCount')]);

  const appSrc = fs.readFileSync(
    path.join(__dirname, '../../frontend/src/App.jsx'),
    'utf8'
  );
  checks.push(['App: fetchNotifications on login', appSrc.includes('fetchNotifications()')]);
  checks.push(['App: no bare clearNotifications on login', !appSrc.match(/fetchChannels\(\);\s*\n\s*useNotificationsStore\.getState\(\)\.clearNotifications\(\)/)]);

  const panelSrc = read('components/notifications/NotificationPanel.jsx');
  checks.push(['Panel: stable key notification.id', panelSrc.includes('key={notification.id}')]);

  // ── Live checks ──
  let admin;
  let employee;
  let apiAvailable = false;

  try {
    const health = await fetch(`${BASE}/health`);
    apiAvailable = health.ok;
  } catch {
    apiAvailable = false;
  }

  if (!apiAvailable) {
    console.log('\nSKIP: API not running — static checks only\n');
  } else {
    admin = new ApiClient();
    employee = new ApiClient();
    await admin.login(USERS.admin);
    await employee.login(USERS.employee);

    const projectId = await getFirstProjectId(admin);
    if (!projectId) {
      checks.push(['Live: project exists for task assign', false]);
    } else {
      await ensureProjectMember(admin, projectId, employee.user.id);

      let socketPayload = null;
      try {
        socketPayload = await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('socket timeout')), 12000);
          const socket = connectSocketClient(employee.cookie);

          socket.on('notification_receive', (payload) => {
            if (payload.type === 'TASK_ASSIGNED' && payload.id) {
              clearTimeout(timer);
              socket.disconnect();
              resolve(payload);
            }
          });

          socket.on('connect', async () => {
            try {
              const task = await assignTaskToEmployee(admin, projectId, employee.user.id);
              if (!task?.id) {
                clearTimeout(timer);
                socket.disconnect();
                reject(new Error('task create failed'));
              }
            } catch (err) {
              clearTimeout(timer);
              socket.disconnect();
              reject(err);
            }
          });

          socket.on('connect_error', (err) => {
            clearTimeout(timer);
            reject(err);
          });
        });
      } catch {
        socketPayload = null;
      }

      checks.push(['Live: socket notification has id', Boolean(socketPayload?.id)]);
      checks.push(['Live: socket payload has title', Boolean(socketPayload?.title)]);
      checks.push(['Live: socket payload has projectId', Boolean(socketPayload?.projectId)]);

      const listRes = await employee.request('GET', '/api/notifications');
      const notifications = listRes.data?.data?.notifications || [];
      const persisted = socketPayload
        ? notifications.find(
            (n) => n.type === 'TASK_ASSIGNED' && n.taskId === socketPayload.taskId
          )
        : null;
      checks.push(['Live: GET returns persisted notification', Boolean(persisted)]);
      checks.push([
        'Live: persisted id matches socket id',
        Boolean(persisted?.id && socketPayload?.id && persisted.id === socketPayload.id),
      ]);

      if (persisted?.id) {
        const crossUser = await admin.request('PATCH', `/api/notifications/${persisted.id}/read`);
        checks.push(['Live: cross-user PATCH read returns 404', crossUser.status === 404]);

        const beforeUnread = listRes.data?.data?.unreadCount ?? 0;
        const readRes = await employee.request('PATCH', `/api/notifications/${persisted.id}/read`);
        checks.push(['Live: PATCH read succeeds', readRes.status === 200]);
        checks.push(
          ['Live: PATCH read decrements unread',
            typeof readRes.data?.data?.unreadCount === 'number' &&
              readRes.data.data.unreadCount < beforeUnread]
        );

        const readAllRes = await employee.request('PATCH', '/api/notifications/read-all');
        checks.push(['Live: PATCH read-all succeeds', readAllRes.status === 200]);

        const afterAll = await employee.request('GET', '/api/notifications');
        checks.push(['Live: read-all zeroes unreadCount', afterAll.data?.data?.unreadCount === 0]);
      } else {
        checks.push(['Live: cross-user PATCH read returns 404', false]);
        checks.push(['Live: PATCH read succeeds', false]);
        checks.push(['Live: PATCH read decrements unread', false]);
        checks.push(['Live: PATCH read-all succeeds', false]);
        checks.push(['Live: read-all zeroes unreadCount', false]);
      }

      // Persistence across re-login
      await employee.login(USERS.employee);
      const reloginList = await employee.request('GET', '/api/notifications');
      checks.push(
        ['Live: notifications survive re-login',
          (reloginList.data?.data?.notifications || []).some((n) => n.type === 'TASK_ASSIGNED')]
      );
    }
  }

  console.log('\n=== Session 18 — Notification Inbox Verification ===\n');
  let passed = 0;
  let failed = 0;
  for (const [label, ok] of checks) {
    console.log(`${ok ? 'PASS' : 'FAIL'}: ${label}`);
    if (ok) passed += 1;
    else failed += 1;
  }
  console.log(`\n${passed}/${checks.length} passed${failed ? ` (${failed} failed)` : ''}\n`);

  await prisma.$disconnect();
  process.exit(failed ? 1 : 0);
}

main().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});
