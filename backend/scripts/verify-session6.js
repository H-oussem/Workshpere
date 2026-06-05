require('dotenv').config();

const authService = require('../src/services/auth.service');
const channelsService = require('../src/services/channels.service');
const messagesService = require('../src/services/messages.service');
const prisma = require('../src/utils/prisma');

async function main() {
  const checks = [];

  const userA = await prisma.user.findFirst({
    where: { email: 'houssem@worksphere.com', isActive: true, deletedAt: null },
  });
  const userB = await prisma.user.findFirst({
    where: { email: 'houssem@worksphere.local', isActive: true, deletedAt: null },
  });

  checks.push(['User A exists', !!userA]);
  checks.push(['User B exists', !!userB]);

  const { channel } = await channelsService.findOrCreateDm(userA.id, userB.id);
  checks.push(['findOrCreateDm succeeds', !!channel?.id]);

  const totalMessages = await prisma.message.count({
    where: { channelId: channel.id, deletedAt: null },
  });
  checks.push(['Channel has 50+ messages', totalMessages >= 50]);

  const page1 = await messagesService.listMessages(channel.id, userA.id, { limit: 50 });
  checks.push(['First page returns 50 messages', page1.length === 50]);

  const page2 = await messagesService.listMessages(channel.id, userA.id, {
    limit: 50,
    beforeMessageId: page1[page1.length - 1].id,
  });
  checks.push(['Pagination returns older messages', page2.length > 0]);

  const channelsForB = await channelsService.listChannelsForUser(userB.id);
  const row = channelsForB.find((c) => c.id === channel.id);
  checks.push(['Channel list includes unreadCount field', row != null && typeof row.unreadCount === 'number']);

  const token = authService.generateToken(userA.id, userA.role);
  checks.push(['JWT generation works', typeof token === 'string' && token.length > 0]);

  console.log('\nSession 6 automated checks:\n');
  let failed = 0;
  for (const [name, pass] of checks) {
    console.log(`${pass ? 'PASS' : 'FAIL'} — ${name}`);
    if (!pass) failed += 1;
  }

  await prisma.$disconnect();

  if (failed > 0) {
    console.log(`\n${failed} check(s) failed.`);
    process.exit(1);
  }

  console.log('\nAll automated checks passed.');
  console.log('Manual two-browser tests (alignment, unread badge, scroll) still required.');
}

main().catch(async (err) => {
  console.error('Automated test error:', err.message);
  await prisma.$disconnect();
  process.exit(1);
});
