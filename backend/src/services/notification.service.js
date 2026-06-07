const prisma = require('../utils/prisma');
const { sendTaskAssignedEmail } = require('./email.service');

async function notifyTaskAssigned(io, { assigneeId, task, project, actor }) {
  if (!assigneeId || !io) return;
  if (Number(assigneeId) === Number(actor.userId)) return;

  const assignee = await prisma.user.findFirst({
    where: { id: Number(assigneeId), isActive: true, deletedAt: null },
    select: {
      id: true,
      name: true,
      email: true,
      prefTaskAssigned: true,
    },
  });

  if (!assignee || !assignee.prefTaskAssigned) return;

  const payload = {
    type: 'TASK_ASSIGNED',
    taskId: task.id,
    projectId: project.id,
    title: task.title,
    projectName: project.name,
    actorName: actor.name,
    createdAt: new Date().toISOString(),
  };

  io.to(`user:${assignee.id}`).emit('notification_receive', payload);

  const room = io.sockets.adapter.rooms.get(`user:${assignee.id}`);
  const isOnline = room && room.size > 0;

  if (!isOnline) {
    await sendTaskAssignedEmail({
      to: assignee.email,
      assigneeName: assignee.name,
      taskTitle: task.title,
      projectName: project.name,
      actorName: actor.name,
    });
  }
}

module.exports = {
  notifyTaskAssigned,
};
