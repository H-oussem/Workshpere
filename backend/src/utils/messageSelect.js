const { USER_SELECT } = require('./userSelect');

const MESSAGE_SELECT = {
  id: true,
  content: true,
  channelId: true,
  senderId: true,
  isPinned: true,
  createdAt: true,
  sender: {
    select: USER_SELECT,
  },
  attachments: true,
};

module.exports = {
  MESSAGE_SELECT,
};
