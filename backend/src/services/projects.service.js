const prisma = require('../utils/prisma');
const { PROJECT_LIST_SELECT, PROJECT_DETAIL_SELECT } = require('../utils/projectSelect');
const { USER_SELECT } = require('../utils/userSelect');
const { assertCanManageProject } = require('../utils/projectPermissions');

// Being an active User isn't enough to be added to a project — being an
// active *member of this workspace* is the actual authorization boundary.
async function assertActiveWorkspaceMembers(workspaceId, userIds) {
  const ids = Array.from(new Set(userIds.map(Number)));
  const count = await prisma.workspaceMember.count({
    where: {
      workspaceId: Number(workspaceId),
      userId: { in: ids },
      status: 'ACTIVE',
      user: { isActive: true, deletedAt: null },
    },
  });
  if (count !== ids.length) {
    const error = new Error('One or more users are not members of this workspace');
    error.status = 404;
    throw error;
  }
}

// Top-level only (parentTaskId: null), matching tasks.service.js's listTasks —
// counting subtasks here would inflate progress against a board that never shows
// them, and let one decomposed task outweigh every other task in the project.
async function getTaskProgress(projectId) {
  const [completed, total] = await Promise.all([
    prisma.task.count({
      where: { projectId, parentTaskId: null, deletedAt: null, status: 'DONE' },
    }),
    prisma.task.count({
      where: { projectId, parentTaskId: null, deletedAt: null },
    }),
  ]);
  return { completed, total };
}

async function listProjectsForUser(userId, workspaceId) {
  const projects = await prisma.project.findMany({
    where: {
      deletedAt: null,
      workspaceId: Number(workspaceId),
      members: { some: { userId } },
    },
    select: PROJECT_LIST_SELECT,
    orderBy: { updatedAt: 'desc' },
  });

  return Promise.all(
    projects.map(async (project) => ({
      ...project,
      taskProgress: await getTaskProgress(project.id),
    }))
  );
}

async function getProjectById(projectId) {
  const project = await prisma.project.findFirst({
    where: { id: projectId, deletedAt: null },
    select: PROJECT_DETAIL_SELECT,
  });

  if (!project) {
    const error = new Error('Project not found or has been deleted');
    error.status = 404;
    throw error;
  }

  return {
    ...project,
    taskProgress: await getTaskProgress(projectId),
  };
}

async function createProject(userId, role, { name, description, memberIds = [] }, workspaceId) {
  assertCanManageProject(role);

  const uniqueMemberIds = [
    ...new Set(
      [userId, ...memberIds.map((id) => Number(id))].filter((id) => !Number.isNaN(id) && id > 0)
    ),
  ];

  await assertActiveWorkspaceMembers(workspaceId, uniqueMemberIds);

  return prisma.$transaction(async (tx) => {
    const project = await tx.project.create({
      data: {
        workspaceId,
        name: name.trim(),
        description: description?.trim() || null,
        createdBy: userId,
        members: {
          create: uniqueMemberIds.map((uid) => ({ userId: uid })),
        },
      },
      select: PROJECT_DETAIL_SELECT,
    });

    return {
      ...project,
      taskProgress: { completed: 0, total: 0 },
    };
  });
}

async function updateProject(projectId, role, { name, description, status }) {
  assertCanManageProject(role);

  const existing = await prisma.project.findFirst({
    where: { id: projectId, deletedAt: null },
  });

  if (!existing) {
    const error = new Error('Project not found or has been deleted');
    error.status = 404;
    throw error;
  }

  const data = {};
  if (name !== undefined) data.name = name.trim();
  if (description !== undefined) data.description = description?.trim() || null;
  if (status !== undefined) data.status = status;

  const project = await prisma.project.update({
    where: { id: projectId },
    data,
    select: PROJECT_DETAIL_SELECT,
  });

  return {
    ...project,
    taskProgress: await getTaskProgress(projectId),
  };
}

async function softDeleteProject(projectId, role) {
  assertCanManageProject(role);

  const existing = await prisma.project.findFirst({
    where: { id: projectId, deletedAt: null },
  });

  if (!existing) {
    const error = new Error('Project not found or has been deleted');
    error.status = 404;
    throw error;
  }

  const now = new Date();

  await prisma.$transaction(async (tx) => {
    const tasks = await tx.task.findMany({
      where: { projectId, deletedAt: null },
      select: { id: true },
    });

    const taskIds = tasks.map((t) => t.id);

    if (taskIds.length > 0) {
      await tx.task.updateMany({
        where: { id: { in: taskIds } },
        data: { deletedAt: now },
      });

      await tx.calendarEvent.updateMany({
        where: { taskId: { in: taskIds }, deletedAt: null },
        data: { deletedAt: now },
      });

      // Edges are hard-deleted alongside their tasks, same as softDeleteTask.
      await tx.taskDependency.deleteMany({
        where: {
          OR: [{ taskId: { in: taskIds } }, { blockerId: { in: taskIds } }],
        },
      });
    }

    await tx.project.update({
      where: { id: projectId },
      data: { deletedAt: now },
    });
  });

  return { id: projectId, deleted: true };
}

async function addProjectMember(projectId, role, targetUserId, workspaceId) {
  assertCanManageProject(role);

  const targetId = Number(targetUserId);
  await assertActiveWorkspaceMembers(workspaceId, [targetId]);

  const member = await prisma.projectMember.upsert({
    where: { projectId_userId: { projectId, userId: targetId } },
    create: { projectId, userId: targetId },
    update: {},
    select: {
      id: true,
      userId: true,
      joinedAt: true,
      user: { select: USER_SELECT },
    },
  });

  return member;
}

async function removeProjectMember(projectId, role, targetUserId, actorUserId) {
  assertCanManageProject(role);

  const targetId = Number(targetUserId);

  const memberCount = await prisma.projectMember.count({ where: { projectId } });
  if (memberCount <= 1) {
    const error = new Error('Cannot remove the last project member');
    error.status = 400;
    throw error;
  }

  const project = await prisma.project.findFirst({
    where: { id: projectId, deletedAt: null },
    select: { createdBy: true },
  });

  if (project?.createdBy === targetId && targetId !== actorUserId) {
    const error = new Error('Cannot remove the project creator');
    error.status = 400;
    throw error;
  }

  await prisma.projectMember.delete({
    where: { projectId_userId: { projectId, userId: targetId } },
  });

  return { projectId, userId: targetId, removed: true };
}

module.exports = {
  listProjectsForUser,
  getProjectById,
  createProject,
  updateProject,
  softDeleteProject,
  addProjectMember,
  removeProjectMember,
  getTaskProgress,
};
