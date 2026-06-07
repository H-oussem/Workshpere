const prisma = require('../utils/prisma');
const { sendTaskAssignedEmail, sendMeetingInviteEmail } = require('./email.service');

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

async function notifyMeetingInvite(io, { participantIds, event, actor }) {
  if (!io || !participantIds?.length) return;

  for (const participantId of participantIds) {
    if (Number(participantId) === Number(actor.userId ?? actor.id)) continue;

    const participant = await prisma.user.findFirst({
      where: { id: Number(participantId), isActive: true, deletedAt: null },
      select: {
        id: true,
        name: true,
        email: true,
        prefMeetingInvite: true,
      },
    });

    if (!participant || !participant.prefMeetingInvite) continue;

    const payload = {
      type: 'MEETING_INVITE',
      eventId: event.id,
      title: event.title,
      startTime:
        event.startTime instanceof Date ? event.startTime.toISOString() : event.startTime,
      endTime: event.endTime
        ? event.endTime instanceof Date
          ? event.endTime.toISOString()
          : event.endTime
        : null,
      actorName: actor.name,
      createdAt: new Date().toISOString(),
    };

    io.to(`user:${participant.id}`).emit('notification_receive', payload);

    const room = io.sockets.adapter.rooms.get(`user:${participant.id}`);
    const isOnline = room && room.size > 0;

    if (!isOnline) {
      await sendMeetingInviteEmail({
        to: participant.email,
        participantName: participant.name,
        eventTitle: event.title,
        startTime: event.startTime,
        endTime: event.endTime,
        actorName: actor.name,
      });
    }
  }
}

module.exports = {
  notifyTaskAssigned,
  notifyMeetingInvite,
};
