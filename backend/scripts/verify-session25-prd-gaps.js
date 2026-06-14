/**
 * Session 25 — Group members (FR-COMM-08) + Group pin (FR-COMM-09) + Today's meetings (FR-DASH-03)
 */
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const prisma = require('../src/utils/prisma');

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

function grepFrontend(pattern) {
  const root = path.join(__dirname, '../../frontend/src');
  const hits = [];

  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (/\.(jsx?|tsx?)$/.test(entry.name)) {
        const content = fs.readFileSync(full, 'utf8');
        if (content.includes(pattern)) {
          hits.push(path.relative(root, full));
        }
      }
    }
  }

  walk(root);
  return hits;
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

async function apiReachable() {
  try {
    const res = await fetch(`${BASE}/health`);
    return res.ok;
  } catch {
    return false;
  }
}

async function findThirdActiveUser(excludeIds) {
  return prisma.user.findFirst({
    where: {
      isActive: true,
      deletedAt: null,
      id: { notIn: excludeIds.map(Number) },
    },
    orderBy: { id: 'asc' },
    select: { id: true, email: true },
  });
}

async function main() {
  const checks = [];

  const channelsRoutes = readBackend('routes/channels.routes.js');
  const channelsService = readBackend('services/channels.service.js');
  const channelSelect = readBackend('utils/channelSelect.js');
  const messagesService = readBackend('services/messages.service.js');
  const presenceService = readBackend('services/presence.service.js');
  const messagesStore = read('store/messagesStore.js');
  const socketService = read('services/socket.service.js');
  const channelDisplay = read('utils/channelDisplay.js');
  const eventDisplay = read('utils/eventDisplay.js');
  const dashboardStore = read('store/dashboardStore.js');
  const upcomingWidget = read('components/dashboard/UpcomingEventsWidget.jsx');
  const packageJson = JSON.parse(
    fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8')
  );

  checks.push([
    'Routes: POST /:channelId/members',
    channelsRoutes.includes('/:channelId/members') && channelsRoutes.includes('addGroupMember'),
  ]);

  checks.push([
    'Routes: DELETE /:channelId/members/:userId',
    channelsRoutes.includes('/:channelId/members/:userId') &&
      channelsRoutes.includes('removeGroupMember'),
  ]);

  checks.push([
    'Service: addGroupMember + removeGroupMember exports',
    channelsService.includes('async function addGroupMember') &&
      channelsService.includes('async function removeGroupMember'),
  ]);

  checks.push([
    'Select: createdBy in CHANNEL_LIST_SELECT',
    channelSelect.includes('createdBy: true'),
  ]);

  checks.push([
    'Socket ejection: getSocketIdsForUser in presence service',
    presenceService.includes('function getSocketIdsForUser'),
  ]);

  checks.push([
    'Socket ejection: route force-leaves channel room',
    channelsRoutes.includes('getSocketIdsForUser') && channelsRoutes.includes('sock.leave'),
  ]);

  checks.push([
    'Backend: setMessagePinned allows GROUP',
    messagesService.includes("channelType === 'GROUP'"),
  ]);

  checks.push([
    'Frontend: GroupMembersModal exists',
    fs.existsSync(path.join(__dirname, '../../frontend/src/components/messages/GroupMembersModal.jsx')),
  ]);

  checks.push([
    'Frontend: canManageGroupMembers + canLeaveGroup',
    channelDisplay.includes('function canManageGroupMembers') &&
      channelDisplay.includes('function canLeaveGroup'),
  ]);

  checks.push([
    'Frontend: filterTodayEvents + getTodayEventsRange',
    eventDisplay.includes('function filterTodayEvents') &&
      eventDisplay.includes('function getTodayEventsRange'),
  ]);

  checks.push([
    'Frontend: dashboard uses today filter + toISOString',
    dashboardStore.includes('getTodayEventsRange') &&
      dashboardStore.includes('filterTodayEvents') &&
      dashboardStore.includes('toISOString()'),
  ]);

  checks.push([
    'Frontend: widget title Today\'s Meetings',
    upcomingWidget.includes("Today's Meetings"),
  ]);

  checks.push([
    'Frontend: sortPinnedFirstMessages for GROUP',
    messagesStore.includes('sortPinnedFirstMessages') &&
      messagesStore.includes("channel?.type === 'GROUP'"),
  ]);

  checks.push([
    'Frontend: no sortAnnouncementMessages remnants',
    grepFrontend('sortAnnouncementMessages').length === 0,
  ]);

  checks.push([
    'Frontend: no canModerateAnnouncements remnants',
    grepFrontend('canModerateAnnouncements').length === 0,
  ]);

  checks.push([
    'Frontend: channel member socket handlers wired',
    socketService.includes('channel_member_added') &&
      socketService.includes('channel_member_removed') &&
      messagesStore.includes('onChannelMemberRemoved') &&
      messagesStore.includes('emitChannelLeave'),
  ]);

  checks.push([
    'npm script: verify:session25',
    Boolean(packageJson.scripts['verify:session25']),
  ]);

  console.log('\n=== Session 25 — Static checks ===\n');
  let staticFailed = 0;
  for (const [label, ok] of checks) {
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
    if (!ok) staticFailed += 1;
  }

  if (!await apiReachable()) {
    console.log('\nSKIP  Live API checks — backend not reachable at', BASE);
    console.log('\nManual QA: two-browser socket removal test required.');
    process.exit(staticFailed > 0 ? 1 : 0);
  }

  console.log('\n=== Session 25 — Live API checks ===\n');
  let liveFailed = 0;

  const admin = new ApiClient();
  const employee = new ApiClient();
  await admin.login(USERS.admin);
  await employee.login(USERS.employee);

  const thirdUser = await findThirdActiveUser([admin.user.id, employee.user.id]);

  const groupRes = await admin.request('POST', '/api/channels', {
    name: `Session25 Verify ${Date.now()}`,
    memberIds: [employee.user.id],
  });

  if (groupRes.status !== 201) {
    console.log('FAIL  Create test group channel');
    liveFailed += 1;
    process.exit(staticFailed + liveFailed > 0 ? 1 : 0);
  }

  const groupId = groupRes.data.data.id;
  console.log('PASS  Create test group channel');

  const employeeAdd = await employee.request('POST', `/api/channels/${groupId}/members`, {
    userId: admin.user.id,
  });
  if (employeeAdd.status === 403) {
    console.log('PASS  Employee forbidden from adding members');
  } else {
    console.log('FAIL  Employee should get 403 on add member, got', employeeAdd.status);
    liveFailed += 1;
  }

  if (thirdUser) {
    const addMember = await admin.request('POST', `/api/channels/${groupId}/members`, {
      userId: thirdUser.id,
    });
    if (addMember.status === 201 || addMember.status === 200) {
      console.log('PASS  Creator adds third member');
    } else {
      console.log('FAIL  Creator add member', addMember.status, addMember.data?.error);
      liveFailed += 1;
    }

    const removeMember = await admin.request(
      'DELETE',
      `/api/channels/${groupId}/members/${thirdUser.id}`
    );
    if (removeMember.status === 200) {
      console.log('PASS  Creator removes third member');
    } else {
      console.log('FAIL  Creator remove member', removeMember.status);
      liveFailed += 1;
    }
  } else {
    console.log('SKIP  Third user not available for add/remove live test');
  }

  const msgRes = await admin.request('POST', `/api/channels/${groupId}/messages`, {
    content: 'Session 25 pin test message',
  });
  const messageId = msgRes.data?.data?.id;

  if (messageId) {
    const pinRes = await admin.request('PATCH', `/api/messages/${messageId}/pin`, {
      pinned: true,
    });
    if (pinRes.status === 200 && pinRes.data?.data?.message?.isPinned === true) {
      console.log('PASS  Pin message in group');
    } else {
      console.log('FAIL  Pin message in group', pinRes.status);
      liveFailed += 1;
    }

    const employeePin = await employee.request('PATCH', `/api/messages/${messageId}/pin`, {
      pinned: false,
    });
    if (employeePin.status === 403) {
      console.log('PASS  Employee forbidden from pinning in group');
    } else {
      console.log('FAIL  Employee pin should be 403, got', employeePin.status);
      liveFailed += 1;
    }
  } else {
    console.log('FAIL  Could not post test message to group');
    liveFailed += 1;
  }

  const selfRemoveBlocked = await employee.request(
    'DELETE',
    `/api/channels/${groupId}/members/${employee.user.id}`
  );
  if (selfRemoveBlocked.status === 400) {
    console.log('PASS  Self-remove blocked when only 2 members remain');
  } else {
    console.log(
      'FAIL  Self-remove with 2 members should be 400, got',
      selfRemoveBlocked.status
    );
    liveFailed += 1;
  }

  const removeCreator = await admin.request(
    'DELETE',
    `/api/channels/${groupId}/members/${admin.user.id}`
  );
  if (removeCreator.status === 400) {
    console.log('PASS  Cannot remove group creator via third-party DELETE');
  } else {
    console.log('FAIL  Remove creator should be 400, got', removeCreator.status);
    liveFailed += 1;
  }

  console.log('\nManual QA reminders:');
  console.log('- Two browsers: removed user sidebar updates without refresh');
  console.log('- Two browsers: removed user does not receive message_new');
  console.log('- Dashboard widget shows only today\'s MEETING events');

  const totalFailed = staticFailed + liveFailed;
  console.log(`\n${totalFailed === 0 ? 'All automated checks passed.' : `${totalFailed} check(s) failed.`}\n`);
  process.exit(totalFailed > 0 ? 1 : 0);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
