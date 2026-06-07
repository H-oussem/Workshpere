const { USER_SELECT } = require('./userSelect');

const TASK_LIST_SELECT = {
  id: true,
  title: true,
  description: true,
  projectId: true,
  assigneeId: true,
  deadline: true,
  priority: true,
  status: true,
  position: true,
  createdAt: true,
  updatedAt: true,
  assignee: {
    select: USER_SELECT,
  },
  _count: {
    select: { comments: true },
  },
};

const TASK_DETAIL_SELECT = {
  ...TASK_LIST_SELECT,
};

const TASK_COMMENT_SELECT = {
  id: true,
  taskId: true,
  userId: true,
  content: true,
  createdAt: true,
  user: {
    select: USER_SELECT,
  },
};

module.exports = {
  TASK_LIST_SELECT,
  TASK_DETAIL_SELECT,
  TASK_COMMENT_SELECT,
};
