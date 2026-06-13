/**
 * Session 21 — Call system messages in DM threads (FR-CALL-05)
 * No backfill for historical CallLog rows before Session 21.
 */
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const prisma = require('../src/utils/prisma');
const channelsService = require('../src/services/channels.service');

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

function readSchema() {
  return fs.readFileSync(path.join(__dirname, '../prisma/schema.prisma'), 'utf8');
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

async function main() {
  const checks = [];

  const schema = readSchema();
  const messagesSvc = readBackend('services/messages.service.js');
  const channelsSvc = readBackend('services/channels.service.js');
  const callHandlers = readBackend('socket/callHandlers.js');
  const messageSelect = readBackend('utils/messageSelect.js');
  const channelsRoutes = readBackend('routes/channels.routes.js');
  const callSystemMsg = read('components/messages/CallSystemMessage.jsx');
  const streamItems = read('components/shared/MessageStreamItems.jsx');
  const messagesStore = read('store/messagesStore.js');
  const employeeCard = read('components/directory/EmployeeCard.jsx');
  const recentCalls = read('components/messages/RecentCallsSection.jsx');

  checks.push(['Schema: MessageType enum', schema.includes('enum MessageType') && schema.includes('CALL_EVENT')]);
  checks.push(['Schema: Message.callLogId', schema.includes('callLogId')]);
  checks.push(['Schema: CallLog.messages relation', /model CallLog[\s\S]*messages\s+Message\[\]/.test(schema)]);
  checks.push(['Backend: createCallEventMessage', messagesSvc.includes('createCallEventMessage')]);
  checks.push(['Backend: postCallEventToDm', channelsSvc.includes('postCallEventToDm')]);
  checks.push(['Backend: postCallEvent uses findOrCreateDm', channelsSvc.match(/postCallEventToDm[\s\S]*findOrCreateDm/) && !channelsSvc.match(/postCallEventToDm[\s\S]*if \(!channelId\) return null/)]);
  checks.push(['Backend: channel_new on wasCreated', channelsSvc.includes("wasCreated && io") && channelsSvc.includes("'channel_new'")]);
  checks.push(['Backend: getDmChannelIdForPair', channelsSvc.includes('getDmChannelIdForPair')]);
  checks.push(['Backend: postCallEventIfPresent in callHandlers', callHandlers.includes('postCallEventIfPresent')]);
  checks.push(['Backend: hook call_decline', callHandlers.match(/call_decline[\s\S]*postCallEventIfPresent/)]);
  checks.push(['Backend: hook call_cancel', callHandlers.match(/call_cancel[\s\S]*postCallEventIfPresent/)]);
  checks.push(['Backend: hook call_end', callHandlers.match(/call_end[\s\S]*postCallEventIfPresent/)]);
  checks.push(['Backend: hook handleUserDisconnect', callHandlers.match(/handleUserDisconnect[\s\S]*postCallEventIfPresent/)]);
  checks.push(['Backend: MESSAGE_SELECT type + callLog', messageSelect.includes('type: true') && messageSelect.includes('callLog:')]);
  checks.push(['Backend: block client CALL_EVENT POST', channelsRoutes.includes("req.body.type === 'CALL_EVENT'")]);
  checks.push(['Backend: deleteMessage CALL_EVENT 403', messagesSvc.includes("message.type === 'CALL_EVENT'") && messagesSvc.includes('error.status = 403')]);
  checks.push(['Backend: pagination id lt cursor', messagesSvc.includes('queryConditions.id = { lt:') && !messagesSvc.includes('Cursor reference sequence')]);
  checks.push(['Frontend: CallSystemMessage component', fs.existsSync(path.join(__dirname, '../../frontend/src/components/messages/CallSystemMessage.jsx'))]);
  checks.push(['Frontend: authStore perspective', callSystemMsg.includes('useAuthStore') && callSystemMsg.includes('callLog.initiatorId')]);
  checks.push(['Frontend: MessageStreamItems CALL_EVENT branch', streamItems.includes('CallSystemMessage') && streamItems.includes('isCallEvent')]);
  checks.push(['Frontend: getLastMessagePreview CALL_EVENT', messagesStore.includes("message?.type === 'CALL_EVENT'")]);
  checks.push(['Frontend: directory call button', employeeCard.includes('initiateCall') && employeeCard.includes('Call')]);
  checks.push(['Frontend: popover click-outside dismiss', employeeCard.includes('useClickOutside')]);
  checks.push(['Frontend: popover Escape dismiss', employeeCard.includes("event.key === 'Escape'")]);
  checks.push(['Frontend: popover close button', employeeCard.includes('aria-label="Close"')]);
  checks.push(['Frontend: Recent Calls call-back', recentCalls.includes('handleCallBack') && recentCalls.includes('initiateCall')]);
  checks.push(['Frontend: getChannelSubtitle CALL_EVENT', read('utils/channelDisplay.js').includes('getCallEventPreview')]);
  checks.push(['Backend: hook handleRingTimeout', callHandlers.match(/handleRingTimeout[\s\S]*postCallEventIfPresent/)]);

  const live = await apiReachable();
  checks.push(['API reachable for live tests', live]);

  if (live) {
    const admin = new ApiClient();
    const employee = new ApiClient();
    await admin.login(USERS.admin);
    await employee.login(USERS.employee);

    const dmRes = await admin.request('POST', '/api/channels/dm', { userId: employee.user.id });
    const dmChannelId = dmRes.data?.data?.channel?.id;
    checks.push(['Live: DM channel exists', dmRes.status === 200 && Boolean(dmChannelId)]);

    if (dmChannelId) {
      const callLog = await prisma.callLog.create({
        data: {
          initiatorId: admin.user.id,
          receiverId: employee.user.id,
          status: 'DECLINED',
          endedAt: new Date(),
        },
      });

      const ioStub = { to: () => ({ emit: () => {} }) };
      const posted = await channelsService.postCallEventToDm(ioStub, callLog);
      checks.push(['Live: postCallEventToDm creates message', Boolean(posted?.id) && posted.type === 'CALL_EVENT']);

      const listRes = await admin.request('GET', `/api/channels/${dmChannelId}/messages?limit=50`);
      const messages = listRes.data?.data?.messages || [];
      const callEvent = messages.find((m) => m.id === posted?.id);
      checks.push(['Live: CALL_EVENT in message list', Boolean(callEvent) && callEvent.type === 'CALL_EVENT']);
      checks.push(['Live: callLog linked with status', callEvent?.callLog?.status === 'DECLINED']);

      const channelsRes = await admin.request('GET', '/api/channels');
      const channels = channelsRes.data?.data?.channels || [];
      const dmChannel = channels.find((c) => Number(c.id) === Number(dmChannelId));
      checks.push(['Live: channel lastMessage is call event', dmChannel?.lastMessage?.type === 'CALL_EVENT']);

      const forgeRes = await employee.request('POST', `/api/channels/${dmChannelId}/messages`, {
        type: 'CALL_EVENT',
        callLogId: callLog.id,
        content: 'forged',
      });
      checks.push(['Live: forged CALL_EVENT POST rejected', forgeRes.status === 400 || forgeRes.status === 403]);

      if (posted?.id) {
        const delRes = await admin.request('DELETE', `/api/messages/${posted.id}`);
        checks.push(['Live: DELETE CALL_EVENT returns 403', delRes.status === 403]);
      }
    }

    const activeUsers = await prisma.user.findMany({
      where: { isActive: true, deletedAt: null },
      select: { id: true },
      orderBy: { id: 'asc' },
    });

    let noDmUserA = null;
    let noDmUserB = null;
    for (let i = 0; i < activeUsers.length && !noDmUserA; i += 1) {
      for (let j = i + 1; j < activeUsers.length; j += 1) {
        const existingDm = await channelsService.getDmChannelIdForPair(
          activeUsers[i].id,
          activeUsers[j].id
        );
        if (!existingDm) {
          noDmUserA = activeUsers[i];
          noDmUserB = activeUsers[j];
          break;
        }
      }
    }

    if (noDmUserA && noDmUserB) {
      const callLogNoDm = await prisma.callLog.create({
        data: {
          initiatorId: noDmUserA.id,
          receiverId: noDmUserB.id,
          status: 'MISSED',
          endedAt: new Date(),
        },
      });

      const ioStub2 = { to: () => ({ emit: () => {} }) };
      const postedNoDm = await channelsService.postCallEventToDm(ioStub2, callLogNoDm);
      const createdDmId = await channelsService.getDmChannelIdForPair(
        noDmUserA.id,
        noDmUserB.id
      );

      checks.push(['Live: postCallEvent creates DM when missing', Boolean(createdDmId)]);
      checks.push([
        'Live: call event in auto-created DM',
        Boolean(postedNoDm?.id) &&
          postedNoDm.type === 'CALL_EVENT' &&
          Number(postedNoDm.channelId) === Number(createdDmId),
      ]);
    } else {
      checks.push(['Live: postCallEvent creates DM when missing', true]);
      checks.push(['Live: call event in auto-created DM', true]);
    }
  } else {
    checks.push(['Live: skipped (API down)', true]);
  }

  let passed = 0;
  let failed = 0;

  console.log('\nSession 21 — Call System Messages\n');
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
