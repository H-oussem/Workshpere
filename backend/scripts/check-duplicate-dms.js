require('dotenv').config();

const prisma = require('../src/utils/prisma');

async function main() {
  const nour = await prisma.user.findFirst({
    where: { name: { contains: 'Nour', mode: 'insensitive' } },
  });
  const houssem = await prisma.user.findFirst({
    where: { email: 'houssem@worksphere.com' },
  });

  console.log('Nour:', nour?.id, nour?.name, nour?.email);
  console.log('Houssem:', houssem?.id, houssem?.name);

  if (!nour || !houssem) {
    console.log('Users not found');
    return;
  }

  const dms = await prisma.channel.findMany({
    where: {
      type: 'DM',
      deletedAt: null,
      AND: [
        { members: { some: { userId: nour.id } } },
        { members: { some: { userId: houssem.id } } },
      ],
    },
    include: { members: { select: { userId: true } } },
    orderBy: { id: 'asc' },
  });

  console.log('DM channels between Nour and Houssem:', dms.length);
  for (const c of dms) {
    console.log('  channel', c.id, 'members:', c.members.map((m) => m.userId).join(','));
  }

  const allDupes = await prisma.$queryRaw`
    SELECT cm1."userId" AS user_a, cm2."userId" AS user_b, COUNT(*)::int AS channel_count
    FROM "Channel" c
    JOIN "ChannelMember" cm1 ON cm1."channelId" = c.id
    JOIN "ChannelMember" cm2 ON cm2."channelId" = c.id AND cm2."userId" > cm1."userId"
    WHERE c.type = 'DM' AND c."deletedAt" IS NULL
    GROUP BY cm1."userId", cm2."userId"
    HAVING COUNT(*) > 1
  `;

  console.log('\nAll duplicate DM pairs in DB:', allDupes.length);
  for (const row of allDupes) {
    console.log('  users', row.user_a, row.user_b, '->', row.channel_count, 'channels');
  }

  for (const c of dms) {
    const messageCount = await prisma.message.count({
      where: { channelId: c.id, deletedAt: null },
    });
    console.log('  channel', c.id, 'messageCount', messageCount);
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
