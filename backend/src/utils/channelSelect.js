const { USER_SELECT } = require('./userSelect');

const MESSAGE_PREVIEW_SELECT = {
  id: true,
  content: true,
  senderId: true,
  type: true,
  callLogId: true,
  createdAt: true,
  callLog: {
    select: {
      status: true,
      duration: true,
      initiatorId: true,
      receiverId: true,
    },
  },
  attachments: {
    select: { fileType: true },
  },
};

// Pulls each member's WorkspaceMember.status scoped to this workspace —
// needed so the UI can tell a suspended member apart from an offline one
// (User.status is presence, not membership standing, and isn't workspace-scoped).
function buildChannelListSelect(workspaceId) {
  return {
    id: true,
    type: true,
    name: true,
    createdBy: true,
    createdAt: true,
    updatedAt: true,
    members: {
      select: {
        userId: true,
        lastReadAt: true,
        user: {
          select: {
            ...USER_SELECT,
            workspaceMemberships: {
              where: { workspaceId: Number(workspaceId) },
              select: { status: true },
              take: 1,
            },
          },
        },
      },
    },
  };
}

module.exports = {
  MESSAGE_PREVIEW_SELECT,
  buildChannelListSelect,
};
