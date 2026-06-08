/**
 * Session 11 — Admin Settings (Members + Workspace) verification
 */
require('dotenv').config();

const prisma = require('../src/utils/prisma');

const BASE = process.env.API_BASE || 'http://localhost:3001';
const PASSWORD = 'password123';
const TEST_EMAIL = `s11test-${Date.now()}@worksphere.com`;
const TEST_EMAIL_2 = `s11test-reactivate-${Date.now()}@worksphere.com`;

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
}

async function cleanupTestUsers(emails) {
  for (const email of emails) {
    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
    });
    if (user) {
      await prisma.user.update({
        where: { id: user.id },
        data: { isActive: false },
      });
    }
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(`FAIL: ${message}`);
}

async function main() {
  const createdEmails = [];
  let testUserId = null;
  let reactivateUserId = null;

  try {
    const admin = new ApiClient();
    const employee = new ApiClient();
    await admin.login(USERS.admin);
    await employee.login(USERS.employee);

    // Public register removed
    const registerRes = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Hacker',
        email: 'hack@worksphere.com',
        password: 'password123',
        role: 'ADMIN',
      }),
    });
    assert(registerRes.status === 404, 'POST /api/auth/register should be removed (404)');

    // Workspace GET
    const wsGet = await admin.request('GET', '/api/workspace');
    assert(wsGet.status === 200 && wsGet.data?.success, 'GET /api/workspace');
    assert(wsGet.data.data.workspace?.name, 'workspace has name');
    assert(Array.isArray(wsGet.data.data.workspace?.departments), 'workspace has departments');

    // Non-admin cannot PATCH workspace
    const wsPatchEmp = await employee.request('PATCH', '/api/workspace', {
      name: 'Hacked',
    });
    assert(wsPatchEmp.status === 403, 'employee PATCH /api/workspace forbidden');

    // Admin PATCH workspace
    const newDept = `QA-${Date.now()}`;
    const wsPatch = await admin.request('PATCH', '/api/workspace', {
      departments: [...wsGet.data.data.workspace.departments, newDept],
    });
    assert(wsPatch.status === 200, 'admin PATCH /api/workspace');

    // Invite user
    const inviteRes = await admin.request('POST', '/api/admin/users', {
      name: 'S11 Test User',
      email: TEST_EMAIL,
      password: 'temppass99',
      role: 'EMPLOYEE',
      department: 'Engineering',
    });
    assert(inviteRes.status === 201, 'POST /api/admin/users creates user');
    testUserId = inviteRes.data.data.user.id;
    createdEmails.push(TEST_EMAIL);

    // Duplicate active email
    const dupRes = await admin.request('POST', '/api/admin/users', {
      name: 'Dup',
      email: TEST_EMAIL,
      password: 'temppass99',
      role: 'EMPLOYEE',
    });
    assert(dupRes.status === 409, 'duplicate active email returns 409');

    // Public directory excludes until... user is active - they are active
    const dirRes = await employee.request('GET', '/api/users');
    const inDir = dirRes.data.data.users.some((u) => u.email === TEST_EMAIL);
    assert(inDir, 'invited user appears in public directory');

    // Deactivate
    const deactivateRes = await admin.request('PATCH', `/api/admin/users/${testUserId}`, {
      isActive: false,
    });
    assert(deactivateRes.status === 200, 'deactivate user');
    const dbUser = await prisma.user.findUnique({ where: { id: testUserId } });
    assert(dbUser.isActive === false, 'isActive false');
    assert(dbUser.deletedAt === null, 'deletedAt still null on deactivate');

    const dirAfter = await employee.request('GET', '/api/users');
    const stillInDir = dirAfter.data.data.users.some((u) => u.id === testUserId);
    assert(!stillInDir, 'deactivated user excluded from public directory');

    // Reactivate via re-invite same email
    const reinviteRes = await admin.request('POST', '/api/admin/users', {
      name: 'S11 Reactivated',
      email: TEST_EMAIL,
      password: 'newpass999',
      role: 'EMPLOYEE',
    });
    assert(reinviteRes.status === 201, 're-invite inactive email reactivates');
    assert(reinviteRes.data.data.user.isActive === true, 'reactivated user active');
    assert(reinviteRes.data.data.user.id === testUserId, 'same user id on reactivate');

    // Role change
    const roleRes = await admin.request('PATCH', `/api/admin/users/${testUserId}`, {
      role: 'MANAGER',
    });
    assert(roleRes.status === 200 && roleRes.data.data.user.role === 'MANAGER', 'role change');

    // Cannot modify self via admin endpoints
    const adminUser = await admin.request('GET', '/api/auth/me');
    const selfDeact = await admin.request('PATCH', `/api/admin/users/${adminUser.data.data.user.id}`, {
      isActive: false,
    });
    assert(selfDeact.status === 400, 'cannot deactivate self');

    const selfDemote = await admin.request('PATCH', `/api/admin/users/${adminUser.data.data.user.id}`, {
      role: 'EMPLOYEE',
    });
    assert(selfDemote.status === 400, 'cannot demote self via admin endpoint');

    // Concurrent last-admin race: two admins try to demote each other at once.
    const promoteRes = await admin.request('PATCH', `/api/admin/users/${testUserId}`, {
      role: 'ADMIN',
    });
    assert(promoteRes.status === 200, 'promote test user to ADMIN for concurrency test');

    const testAdminClient = new ApiClient();
    await testAdminClient.login(TEST_EMAIL, 'newpass999');
    const primaryAdminId = adminUser.data.data.user.id;

    const concurrentResults = await Promise.all([
      admin.request('PATCH', `/api/admin/users/${testUserId}`, { role: 'EMPLOYEE' }),
      testAdminClient.request('PATCH', `/api/admin/users/${primaryAdminId}`, { role: 'EMPLOYEE' }),
    ]);
    const successCount = concurrentResults.filter((r) => r.status === 200).length;
    assert(successCount <= 1, 'concurrent mutual admin demote: at most one succeeds');

    const remainingAdmins = await prisma.user.count({
      where: { role: 'ADMIN', isActive: true, deletedAt: null },
    });
    assert(remainingAdmins >= 1, 'at least one admin remains after concurrent demote');

    await admin.request('PATCH', `/api/admin/users/${testUserId}`, { role: 'EMPLOYEE' });

    // Admin list includes inactive
    const invite2 = await admin.request('POST', '/api/admin/users', {
      name: 'S11 Reactivate Flow',
      email: TEST_EMAIL_2,
      password: 'temppass99',
      role: 'EMPLOYEE',
    });
    reactivateUserId = invite2.data.data.user.id;
    createdEmails.push(TEST_EMAIL_2);
    await admin.request('PATCH', `/api/admin/users/${reactivateUserId}`, { isActive: false });

    const adminList = await admin.request('GET', '/api/admin/users?includeInactive=true');
    assert(adminList.status === 200, 'admin list with inactive');
    const inactiveFound = adminList.data.data.users.some(
      (u) => u.id === reactivateUserId && u.isActive === false
    );
    assert(inactiveFound, 'inactive user in admin list');

    console.log('\n✅ Session 11 admin settings verification passed.\n');
  } finally {
    await cleanupTestUsers(createdEmails);
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('\n❌', err.message);
  process.exit(1);
});
