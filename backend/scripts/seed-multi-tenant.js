require('dotenv').config();

// Fixture for the multi-tenant pivot's verify scripts (Phase 1+2 onward).
// NOTE: cannot run successfully until the multi_tenant_foundation migration
// (backend/prisma/migrations/20260713120000_multi_tenant_foundation) has
// actually been applied — WorkspaceMember/WorkspaceInvite don't exist yet
// on any real database as of Phase 0.
//
// Produces 2 workspaces:
//   - Acme Inc: alice (ADMIN, Acme-only), bob (EMPLOYEE, Acme-only)
//   - Globex Corp: carol (ADMIN, Globex-only)
// Plus one user with membership in BOTH workspaces (dave — EMPLOYEE at Acme,
// MANAGER at Globex), covering the Slack-style multi-workspace-per-email
// case verify-session28+ needs to exercise (tenant isolation, role differing
// per membership, workspace switching).

if (process.env.NODE_ENV === 'production' && process.env.ALLOW_PROD_SEED !== 'true') {
  console.error('BLOCKED: Cannot run this fixture seed in production. Set ALLOW_PROD_SEED=true if this is intentional.');
  process.exit(1);
}

const bcrypt = require('bcryptjs');
const prisma = require('../src/utils/prisma');

const DEFAULT_PASSWORD = 'password123';

const WORKSPACES = [
  { name: 'Acme Inc', departments: ['Engineering', 'Sales'] },
  { name: 'Globex Corp', departments: ['Operations', 'Support'] },
];

// membership: [workspace index, role, department]
const USERS = [
  {
    name: 'Alice Admin',
    email: 'alice@acme.test',
    memberships: [{ workspace: 0, role: 'ADMIN', department: 'Engineering' }],
  },
  {
    name: 'Bob Builder',
    email: 'bob@acme.test',
    memberships: [{ workspace: 0, role: 'EMPLOYEE', department: 'Engineering' }],
  },
  {
    name: 'Carol Carter',
    email: 'carol@globex.test',
    memberships: [{ workspace: 1, role: 'ADMIN', department: 'Operations' }],
  },
  {
    name: 'Dave Dual',
    email: 'dave@shared.test',
    memberships: [
      { workspace: 0, role: 'EMPLOYEE', department: 'Sales' },
      { workspace: 1, role: 'MANAGER', department: 'Support' },
    ],
  },
];

async function upsertWorkspace({ name, departments }) {
  const existing = await prisma.workspace.findFirst({ where: { name } });
  if (existing) {
    return prisma.workspace.update({ where: { id: existing.id }, data: { departments } });
  }
  return prisma.workspace.create({ data: { name, departments } });
}

async function upsertUser({ name, email }) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return prisma.user.update({
      where: { id: existing.id },
      data: { name, isActive: true, deletedAt: null },
    });
  }
  const hashedPassword = await bcrypt.hash(DEFAULT_PASSWORD, 12);
  return prisma.user.create({ data: { name, email, password: hashedPassword } });
}

async function upsertMembership(userId, { workspaceId, role, department }) {
  return prisma.workspaceMember.upsert({
    where: { workspaceId_userId: { workspaceId, userId } },
    update: { role, department, status: 'ACTIVE' },
    create: { workspaceId, userId, role, department, status: 'ACTIVE' },
  });
}

async function main() {
  const workspaces = [];
  for (const w of WORKSPACES) {
    const workspace = await upsertWorkspace(w);
    workspaces.push(workspace);
    console.log(`Workspace ready: ${workspace.name} (id ${workspace.id})`);
  }

  for (const u of USERS) {
    const user = await upsertUser(u);
    for (const m of u.memberships) {
      const workspace = workspaces[m.workspace];
      const membership = await upsertMembership(user.id, {
        workspaceId: workspace.id,
        role: m.role,
        department: m.department,
      });
      console.log(
        `  ${user.name} <${user.email}> → ${workspace.name} as ${membership.role} (${membership.department})`
      );
    }
  }

  console.log(`\nFixture ready. Password for all users: ${DEFAULT_PASSWORD}`);
  console.log('dave@shared.test has memberships in both workspaces — use for cross-workspace isolation checks.');
  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error('Multi-tenant fixture seed failed:', err);
  await prisma.$disconnect();
  process.exit(1);
});
