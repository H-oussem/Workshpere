require('dotenv').config();

const channelsService = require('../src/services/channels.service');
const messagesService = require('../src/services/messages.service');
const prisma = require('../src/utils/prisma');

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
    throw new Error('Need at least two users in the database for smoke test');
  }

  console.log('Users:', userA.id, userB.id);

  const dm1 = await channelsService.findOrCreateDm(userA.id, userB.id);
  console.log('DM create 1 wasCreated:', dm1.wasCreated, 'channelId:', dm1.channel.id);

  const dm2 = await channelsService.findOrCreateDm(userA.id, userB.id);
  console.log('DM create 2 wasCreated:', dm2.wasCreated, 'same id:', dm1.channel.id === dm2.channel.id);

  const message = await messagesService.createMessage(
    dm1.channel.id,
    userA.id,
    'Session 5 smoke test message'
  );
  console.log('Message created:', message.id);

  const channels = await channelsService.listChannelsForUser(userB.id);
  const channelRow = channels.find((c) => c.id === dm1.channel.id);
  console.log('User B unreadCount:', channelRow?.unreadCount);

  const messages = await messagesService.listMessages(dm1.channel.id, userA.id, {});
  console.log('Message list count:', messages.length);

  await prisma.$disconnect();
  console.log('Smoke test passed');
}

main().catch((err) => {
  console.error('Smoke test failed:', err);
  process.exit(1);
});
