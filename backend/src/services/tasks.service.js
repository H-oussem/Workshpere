const prisma = require('../utils/prisma');
const { TASK_LIST_SELECT, TASK_DETAIL_SELECT, TASK_COMMENT_SELECT } = require('../utils/taskSelect');
const {
  assertCanManageTask,
  assertProjectNotCompleted,
  isManagerOrAdmin,
} = require('../utils/projectPermissions');
const { syncTaskDeadline, softDeleteTaskCalendarEvent } = require('./calendarSync.service');
const { notifyTaskAssigned } = require('./notification.service');

async function getProjectOrThrow(projectId) {
  const project = await prisma.project.findFirst({
    where: { id: projectId, deletedAt: null },
    select: { id: true, name: true, status: true, workspaceId: true },
  });
  if (!project) {
    const error = new Error('Project not found or has been deleted');
    error.status = 404;
    throw error;
  }
  return project;
}

async function assertAssigneeIsMember(projectId, assigneeId) {
  if (!assigneeId) return;
  const member = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId: Number(assigneeId) } },
  });
  if (!member) {
    const error = new Error('Assignee must be a project member');
    error.status = 400;
    throw error;
  }
}

function computePosition(tasks, afterTaskId, beforeTaskId) {
  const after = afterTaskId
    ? tasks.find((t) => t.id === Number(afterTaskId))
    : null;
  const before = beforeTaskId
    ? tasks.find((t) => t.id === Number(beforeTaskId))
    : null;

  if (after && before) {
    return (after.position + before.position) / 2;
  }
  if (after && !before) {
    return after.position + 1;
  }
  if (!after && before) {
    return before.position - 1;
  }
  return 0;
}

async function getNextPositionInColumn(projectId, status) {
  const last = await prisma.task.findFirst({
    where: { projectId, status, deletedAt: null },
    orderBy: { position: 'desc' },
    select: { position: true },
  });
  return last ? last.position + 1 : 0;
}

async function listTasks(projectId) {
  return prisma.task.findMany({
    where: { projectId, deletedAt: null },
    select: TASK_LIST_SELECT,
    orderBy: [{ status: 'asc' }, { position: 'asc' }],
  });
}

async function getTask(projectId, taskId) {
  const task = await prisma.task.findFirst({
    where: { id: taskId, projectId, deletedAt: null },
    select: TASK_DETAIL_SELECT,
  });
  if (!task) {
    const error = new Error('Task not found or has been deleted');
    error.status = 404;
    throw error;
  }
  return task;
}

async function loadActor(userId) {
  return prisma.user.findFirst({
    where: { id: userId },
    select: { id: true, name: true },
  });
}

async function maybeNotifyAssignee(io, assigneeId, task, project, actor) {
  if (!io || !assigneeId || !actor) return;
  try {
    await notifyTaskAssigned(io, {
      assigneeId,
      task,
      project,
      actor: { userId: actor.id, name: actor.name },
      workspaceId: project.workspaceId,
    });
  } catch (err) {
    console.error('[notification] Task assignment notify failed', { taskId: task.id, err });
  }
}

async function createTask(projectId, userId, role, data, io) {
  assertCanManageTask(role);
  const project = await getProjectOrThrow(projectId);
  assertProjectNotCompleted(project);

  const { title, description, assigneeId, deadline, priority, status } = data;
  await assertAssigneeIsMember(projectId, assigneeId);

  const taskStatus = status || 'TODO';
  const position = await getNextPositionInColumn(projectId, taskStatus);

  const task = await prisma.$transaction(async (tx) => {
    return tx.task.create({
      data: {
        title: title.trim(),
        description: description?.trim() || null,
        projectId,
        assigneeId: assigneeId ? Number(assigneeId) : null,
        deadline: deadline ? new Date(deadline) : null,
        priority: priority || 'MEDIUM',
        status: taskStatus,
        position,
      },
      select: TASK_DETAIL_SELECT,
    });
  });

  try {
    await syncTaskDeadline(prisma, task, userId);
  } catch (err) {
    console.error('[calendarSync] Deadline sync failed; task write preserved', { taskId: task.id, err });
  }

  if (task.assigneeId) {
    const actor = await loadActor(userId);
    await maybeNotifyAssignee(io, task.assigneeId, task, project, actor);
  }

  return task;
}

async function updateTask(projectId, taskId, userId, role, patch, io) {
  const project = await getProjectOrThrow(projectId);
  assertProjectNotCompleted(project);

  const existing = await getTask(projectId, taskId);
  const canManage = isManagerOrAdmin(role);

  const data = {};
  const isStatusOnly =
    patch.status !== undefined &&
    Object.keys(patch).every((k) => k === 'status' || k === 'afterTaskId' || k === 'beforeTaskId');

  if (patch.status !== undefined) {
    data.status = patch.status;
  }

  if (patch.afterTaskId !== undefined || patch.beforeTaskId !== undefined) {
    const columnTasks = await prisma.task.findMany({
      where: {
        projectId,
        status: patch.status || existing.status,
        deletedAt: null,
        id: { not: taskId },
      },
      select: { id: true, position: true },
      orderBy: { position: 'asc' },
    });
    data.position = computePosition(
      columnTasks,
      patch.afterTaskId,
      patch.beforeTaskId
    );
  }

  if (canManage) {
    if (patch.title !== undefined) data.title = patch.title.trim();
    if (patch.description !== undefined) data.description = patch.description?.trim() || null;
    if (patch.assigneeId !== undefined) {
      const newAssignee = patch.assigneeId ? Number(patch.assigneeId) : null;
      await assertAssigneeIsMember(projectId, newAssignee);
      data.assigneeId = newAssignee;
    }
    if (patch.deadline !== undefined) {
      data.deadline = patch.deadline ? new Date(patch.deadline) : null;
    }
    if (patch.priority !== undefined) data.priority = patch.priority;
    if (patch.status !== undefined && !isStatusOnly) data.status = patch.status;
  } else if (!isStatusOnly && Object.keys(patch).some((k) => !['status', 'afterTaskId', 'beforeTaskId'].includes(k))) {
    const error = new Error('Forbidden: Employees can only update task status');
    error.status = 403;
    throw error;
  }

  if (Object.keys(data).length === 0) {
    return existing;
  }

  const previousAssigneeId = existing.assigneeId;

  const task = await prisma.$transaction(async (tx) => {
    return tx.task.update({
      where: { id: taskId },
      data,
      select: TASK_DETAIL_SELECT,
    });
  });

  try {
    await syncTaskDeadline(prisma, task, userId);
  } catch (err) {
    console.error('[calendarSync] Deadline sync failed; task write preserved', { taskId: task.id, err });
  }

  const assigneeChanged =
    data.assigneeId !== undefined && Number(data.assigneeId) !== Number(previousAssigneeId);

  if (assigneeChanged && task.assigneeId) {
    const actor = await loadActor(userId);
    await maybeNotifyAssignee(io, task.assigneeId, task, project, actor);
  }

  return task;
}

async function softDeleteTask(projectId, taskId, role) {
  assertCanManageTask(role);

  const existing = await getTask(projectId, taskId);
  const now = new Date();

  await prisma.task.update({
    where: { id: taskId },
    data: { deletedAt: now },
  });

  try {
    await softDeleteTaskCalendarEvent(prisma, existing.id);
  } catch (err) {
    console.error('[calendarSync] Calendar delete failed; task delete preserved', { taskId, err });
  }

  return { id: taskId, deleted: true };
}

async function listTaskComments(taskId) {
  return prisma.taskComment.findMany({
    where: { taskId },
    select: TASK_COMMENT_SELECT,
    orderBy: { createdAt: 'asc' },
  });
}

async function createTaskComment(taskId, userId, content) {
  const normalized = content?.trim();
  if (!normalized || normalized.length > 5000) {
    const error = new Error('Comment content is required and must be under 5000 characters');
    error.status = 400;
    throw error;
  }

  return prisma.taskComment.create({
    data: { taskId, userId, content: normalized },
    select: TASK_COMMENT_SELECT,
  });
}

module.exports = {
  listTasks,
  getTask,
  createTask,
  updateTask,
  softDeleteTask,
  listTaskComments,
  createTaskComment,
};
