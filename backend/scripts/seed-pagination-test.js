require('dotenv').config();

const channelsService = require('../src/services/channels.service');
const messagesService = require('../src/services/messages.service');
const prisma = require('../src/utils/prisma');

const TARGET_COUNT = 55;

async function main() {
  const userA = await prisma.user.findFirst({
    where: { isActive: true, deletedAt: null },
    orderBy: { id: 'asc' },
  });
  const userB = await prisma.user.findFirst({
    where: { isActive: true, deletedAt: null, id: { not: userA.id } },
    orderBy: { id: 'asc' },
  });

  if (!userA || !userB) {
    throw new Error('Need at least two active users in the database');
  }

  const { channel } = await channelsService.findOrCreateDm(userA.id, userB.id);
  const existingCount = await prisma.message.count({
    where: { channelId: channel.id, deletedAt: null },
  });

  const toCreate = Math.max(0, TARGET_COUNT - existingCount);
  console.log(`Channel ${channel.id}: ${existingCount} existing, creating ${toCreate} more`);

  for (let i = 0; i < toCreate; i += 1) {
    const senderId = i % 2 === 0 ? userA.id : userB.id;
    await messagesService.createMessage(
      channel.id,
      senderId,
      `Pagination seed message ${existingCount + i + 1}`
    );
  }

  const finalCount = await prisma.message.count({
    where: { channelId: channel.id, deletedAt: null },
  });

  console.log(`Done. Channel ${channel.id} now has ${finalCount} messages.`);
  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error('Seed failed:', err);
  await prisma.$disconnect();
  process.exit(1);
});
