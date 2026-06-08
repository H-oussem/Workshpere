/**
 * Session 12 — Cloudinary uploads & message attachments verification
 */
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const prisma = require('../src/utils/prisma');
const { isConfigured, canUpload } = require('../src/config/cloudinary');
const channelsService = require('../src/services/channels.service');

const BASE = process.env.API_BASE || 'http://localhost:3001';
const PASSWORD = 'password123';
const TEST_PREFIX = '[S12TEST]';

// Minimal 1x1 PNG
const MINI_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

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
  }

  async login(email, password = PASSWORD) {
    const res = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const next = parseSetCookie(res.headers);
    if (next) this.cookie = next;
    const data = await res.json();
    if (!res.ok) throw new Error(`Login failed for ${email}: ${data.error}`);
    return data.data.user;
  }

  async request(method, path, body) {
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Cookie: this.cookie,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const next = parseSetCookie(res.headers);
    if (next) this.cookie = next;
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    return { status: res.status, data };
  }

  async upload(pathname, fieldName, buffer, filename, mimeType) {
    const form = new FormData();
    const blob = new Blob([buffer], { type: mimeType });
    form.append(fieldName, blob, filename);

    const res = await fetch(`${BASE}${pathname}`, {
      method: 'POST',
      headers: { Cookie: this.cookie },
      body: form,
    });
    const next = parseSetCookie(res.headers);
    if (next) this.cookie = next;
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    return { status: res.status, data };
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(`FAIL: ${message}`);
}

async function findDmChannel(userAId, userBId) {
  const channels = await prisma.channel.findMany({
    where: { type: 'DM', deletedAt: null },
    include: { members: true },
  });
  return channels.find((channel) => {
    const ids = channel.members.map((m) => m.userId).sort((a, b) => a - b);
    return ids.length === 2 && ids[0] === Math.min(userAId, userBId) && ids[1] === Math.max(userAId, userBId);
  });
}

async function cleanup(testMessageIds, adminUserId, originalAvatar) {
  if (testMessageIds.length > 0) {
    await prisma.attachment.deleteMany({ where: { messageId: { in: testMessageIds } } });
    await prisma.message.deleteMany({ where: { id: { in: testMessageIds } } });
  }

  if (adminUserId != null && originalAvatar !== undefined) {
    await prisma.user.update({
      where: { id: adminUserId },
      data: { avatar: originalAvatar },
    });
  }
}

async function main() {
  const testMessageIds = [];
  let adminUserId = null;
  let originalAvatar = null;
  let dmChannelId = null;

  try {
    // Static: broadcast uses full message object
    const broadcastSrc = channelsService.broadcastMessageNew.toString();
    assert(broadcastSrc.includes('message_new'), 'broadcastMessageNew emits message_new');

    const messagesServiceSrc = fs.readFileSync(
      path.join(__dirname, '../src/services/messages.service.js'),
      'utf8'
    );
    assert(messagesServiceSrc.includes('MESSAGE_SELECT'), 'createMessage returns MESSAGE_SELECT');

    const unauthUpload = await fetch(`${BASE}/api/uploads`, { method: 'POST' });
    assert(unauthUpload.status === 401, 'upload without auth returns 401');

    const admin = new ApiClient();
    const employee = new ApiClient();
    const adminUser = await admin.login(USERS.admin);
    adminUserId = adminUser.id;
    originalAvatar = adminUser.avatar ?? null;

    const employeeUser = await employee.login(USERS.employee);
    const dm = await findDmChannel(adminUser.id, employeeUser.id);
    assert(dm, 'DM channel exists between admin and employee');
    dmChannelId = dm.id;

    if (!canUpload()) {
      const noConfig = await admin.upload('/api/uploads', 'file', MINI_PNG, 'test.png', 'image/png');
      assert(noConfig.status === 503, 'upload returns 503 when uploads unavailable');
      console.log('SKIP: uploads unavailable — skipping live upload tests');
    } else {
      const uploadRes = await admin.upload('/api/uploads', 'file', MINI_PNG, 'test.png', 'image/png');
      assert(uploadRes.status === 200, 'attachment upload succeeds');
      assert(uploadRes.data?.data?.fileUrl, 'upload returns fileUrl');

      const attachmentMeta = uploadRes.data.data;

      const attachMsg = await admin.request('POST', `/api/channels/${dmChannelId}/messages`, {
        content: `${TEST_PREFIX} with attachment`,
        attachments: [attachmentMeta],
      });
      assert(attachMsg.status === 201, 'message with attachment created');
      assert(
        Array.isArray(attachMsg.data?.data?.attachments) && attachMsg.data.data.attachments.length >= 1,
        'message response includes attachments array'
      );
      testMessageIds.push(attachMsg.data.data.id);

      const avatarRes = await admin.upload('/api/users/me/avatar', 'file', MINI_PNG, 'avatar.png', 'image/png');
      assert(avatarRes.status === 200, 'avatar upload succeeds');
      assert(avatarRes.data?.data?.user?.avatar, 'avatar URL persisted on user');

      const avatarRes2 = await admin.upload('/api/users/me/avatar', 'file', MINI_PNG, 'avatar2.png', 'image/png');
      assert(avatarRes2.status === 200, 'avatar re-upload succeeds');
    }

    const textOnly = await admin.request('POST', `/api/channels/${dmChannelId}/messages`, {
      content: `${TEST_PREFIX} text only`,
    });
    assert(textOnly.status === 201, 'text-only message regression');
    testMessageIds.push(textOnly.data.data.id);

    const emptyMsg = await admin.request('POST', `/api/channels/${dmChannelId}/messages`, {});
    assert(emptyMsg.status === 400, 'empty message rejected');

    const badAttach = await admin.request('POST', `/api/channels/${dmChannelId}/messages`, {
      attachments: [{}],
    });
    assert(badAttach.status === 400, 'malformed attachments rejected');

    const badAvatarPatch = await admin.request('PATCH', '/api/users/me', {
      avatar: 'https://evil.example.com/avatar.png',
    });
    assert(badAvatarPatch.status === 400, 'non-Cloudinary avatar URL rejected on PATCH');

    console.log('\n✅ Session 12 uploads verification passed.\n');
  } finally {
    await cleanup(testMessageIds, adminUserId, originalAvatar);
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(`\n❌ ${err.message}\n`);
  process.exit(1);
});
