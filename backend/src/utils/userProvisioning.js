const bcrypt = require('bcryptjs');
const prisma = require('./prisma');
const { PROFILE_SELECT } = require('./userSelect');

// Both functions accept an optional transaction client so callers can keep
// user/workspace/membership/channel-join atomic (e.g. auth.service.js's
// registerUser, users.service.js's acceptInvite).

async function joinAnnouncementChannel(userId, workspaceId, client) {
  const db = client || prisma;
  const announcementChannel = await db.channel.findFirst({
    where: { workspaceId, type: 'ANNOUNCEMENT', deletedAt: null },
  });
  if (!announcementChannel) return;

  await db.channelMember
    .create({
      data: { channelId: announcementChannel.id, userId },
    })
    .catch(() => {});
}

// Creates the bare User row only — no role/department (per-workspace, via
// WorkspaceMember) and no channel join here. Workspace + membership +
// announcement-channel join are orchestrated together by the caller so
// they land in one transaction.
async function provisionUser({ name, email, password }, client) {
  const db = client || prisma;
  const hashedPassword = await bcrypt.hash(password, 12);

  return db.user.create({
    data: {
      name,
      email,
      password: hashedPassword,
      isActive: true,
    },
    select: PROFILE_SELECT,
  });
}

module.exports = { provisionUser, joinAnnouncementChannel };
