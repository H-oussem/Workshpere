const bcrypt = require('bcryptjs');
const prisma = require('./prisma');
const { USER_SELECT } = require('./userSelect');

async function joinAnnouncementChannel(userId) {
  const announcementChannel = await prisma.channel.findFirst({
    where: { type: 'ANNOUNCEMENT', deletedAt: null },
  });
  if (!announcementChannel) return;

  await prisma.channelMember
    .create({
      data: { channelId: announcementChannel.id, userId },
    })
    .catch(() => {});
}

async function provisionUser({ name, email, password, role, department }) {
  const hashedPassword = await bcrypt.hash(password, 12);

  const user = await prisma.user.create({
    data: {
      name,
      email,
      password: hashedPassword,
      role,
      ...(department !== undefined && department !== null && { department }),
    },
    select: USER_SELECT,
  });

  await joinAnnouncementChannel(user.id);
  return user;
}

module.exports = { provisionUser, joinAnnouncementChannel };
