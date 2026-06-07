require('dotenv').config();

const channelsService = require('../src/services/channels.service');
const prisma = require('../src/utils/prisma');

async function main() {
  const userA = await prisma.user.findFirst({ where: { email: 'houssem@worksphere.com' } });
  const userB = await prisma.user.findFirst({ where: { email: 'khalil@worksphere.com' } });

  const results = await Promise.all([
    channelsService.findOrCreateDm(userA.id, userB.id),
    channelsService.findOrCreateDm(userA.id, userB.id),
    channelsService.findOrCreateDm(userB.id, userA.id),
  ]);

  const ids = results.map((r) => r.channel.id);
  console.log('Concurrent findOrCreateDm ids:', ids);

  if (new Set(ids).size !== 1) {
    throw new Error('Concurrent calls returned different channel ids');
  }

  const active = await prisma.channel.findMany({
    where: {
      type: 'DM',
      deletedAt: null,
      AND: [
        { members: { some: { userId: userA.id } } },
        { members: { some: { userId: userB.id } } },
      ],
    },
    select: { id: true },
  });

  console.log('Active DM channels in DB:', active.map((c) => c.id));

  if (active.length !== 1) {
    throw new Error(`Expected 1 active DM channel, found ${active.length}`);
  }

  console.log('Concurrency test passed.');
}

main()
  .catch((err) => {
    console.error(err.message);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
