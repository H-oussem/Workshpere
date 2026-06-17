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
};

const CHANNEL_LIST_SELECT = {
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
        select: USER_SELECT,
      },
    },
  },
};

module.exports = {
  MESSAGE_PREVIEW_SELECT,
  CHANNEL_LIST_SELECT,
};
