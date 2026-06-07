const { USER_SELECT } = require('./userSelect');

const PROJECT_LIST_SELECT = {
  id: true,
  name: true,
  description: true,
  status: true,
  createdBy: true,
  createdAt: true,
  updatedAt: true,
};

const PROJECT_DETAIL_SELECT = {
  id: true,
  name: true,
  description: true,
  status: true,
  createdBy: true,
  createdAt: true,
  updatedAt: true,
  creator: {
    select: USER_SELECT,
  },
  members: {
    select: {
      id: true,
      userId: true,
      joinedAt: true,
      user: {
        select: USER_SELECT,
      },
    },
  },
};

module.exports = {
  PROJECT_LIST_SELECT,
  PROJECT_DETAIL_SELECT,
};
