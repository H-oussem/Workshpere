const prisma = require('../utils/prisma');
const {
  sendTaskAssignedEmail,
  sendMeetingInviteEmail,
  sendMissedCallEmail,
} = require('./email.service');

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

async function notifyCallMissed(io, { calleeId, callerId, callLogId }) {
  if (!io || !calleeId || !callerId) return;

  const callee = await prisma.user.findFirst({
    where: { id: Number(calleeId), isActive: true, deletedAt: null },
    select: {
      id: true,
      name: true,
      email: true,
      prefCallMissed: true,
    },
  });

  const caller = await prisma.user.findFirst({
    where: { id: Number(callerId), isActive: true, deletedAt: null },
    select: { id: true, name: true },
  });

  if (!callee || !caller || !callee.prefCallMissed) return;

  const payload = {
    type: 'CALL_MISSED',
    callerId: caller.id,
    callerName: caller.name,
    callLogId: callLogId ?? null,
    createdAt: new Date().toISOString(),
  };

  io.to(`user:${callee.id}`).emit('notification_receive', payload);

  const room = io.sockets.adapter.rooms.get(`user:${callee.id}`);
  const isOnline = room && room.size > 0;

  if (!isOnline) {
    await sendMissedCallEmail({
      to: callee.email,
      calleeName: callee.name,
      callerName: caller.name,
    });
  }
}

module.exports = {
  notifyTaskAssigned,
  notifyMeetingInvite,
  notifyCallMissed,
};
