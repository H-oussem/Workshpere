require('dotenv').config();

const channelsService = require('../src/services/channels.service');
const prisma = require('../src/utils/prisma');

async function main() {
  const nour = await prisma.user.findFirst({
    where: { email: 'nour@worksphere.com' },
  });
  const houssem = await prisma.user.findFirst({
    where: { email: 'houssem@worksphere.com' },
  });

  if (!nour || !houssem) {
    throw new Error('Need nour@worksphere.com and houssem@worksphere.com in the database');
  }

  console.log('Before cleanup — opening DM from Nour to Houssem...');
  const before = await prisma.channel.findMany({
    where: {
      type: 'DM',
      deletedAt: null,
      AND: [
        { members: { some: { userId: nour.id } } },
        { members: { some: { userId: houssem.id } } },
      ],
    },
    select: { id: true },
    orderBy: { id: 'asc' },
  });
  console.log('Active DM channel ids:', before.map((c) => c.id).join(', ') || '(none)');

  const { channel, wasCreated } = await channelsService.findOrCreateDm(nour.id, houssem.id);
  console.log('findOrCreateDm returned channel', channel.id, 'wasCreated:', wasCreated);

  const after = await prisma.channel.findMany({
    where: {
      type: 'DM',
      deletedAt: null,
      AND: [
        { members: { some: { userId: nour.id } } },
        { members: { some: { userId: houssem.id } } },
      ],
    },
    select: { id: true },
    orderBy: { id: 'asc' },
  });
  console.log('After cleanup — active DM channel ids:', after.map((c) => c.id).join(', '));

  const listed = await channelsService.listChannelsForUser(nour.id);
  const houssemRows = listed.filter((c) => c.type === 'DM');
  console.log('Nour DM list count:', houssemRows.length);

  if (after.length !== 1) {
    throw new Error(`Expected 1 active DM channel, found ${after.length}`);
  }

  if (houssemRows.length !== 1) {
    throw new Error(`Expected 1 DM in list for Nour, found ${houssemRows.length}`);
  }

  console.log('Duplicate DM cleanup verified.');
}

main()
  .catch((err) => {
    console.error(err.message);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
