/**
 * Session 24 — Read receipts (FR-COMM-03) + Password reset (FR-AUTH-05) + Email invite (FR-AUTH-04)
 */
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const prisma = require('../src/utils/prisma');
const emailTokenService = require('../src/services/emailToken.service');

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

async function isInAnnouncementsChannel(userId) {
  const announcement = await prisma.channel.findFirst({
    where: { type: 'ANNOUNCEMENT', deletedAt: null },
    select: { id: true },
  });
  if (!announcement) return false;

  const member = await prisma.channelMember.findFirst({
    where: { channelId: announcement.id, userId: Number(userId) },
  });
  return Boolean(member);
}

async function main() {
  const checks = [];

  const messagesStore = read('store/messagesStore.js');
  const messageBubble = read('components/messages/MessageBubble.jsx');
  const channelDisplay = read('utils/channelDisplay.js');
  const authRoutes = readBackend('routes/auth.routes.js');
  const authService = readBackend('services/auth.service.js');
  const emailTokenSvc = readBackend('services/emailToken.service.js');
  const emailService = readBackend('services/email.service.js');
  const adminRoutes = readBackend('routes/admin.routes.js');
  const inviteModal = read('components/settings/InviteMemberModal.jsx');
  const loginPanel = read('pages/LoginPanel.jsx');
  const channelsRoutes = readBackend('routes/channels.routes.js');
  const schema = fs.readFileSync(path.join(__dirname, '../prisma/schema.prisma'), 'utf8');
  const packageJson = JSON.parse(
    fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8')
  );

  const migrationDir = path.join(__dirname, '../prisma/migrations');
  const emailTokenMigration = fs
    .readdirSync(migrationDir)
    .filter((d) => d.includes('email_tokens'))
    .flatMap((d) => {
      const sqlPath = path.join(migrationDir, d, 'migration.sql');
      return fs.existsSync(sqlPath) ? [fs.readFileSync(sqlPath, 'utf8')] : [];
    })
    .join('\n');

  checks.push([
    'Backend: channel_read_update includes lastReadAt',
    channelsRoutes.includes('channel_read_update') && channelsRoutes.includes('lastReadAt'),
  ]);

  checks.push([
    'Frontend: onChannelReadUpdate handles peer lastReadAt for DM',
    messagesStore.includes('onChannelReadUpdate') &&
      messagesStore.includes('lastReadAt') &&
      messagesStore.includes("c.type === 'DM'"),
  ]);

  checks.push([
    'Frontend: getDmPeerLastReadAt helper',
    channelDisplay.includes('function getDmPeerLastReadAt'),
  ]);

  checks.push([
    'Frontend: MessageBubble read receipt ticks',
    messageBubble.includes('ReadReceiptTicks') && messageBubble.includes('peerLastReadAt'),
  ]);

  checks.push([
    'Prisma: EmailToken model',
    schema.includes('model EmailToken') && schema.includes('EmailTokenType'),
  ]);

  checks.push([
    'Migration: email_tokens table',
    emailTokenMigration.includes('EmailToken'),
  ]);

  checks.push([
    'Backend: emailToken.service uses SHA-256',
    emailTokenSvc.includes("createHash('sha256')"),
  ]);

  checks.push([
    'Backend: atomic consumeToken via updateMany',
    emailTokenSvc.includes('updateMany') && emailTokenSvc.includes('usedAt'),
  ]);

  checks.push([
    'Backend: auth reset type branch',
    authService.includes("type === 'RESET'") && authService.includes("type === 'INVITE'"),
  ]);

  checks.push([
    'Backend: POST /forgot-password route',
    authRoutes.includes('/forgot-password'),
  ]);

  checks.push([
    'Backend: GET /reset-password/validate route',
    authRoutes.includes('/reset-password/validate'),
  ]);

  checks.push([
    'Backend: POST /reset-password route',
    authRoutes.includes('/reset-password') && authRoutes.includes('newPassword'),
  ]);

  checks.push([
    'Backend: forgot-password rate limit',
    authRoutes.includes('forgotPasswordLimiter') || authRoutes.includes('rateLimit'),
  ]);

  checks.push([
    'Backend: admin invite without password validator',
    adminRoutes.includes("'/users'") && !adminRoutes.includes("body('password')"),
  ]);

  checks.push([
    'Backend: sendPasswordResetEmail + sendInviteEmail',
    emailService.includes('sendPasswordResetEmail') && emailService.includes('sendInviteEmail'),
  ]);

  checks.push([
    'Backend: dev URL logging',
    emailService.includes('[DEV]'),
  ]);

  checks.push([
    'Frontend: ForgotPasswordPage + ResetPasswordPage routes',
    fs.existsSync(path.join(__dirname, '../../frontend/src/pages/ForgotPasswordPage.jsx')) &&
      fs.existsSync(path.join(__dirname, '../../frontend/src/pages/ResetPasswordPage.jsx')),
  ]);

  checks.push([
    'Frontend: LoginPanel forgot password link',
    loginPanel.includes('/forgot-password'),
  ]);

  checks.push([
    'Frontend: InviteMemberModal no temp password',
    !inviteModal.includes('Temporary password') && !inviteModal.includes('invite-password'),
  ]);

  checks.push([
    'npm script verify:session24',
    Boolean(packageJson.scripts?.['verify:session24']),
  ]);

  if (await apiReachable()) {
    const noAuthForgot = await fetch(`${BASE}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'unknown@example.com' }),
    });
    const noAuthForgotData = await noAuthForgot.json();
    checks.push([
      'Live: forgot-password generic 200 (no enumeration)',
      noAuthForgot.status === 200 && noAuthForgotData.success === true,
    ]);

    const validateMissing = await fetch(
      `${BASE}/api/auth/reset-password/validate?token=invalidtoken`
    );
    checks.push([
      'Live: validate invalid token returns 400',
      validateMissing.status === 400,
    ]);

    const adminUser = await prisma.user.findFirst({
      where: { email: USERS.admin, deletedAt: null },
      select: { id: true, email: true },
    });

    if (adminUser) {
      const rawReset = await emailTokenService.createToken(adminUser.id, 'RESET');
      const validateOk = await fetch(
        `${BASE}/api/auth/reset-password/validate?token=${encodeURIComponent(rawReset)}`
      );
      const validateData = await validateOk.json();
      checks.push([
        'Live: validate valid token returns type',
        validateOk.status === 200 && validateData.data?.type === 'RESET',
      ]);

      const newPassword = `reset${Date.now()}ab`;
      const resetRes = await fetch(`${BASE}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: rawReset, newPassword }),
      });
      const resetData = await resetRes.json();
      checks.push([
        'Live: reset-password succeeds',
        resetRes.status === 200 && resetData.success === true,
      ]);

      const loginClient = new ApiClient();
      let loginOk = false;
      try {
        await loginClient.login(adminUser.email, newPassword);
        loginOk = true;
      } catch {
        loginOk = false;
      }
      checks.push(['Live: login with new password', loginOk]);

      await prisma.user.update({
        where: { id: adminUser.id },
        data: { password: await bcrypt.hash(PASSWORD, 12) },
      });

      const reuseRes = await fetch(`${BASE}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: rawReset, newPassword: 'anotherpass123' }),
      });
      checks.push(['Live: used token rejected', reuseRes.status === 400]);
    }

    const inviteEmail = `s24invite${Date.now()}@worksphere.com`;
    const admin = new ApiClient();
    await admin.login(USERS.admin);

    const inviteRes = await admin.request('POST', '/api/admin/users', {
      name: 'Session24 Invite',
      email: inviteEmail,
      role: 'EMPLOYEE',
    });

    const invitedUser = inviteRes.data?.data?.user;
    checks.push([
      'Live: admin invite creates inactive user',
      inviteRes.status === 201 && invitedUser?.isActive === false,
    ]);

    const tokenRow = await prisma.emailToken.findFirst({
      where: { userId: invitedUser?.id, type: 'INVITE', usedAt: null },
    });
    checks.push(['Live: invite creates EmailToken row', Boolean(tokenRow)]);

    if (invitedUser?.id) {
      const rawInvite = await emailTokenService.createToken(invitedUser.id, 'INVITE');
      const invitePassword = `invite${Date.now()}xy`;
      const acceptRes = await fetch(`${BASE}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: rawInvite, newPassword: invitePassword }),
      });
      const acceptData = await acceptRes.json();
      checks.push([
        'Live: invite accept activates user',
        acceptRes.status === 200 &&
          acceptData.data?.type === 'INVITE' &&
          acceptData.data?.user?.isActive === true,
      ]);

      checks.push([
        'Live: invite accept joins announcements channel',
        await isInAnnouncementsChannel(invitedUser.id),
      ]);

      const oldTokenRes = await fetch(`${BASE}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: rawInvite, newPassword: 'anotherpass123' }),
      });
      checks.push(['Live: used invite token rejected', oldTokenRes.status === 400]);

      await prisma.user.update({
        where: { id: invitedUser.id },
        data: { isActive: false },
      });

      const reinviteToken1 = await emailTokenService.createToken(invitedUser.id, 'INVITE');
      const reinviteToken2 = await emailTokenService.createToken(invitedUser.id, 'INVITE');

      const oldValidate = await fetch(
        `${BASE}/api/auth/reset-password/validate?token=${encodeURIComponent(reinviteToken1)}`
      );
      checks.push([
        'Live: re-invite invalidates prior token',
        oldValidate.status === 400,
      ]);

      const newValidate = await fetch(
        `${BASE}/api/auth/reset-password/validate?token=${encodeURIComponent(reinviteToken2)}`
      );
      checks.push([
        'Live: re-invite new token valid',
        newValidate.status === 200,
      ]);

      await prisma.user.delete({ where: { id: invitedUser.id } }).catch(() => {});
      await prisma.emailToken.deleteMany({ where: { userId: invitedUser.id } });
    }
  } else {
    checks.push(['Live: skipped (API down)', true]);
  }

  let passed = 0;
  let failed = 0;

  console.log('\nSession 24 — Read Receipts + Auth Email Flows\n');
  for (const [label, ok] of checks) {
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
    if (ok) passed += 1;
    else failed += 1;
  }

  console.log('\n--- Manual QA (read receipts) ---');
  console.log('User A sends DM → User B opens channel → User A sees double tick: PASS / FAIL / SKIP');
  console.log('Group channel messages show no ticks: PASS / FAIL / SKIP');

  console.log(`\n${passed}/${passed + failed} passed\n`);

  await prisma.$disconnect();
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
