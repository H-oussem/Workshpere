const { USER_SELECT } = require('./userSelect');

const EVENT_SELECT = {
  id: true,
  title: true,
  type: true,
  startTime: true,
  endTime: true,
  createdBy: true,
  taskId: true,
  createdAt: true,
  updatedAt: true,
  creator: {
    select: USER_SELECT,
  },
  participants: {
    select: {
      id: true,
      userId: true,
      user: {
        select: USER_SELECT,
      },
    },
  },
  task: {
    select: {
      id: true,
      projectId: true,
    },
  },
};

module.exports = { EVENT_SELECT };
