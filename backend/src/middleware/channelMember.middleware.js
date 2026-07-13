const prisma = require('../utils/prisma');

async function requireChannelMember(req, res, next) {
  try {
    const channelId = parseInt(req.params.channelId, 10);
    if (Number.isNaN(channelId)) {
      return res
        .status(400)
        .json({ success: false, error: 'Invalid or malformed channel identifier' });
    }

    const channel = await prisma.channel.findFirst({
      where: { id: channelId, deletedAt: null, workspaceId: req.user.activeWorkspaceId },
    });

    if (!channel) {
      return res
        .status(404)
        .json({ success: false, error: 'Channel not found or has been deleted' });
    }

    const member = await prisma.channelMember.findUnique({
      where: {
        channelId_userId: {
          channelId,
          userId: req.user.userId,
        },
      },
    });

    if (!member) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden: Access requires active channel membership',
      });
    }

    req.channelMember = member;
    next();
  } catch {
    return res
      .status(500)
      .json({ success: false, error: 'Internal system routing validation failure' });
  }
}

module.exports = { requireChannelMember };
