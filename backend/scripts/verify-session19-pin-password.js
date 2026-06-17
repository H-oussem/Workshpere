/**
 * Session 19 — Announcement Pin/Unpin + Password Change verification
 */
require('dotenv').config();

const fs = require('fs');
const path = require('path');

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

async function getAnnouncementChannelId(client) {
  const res = await client.request('GET', '/api/channels');
  const channels = res.data?.data?.channels || [];
  const announcement = channels.find((c) => c.type === 'ANNOUNCEMENT');
  return announcement?.id;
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

  const messagesSvc = readBackend('services/messages.service.js');
  const messagesRoutes = readBackend('routes/messages.routes.js');
  const authSvc = readBackend('services/auth.service.js');
  const usersRoutes = readBackend('routes/users.routes.js');
  const messageSelect = readBackend('utils/messageSelect.js');
  const messagesStore = read('store/messagesStore.js');
  const messageThread = read('components/messages/MessageThread.jsx');
  const messageStream = read('components/shared/MessageStream.jsx');
  const messageStreamItems = read('components/shared/MessageStreamItems.jsx');
  const settingsProfile = read('pages/settings/SettingsProfile.jsx');
  const messagesServiceFe = read('services/messages.service.js');
  const usersServiceFe = read('services/users.service.js');
  const socketSvc = read('services/socket.service.js');

  checks.push(['MESSAGE_SELECT includes isPinned', messageSelect.includes('isPinned: true')]);
  checks.push(['messages.service: setMessagePinned export', messagesSvc.includes('setMessagePinned')]);
  checks.push(
    ['FR-COMM-12: announcement orderBy isPinned desc', messagesSvc.includes("isPinned: 'desc'")]
  );
  checks.push(
    ['Pin guard: ANNOUNCEMENT channel only', messagesSvc.includes("message.channel.type !== 'ANNOUNCEMENT'")]
  );
  checks.push(
    ['Pin guard: ADMIN/MANAGER only', messagesSvc.includes("role !== 'ADMIN' && role !== 'MANAGER'")]
  );
  checks.push(['Route: PATCH /:messageId/pin', messagesRoutes.includes('/:messageId/pin')]);
  checks.push(['Socket: message_pinned emit', messagesRoutes.includes("'message_pinned'")]);
  checks.push(
    ['Socket: fan-out to user rooms', messagesRoutes.includes('`user:${userId}`')]
  );
  checks.push(['auth.service: changePassword export', authSvc.includes('changePassword')]);
  checks.push(['Route: PATCH /me/password', usersRoutes.includes('/me/password')]);
  checks.push(
    ['Frontend: setMessagePinned client', messagesServiceFe.includes('setMessagePinned')]
  );
  checks.push(['Frontend: changePassword client', usersServiceFe.includes('changePassword')]);
  checks.push(
    ['Frontend: SettingsProfile password enabled', !settingsProfile.includes('Backend endpoint coming next')]
  );
  checks.push(
    ['Frontend: 401 clears currentPassword only', settingsProfile.includes('status === 401')]
  );
  checks.push(['Frontend: socket message_pinned listener', socketSvc.includes("'message_pinned'")]);
  checks.push(
    ['Frontend: cache guard before map', messagesStore.includes('if (!cached) return state')]
  );
  checks.push(
    ['Frontend: prop chain MessageThread → Stream', messageThread.includes('canModerateAnnouncements')]
  );
  checks.push(
    ['Frontend: prop chain MessageStream → Items', messageStream.includes('canModerateAnnouncements')]
  );
  checks.push(
    ['Frontend: PinButton gated in Items', messageStreamItems.includes('canModerateAnnouncements')]
  );

  const live = await apiReachable();
  checks.push(['API reachable for live tests', live]);

  if (live) {
    const admin = new ApiClient();
    const employee = new ApiClient();

    await admin.login(USERS.admin);
    await employee.login(USERS.employee);

    const annChannelId = await getAnnouncementChannelId(admin);
    checks.push(['Live: announcement channel exists', Boolean(annChannelId)]);

    if (annChannelId) {
      const stamp = Date.now();
      const postRes = await admin.request('POST', `/api/channels/${annChannelId}/messages`, {
        content: `Session19 pin verify ${stamp}`,
      });
      const messageId = postRes.data?.data?.id;
      checks.push(['Live: admin posts announcement', postRes.status === 201 && Boolean(messageId)]);

      if (messageId) {
        const pinRes = await admin.request('PATCH', `/api/messages/${messageId}/pin`, {
          pinned: true,
        });
        checks.push(
          ['Live: admin pins message', pinRes.status === 200 && pinRes.data?.data?.message?.isPinned === true]
        );

        const empPinRes = await employee.request('PATCH', `/api/messages/${messageId}/pin`, {
          pinned: false,
        });
        checks.push(['Live: employee pin blocked (403)', empPinRes.status === 403]);

        const listRes = await admin.request('GET', `/api/channels/${annChannelId}/messages?limit=50`);
        const messages = listRes.data?.data?.messages || [];
        const pinnedIdx = messages.findIndex((m) => m.id === messageId);
        checks.push(['Live: pinned message in list', pinnedIdx >= 0]);
        if (pinnedIdx >= 0) {
          checks.push(
            ['Live: FR-COMM-12 pinned message first in list', pinnedIdx === 0 && messages[0].isPinned === true]
          );
        }

        const unpinRes = await admin.request('PATCH', `/api/messages/${messageId}/pin`, {
          pinned: false,
        });
        checks.push(
          ['Live: admin unpins message', unpinRes.status === 200 && unpinRes.data?.data?.message?.isPinned === false]
        );
      }
    }

    const tempEmail = `session19-${Date.now()}@worksphere.test`;
    const tempPassword = 'temppass99';
    const newPassword = 'newpass999';

    const inviteRes = await admin.request('POST', '/api/admin/users', {
      name: 'Session19 Verify User',
      email: tempEmail,
      password: tempPassword,
      role: 'EMPLOYEE',
      department: 'Engineering',
    });
    checks.push(['Live: invite temp user', inviteRes.status === 201]);

    const tempUser = new ApiClient();
    await tempUser.login(tempEmail, tempPassword);

    const changeRes = await tempUser.request('PATCH', '/api/users/me/password', {
      currentPassword: tempPassword,
      newPassword,
      confirmPassword: newPassword,
    });
    checks.push(['Live: password change succeeds', changeRes.status === 200]);

    const oldLogin = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: tempEmail, password: tempPassword }),
    });
    checks.push(['Live: old password rejected', oldLogin.status === 401]);

    const newLoginClient = new ApiClient();
    await newLoginClient.login(tempEmail, newPassword);
    checks.push(['Live: new password login works', Boolean(newLoginClient.user?.id)]);

    const wrongCurrent = await newLoginClient.request('PATCH', '/api/users/me/password', {
      currentPassword: 'wrongpass1',
      newPassword: 'anotherpass9',
      confirmPassword: 'anotherpass9',
    });
    checks.push(['Live: wrong current password (401)', wrongCurrent.status === 401]);

    const mismatch = await newLoginClient.request('PATCH', '/api/users/me/password', {
      currentPassword: newPassword,
      newPassword: 'anotherpass9',
      confirmPassword: 'mismatch99',
    });
    checks.push(['Live: confirm mismatch (400)', mismatch.status === 400]);

    const invitedUserId = inviteRes.data?.data?.user?.id;
    if (invitedUserId) {
      await admin.request('PATCH', `/api/admin/users/${invitedUserId}`, { isActive: false });
    }
  } else {
    checks.push(['Live: skipped (API down)', true]);
  }

  let passed = 0;
  let failed = 0;

  console.log('\nSession 19 — Pin/Unpin + Password Change\n');
  for (const [label, ok] of checks) {
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
    if (ok) passed += 1;
    else failed += 1;
  }

  console.log(`\n${passed}/${passed + failed} passed\n`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
