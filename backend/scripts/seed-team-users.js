require('dotenv').config();

if (process.env.NODE_ENV === 'production' && process.env.ALLOW_PROD_SEED !== 'true') {
  console.error('BLOCKED: Cannot run default seed in production. Set ALLOW_PROD_SEED=true for one-time admin bootstrap.');
  process.exit(1);
}

const bcrypt = require('bcryptjs');
const prisma = require('../src/utils/prisma');

const DEFAULT_PASSWORD = 'password123';

const TEAM = [
  { name: 'Houssem Sassi', email: 'houssem@worksphere.com', role: 'ADMIN' },
  { name: 'Khalil', email: 'khalil@worksphere.com', role: 'EMPLOYEE' },
  { name: 'Hassib', email: 'hassib@worksphere.com', role: 'EMPLOYEE' },
  { name: 'Nahed', email: 'nahed@worksphere.com', role: 'EMPLOYEE' },
];

async function upsertUser({ name, email, role }) {
  const hashedPassword = await bcrypt.hash(DEFAULT_PASSWORD, 12);
  const existing = await prisma.user.findUnique({ where: { email } });

  if (existing) {
    return prisma.user.update({
      where: { id: existing.id },
      data: {
        name,
        role,
        isActive: true,
        deletedAt: null,
      },
      select: { id: true, name: true, email: true, role: true },
    });
  }

  return prisma.user.create({
    data: { name, email, password: hashedPassword, role },
    select: { id: true, name: true, email: true, role: true },
  });
}

async function main() {
  const duplicateHoussem = await prisma.user.findFirst({
    where: {
      deletedAt: null,
      OR: [
        { email: 'houssem@worksphere.local' },
        { name: { contains: 'Houssem', mode: 'insensitive' }, email: { not: 'houssem@worksphere.com' } },
      ],
    },
  });

  if (duplicateHoussem) {
    const khalilTaken = await prisma.user.findFirst({
      where: { email: 'khalil@worksphere.com', id: { not: duplicateHoussem.id } },
    });

    if (khalilTaken) {
      await prisma.user.update({
        where: { id: duplicateHoussem.id },
        data: { isActive: false, deletedAt: new Date() },
      });
      console.log(`Deactivated duplicate account (id ${duplicateHoussem.id})`);
    } else {
      await prisma.user.update({
        where: { id: duplicateHoussem.id },
        data: {
          name: 'Khalil',
          email: 'khalil@worksphere.com',
          role: 'EMPLOYEE',
          isActive: true,
          deletedAt: null,
        },
      });
      console.log(`Renamed duplicate account (id ${duplicateHoussem.id}) → Khalil`);
    }
  }

  const results = [];
  for (const member of TEAM) {
    const user = await upsertUser(member);
    results.push(user);
    console.log(`OK — ${user.name} <${user.email}> (${user.role})`);
  }

  const allowedEmails = TEAM.map((m) => m.email);
  const stale = await prisma.user.findMany({
    where: {
      deletedAt: null,
      email: { notIn: allowedEmails },
    },
    select: { id: true, name: true, email: true },
  });

  for (const user of stale) {
    await prisma.user.update({
      where: { id: user.id },
      data: { isActive: false },
    });
    console.log(`Deactivated stale account: ${user.name} <${user.email}>`);
  }

  console.log('\nTeam accounts ready. Password for all: password123');
  console.log(JSON.stringify(results, null, 2));
  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error('Seed failed:', err);
  await prisma.$disconnect();
  process.exit(1);
});
