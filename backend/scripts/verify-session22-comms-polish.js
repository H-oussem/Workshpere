/**
 * Session 22 — Comms polish (FR-COMM-04 upload 20MB, pinned overflow UI, lastMessage socket fix)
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

  const uploadMw = readBackend('middleware/upload.middleware.js');
  const attachVal = readBackend('utils/attachmentValidation.js');
  const channelSelect = readBackend('utils/channelSelect.js');
  const messagesStore = read('store/messagesStore.js');
  const messageStream = read('components/shared/MessageStream.jsx');
  const messageThread = read('components/messages/MessageThread.jsx');
  const announcementsWidget = read('components/dashboard/AnnouncementsWidget.jsx');
  const fileDisplay = read('utils/fileDisplay.js');

  checks.push([
    'Backend: ATTACHMENT_MAX_BYTES = 20MB exported',
    uploadMw.includes('ATTACHMENT_MAX_BYTES = 20 * 1024 * 1024') &&
      uploadMw.includes('ATTACHMENT_MAX_BYTES,'),
  ]);
  checks.push([
    'Backend: attachmentValidation imports ATTACHMENT_MAX_BYTES',
    attachVal.includes("require('../middleware/upload.middleware')") &&
      attachVal.includes('item.fileSize > ATTACHMENT_MAX_BYTES'),
  ]);
  checks.push([
    'Backend: channelSelect callLog initiatorId + receiverId',
    channelSelect.includes('initiatorId: true') &&
      channelSelect.includes('receiverId: true'),
  ]);
  checks.push([
    'Frontend: PinnedAnnouncementsPanel exists',
    fs.existsSync(path.join(__dirname, '../../frontend/src/components/messages/PinnedAnnouncementsPanel.jsx')),
  ]);
  checks.push([
    'Frontend: MessageStream useMemo pinned/unpinned split',
    messageStream.includes('useMemo') &&
      messageStream.includes("channelType !== 'ANNOUNCEMENT'") &&
      messageStream.includes('PinnedAnnouncementsPanel'),
  ]);
  checks.push([
    'Frontend: MessageThread passes channelType',
    messageThread.includes('channelType={channel?.type}'),
  ]);
  checks.push([
    'Frontend: messagesStore lastMessage has type + callLogId',
    messagesStore.includes('function buildLastMessage') &&
      messagesStore.includes('type: message.type') &&
      messagesStore.includes('callLogId: message.callLogId'),
  ]);
  checks.push([
    'Frontend: fileDisplay ATTACHMENT_MAX_BYTES + formatMaxAttachmentSize',
    fileDisplay.includes('ATTACHMENT_MAX_BYTES = 20 * 1024 * 1024') &&
      fileDisplay.includes('formatMaxAttachmentSize'),
  ]);
  checks.push([
    'Frontend: AnnouncementsWidget has no expand overflow (FR-DASH-05)',
    !announcementsWidget.includes('Show') || !announcementsWidget.match(/Show \d+ more/),
  ]);

  const live = await apiReachable();
  checks.push(['API reachable for live tests', live]);

  if (live) {
    const admin = new ApiClient();
    await admin.login(USERS.admin);

    const channelsRes = await admin.request('GET', '/api/channels');
    const channels = channelsRes.data?.data?.channels || [];
    const announcement = channels.find((c) => c.type === 'ANNOUNCEMENT');

    if (announcement) {
      const post1 = await admin.request('POST', `/api/channels/${announcement.id}/messages`, {
        content: `[S22] pin test 1 ${Date.now()}`,
      });
      const post2 = await admin.request('POST', `/api/channels/${announcement.id}/messages`, {
        content: `[S22] pin test 2 ${Date.now()}`,
      });
      const post3 = await admin.request('POST', `/api/channels/${announcement.id}/messages`, {
        content: `[S22] pin test 3 ${Date.now()}`,
      });

      const id1 = post1.data?.data?.message?.id;
      const id2 = post2.data?.data?.message?.id;
      const id3 = post3.data?.data?.message?.id;

      if (id1) await admin.request('PATCH', `/api/messages/${id1}/pin`, { pinned: true });
      if (id2) await admin.request('PATCH', `/api/messages/${id2}/pin`, { pinned: true });
      if (id3) await admin.request('PATCH', `/api/messages/${id3}/pin`, { pinned: true });

      const listRes = await admin.request('GET', `/api/channels/${announcement.id}/messages?limit=50`);
      const messages = listRes.data?.data?.messages || [];
      const pinnedCount = messages.filter((m) => m.isPinned).length;
      const firstThreePinned = messages.slice(0, 3).every((m) => m.isPinned);

      checks.push(['Live: 3+ pinned announcements in channel', pinnedCount >= 3]);
      checks.push(['Live: FR-COMM-12 pinned-first order', firstThreePinned]);
    } else {
      checks.push(['Live: 3+ pinned announcements in channel', false]);
      checks.push(['Live: FR-COMM-12 pinned-first order', false]);
    }

    const dmRes = await admin.request('POST', '/api/channels/dm', {
      userId: (await (async () => {
        const emp = new ApiClient();
        await emp.login(USERS.employee);
        return emp.user.id;
      })()),
    });
    const dmChannelId = dmRes.data?.data?.channel?.id;

    if (dmChannelId) {
      const oversizeRes = await admin.request('POST', `/api/channels/${dmChannelId}/messages`, {
        content: 'oversize test',
        attachments: [
          {
            fileUrl: 'https://res.cloudinary.com/demo/image/upload/sample.jpg',
            fileName: 'big.pdf',
            fileSize: 21 * 1024 * 1024,
            fileType: 'application/pdf',
          },
        ],
      });
      checks.push(['Live: >20MB attachment metadata rejected', oversizeRes.status === 400]);

      const employee = new ApiClient();
      await employee.login(USERS.employee);

      const callLog = await prisma.callLog.create({
        data: {
          initiatorId: admin.user.id,
          receiverId: employee.user.id,
          status: 'DECLINED',
          endedAt: new Date(),
        },
      });

      const ioStub = { to: () => ({ emit: () => {} }) };
      await channelsService.postCallEventToDm(ioStub, callLog);

      const channelsAfter = await employee.request('GET', '/api/channels');
      const dmAfter = (channelsAfter.data?.data?.channels || []).find(
        (c) => Number(c.id) === Number(dmChannelId)
      );
      checks.push([
        'Live: channel lastMessage.type is CALL_EVENT after postCallEventToDm',
        dmAfter?.lastMessage?.type === 'CALL_EVENT',
      ]);
    } else {
      checks.push(['Live: >20MB attachment metadata rejected', false]);
      checks.push(['Live: channel lastMessage.type is CALL_EVENT after postCallEventToDm', false]);
    }
  } else {
    checks.push(['Live: skipped (API down)', true]);
  }

  let passed = 0;
  let failed = 0;

  console.log('\nSession 22 — Comms Polish\n');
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
