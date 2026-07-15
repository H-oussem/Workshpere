const { USER_SELECT } = require('./userSelect');

const CALL_LOG_SELECT = {
  status: true,
  duration: true,
  initiatorId: true,
  receiverId: true,
  initiator: { select: USER_SELECT },
  receiver: { select: USER_SELECT },
};

const MESSAGE_SELECT = {
  id: true,
  content: true,
  channelId: true,
  senderId: true,
  type: true,
  callLogId: true,
  isPinned: true,
  editedAt: true,
  createdAt: true,
  sender: {
    select: USER_SELECT,
  },
  callLog: {
    select: CALL_LOG_SELECT,
  },
  attachments: true,
  reactions: {
    select: { id: true, emoji: true, userId: true },
  },
  replyTo: {
    select: {
      id: true,
      content: true,
      senderId: true,
      type: true,
      deletedAt: true,
      sender: { select: { id: true, name: true } },
      attachments: { select: { id: true } },
    },
  },
};

module.exports = {
  MESSAGE_SELECT,
  CALL_LOG_SELECT,
};
