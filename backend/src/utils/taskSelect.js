const { USER_SELECT } = require('./userSelect');

const BLOCKER_SELECT = {
  blockerId: true,
  blocker: {
    select: { id: true, title: true, status: true },
  },
};

const TASK_LIST_SELECT = {
  id: true,
  title: true,
  description: true,
  projectId: true,
  parentTaskId: true,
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
  // Rows rather than a filtered _count: the card needs both the done and total
  // counts for its "3/5" badge, and a soft-deleted subtask must not be counted.
  subtasks: {
    where: { deletedAt: null },
    select: { id: true, status: true },
  },
  blockedBy: {
    select: BLOCKER_SELECT,
  },
  _count: {
    select: { comments: true },
  },
};

const TASK_DETAIL_SELECT = {
  ...TASK_LIST_SELECT,
  subtasks: {
    where: { deletedAt: null },
    select: {
      id: true,
      title: true,
      projectId: true,
      parentTaskId: true,
      assigneeId: true,
      deadline: true,
      priority: true,
      status: true,
      position: true,
      assignee: { select: USER_SELECT },
    },
    orderBy: { position: 'asc' },
  },
  blocking: {
    select: {
      taskId: true,
      task: { select: { id: true, title: true, status: true } },
    },
  },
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
