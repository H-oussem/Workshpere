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

// Task has no workspaceId — tenancy runs through Project. requireProjectMember
// gates the router, so proving a referenced task shares the caller's project is
// what keeps parentTaskId/blockerId from reaching across tenants.
async function assertSameProjectTask(projectId, otherTaskId, label) {
  const other = await prisma.task.findFirst({
    where: { id: Number(otherTaskId), projectId, deletedAt: null },
    select: { id: true, parentTaskId: true, status: true },
  });
  if (!other) {
    const error = new Error(`${label} must be an existing task in the same project`);
    error.status = 400;
    throw error;
  }
  return other;
}

// One level only: the parent must itself be top-level, and a task that already
// has subtasks can't become one.
async function assertNestingDepth(projectId, taskId, parentTaskId) {
  if (Number(parentTaskId) === Number(taskId)) {
    const error = new Error('A task cannot be its own parent');
    error.status = 400;
    throw error;
  }

  const parent = await assertSameProjectTask(projectId, parentTaskId, 'Parent task');
  if (parent.parentTaskId !== null) {
    const error = new Error('Subtasks cannot have subtasks of their own');
    error.status = 400;
    throw error;
  }

  if (taskId) {
    const ownSubtasks = await prisma.task.count({
      where: { parentTaskId: Number(taskId), deletedAt: null },
    });
    if (ownSubtasks > 0) {
      const error = new Error('A task with subtasks cannot become a subtask itself');
      error.status = 400;
      throw error;
    }
  }
}

// The UI builds its blocker picker from top-level tasks only, so a subtask
// blocker would be invisible and unremovable there. Reject it at the boundary.
async function assertTopLevelBlocker(blocker) {
  if (blocker.parentTaskId !== null) {
    const error = new Error('Only top-level tasks can be used as blockers');
    error.status = 400;
    throw error;
  }
}

// Walks the project's dependency edges to reject any path from blockerId back to
// taskId. Selects only the two id columns — this is the one query here that
// would grow with the project, so it stays a bare edge list.
async function assertNoDependencyCycle(projectId, taskId, blockerId) {
  if (Number(taskId) === Number(blockerId)) {
    const error = new Error('A task cannot block itself');
    error.status = 400;
    throw error;
  }

  const edges = await prisma.taskDependency.findMany({
    where: { task: { projectId } },
    select: { taskId: true, blockerId: true },
  });

  // blockers[x] = tasks that must finish before x can start.
  const blockers = new Map();
  for (const edge of edges) {
    if (!blockers.has(edge.taskId)) blockers.set(edge.taskId, []);
    blockers.get(edge.taskId).push(edge.blockerId);
  }

  // Adding taskId -> blockerId cycles iff taskId is already reachable from blockerId.
  const queue = [Number(blockerId)];
  const seen = new Set(queue);
  while (queue.length > 0) {
    const current = queue.shift();
    if (current === Number(taskId)) {
      const error = new Error('That dependency would create a cycle');
      error.status = 400;
      throw error;
    }
    for (const next of blockers.get(current) || []) {
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
}

async function assertBlockersResolved(taskId) {
  const unfinished = await prisma.taskDependency.count({
    where: {
      taskId,
      blocker: { status: { not: 'DONE' }, deletedAt: null },
    },
  });
  if (unfinished > 0) {
    const error = new Error(
      `Blocked by ${unfinished} unfinished task${unfinished === 1 ? '' : 's'}`
    );
    error.status = 409;
    throw error;
  }
}

async function assertSubtasksResolved(taskId) {
  const open = await prisma.task.count({
    where: { parentTaskId: taskId, status: { not: 'DONE' }, deletedAt: null },
  });
  if (open > 0) {
    const error = new Error(
      `Cannot complete: ${open} subtask${open === 1 ? '' : 's'} still open`
    );
    error.status = 409;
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
    where: { projectId, status, parentTaskId: null, deletedAt: null },
    orderBy: { position: 'desc' },
    select: { position: true },
  });
  return last ? last.position + 1 : 0;
}

// position is scoped per sibling group: top-level tasks order within their status
// column, subtasks within their parent. Drawing a subtask's position from the
// column would collide with the board's namespace.
async function getNextSubtaskPosition(parentTaskId) {
  const last = await prisma.task.findFirst({
    where: { parentTaskId: Number(parentTaskId), deletedAt: null },
    orderBy: { position: 'desc' },
    select: { position: true },
  });
  return last ? last.position + 1 : 0;
}

// Top-level only: subtasks are reached through their parent's detail, never the board.
async function listTasks(projectId) {
  return prisma.task.findMany({
    where: { projectId, parentTaskId: null, deletedAt: null },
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

  const { title, description, assigneeId, deadline, priority, status, parentTaskId } = data;
  await assertAssigneeIsMember(projectId, assigneeId);

  if (parentTaskId) {
    await assertNestingDepth(projectId, null, parentTaskId);
  }

  const taskStatus = status || 'TODO';
  const position = parentTaskId
    ? await getNextSubtaskPosition(parentTaskId)
    : await getNextPositionInColumn(projectId, taskStatus);

  const task = await prisma.$transaction(async (tx) => {
    return tx.task.create({
      data: {
        title: title.trim(),
        description: description?.trim() || null,
        projectId,
        parentTaskId: parentTaskId ? Number(parentTaskId) : null,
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

  // Only on a real transition — a no-op status write must not 409, and the
  // EMPLOYEE isStatusOnly fast path has to keep working.
  if (data.status !== undefined && data.status !== existing.status) {
    if (data.status !== 'TODO') {
      await assertBlockersResolved(taskId);
    }
    if (data.status === 'DONE') {
      await assertSubtasksResolved(taskId);
    }
    // Reopening a parent (moving out of DONE) cascades nothing: subtasks and
    // dependency edges are left alone, and completing the last subtask does not
    // auto-complete the parent. The coupling runs one way only.
  }

  if (patch.afterTaskId !== undefined || patch.beforeTaskId !== undefined) {
    const siblings = await prisma.task.findMany({
      where: {
        projectId,
        deletedAt: null,
        id: { not: taskId },
        // Reorder within the sibling group: the status column for top-level
        // tasks, the parent for subtasks.
        ...(existing.parentTaskId === null
          ? { parentTaskId: null, status: patch.status || existing.status }
          : { parentTaskId: existing.parentTaskId }),
      },
      select: { id: true, position: true },
      orderBy: { position: 'asc' },
    });
    data.position = computePosition(
      siblings,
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

    if (patch.parentTaskId !== undefined) {
      const newParentId = patch.parentTaskId ? Number(patch.parentTaskId) : null;
      if (newParentId !== existing.parentTaskId) {
        if (newParentId !== null) {
          await assertNestingDepth(projectId, taskId, newParentId);
          data.position = await getNextSubtaskPosition(newParentId);
        } else {
          // Detaching back to the board: take a fresh position in its column.
          data.position = await getNextPositionInColumn(
            projectId,
            data.status || existing.status
          );
        }
        data.parentTaskId = newParentId;
      }
    }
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

  // Prisma does not cascade soft-deletes, so all three steps run as one
  // transaction — a partial failure would orphan subtasks or strand edges.
  await prisma.$transaction([
    prisma.task.update({
      where: { id: taskId },
      data: { deletedAt: now },
    }),
    prisma.task.updateMany({
      where: { parentTaskId: taskId, deletedAt: null },
      data: { deletedAt: now },
    }),
    // Hard-delete edges in both directions: without this a deleted task would
    // block its dependents forever.
    prisma.taskDependency.deleteMany({
      where: { OR: [{ taskId }, { blockerId: taskId }] },
    }),
  ]);

  try {
    await softDeleteTaskCalendarEvent(prisma, existing.id);
  } catch (err) {
    console.error('[calendarSync] Calendar delete failed; task delete preserved', { taskId, err });
  }

  return { id: taskId, deleted: true };
}

async function addDependency(projectId, taskId, blockerId, role) {
  assertCanManageTask(role);
  const project = await getProjectOrThrow(projectId);
  assertProjectNotCompleted(project);

  await getTask(projectId, taskId);
  const blocker = await assertSameProjectTask(projectId, blockerId, 'Blocker');
  await assertTopLevelBlocker(blocker);
  await assertNoDependencyCycle(projectId, taskId, blocker.id);

  await prisma.taskDependency.upsert({
    where: { taskId_blockerId: { taskId, blockerId: blocker.id } },
    create: { taskId, blockerId: blocker.id },
    update: {},
  });

  return getTask(projectId, taskId);
}

async function removeDependency(projectId, taskId, blockerId, role) {
  assertCanManageTask(role);
  const project = await getProjectOrThrow(projectId);
  assertProjectNotCompleted(project);

  await getTask(projectId, taskId);

  await prisma.taskDependency.deleteMany({
    where: { taskId, blockerId: Number(blockerId) },
  });

  return getTask(projectId, taskId);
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
  addDependency,
  removeDependency,
  listTaskComments,
  createTaskComment,
};
