const prisma = require('../utils/prisma');
const { queueBatchedEmail } = require('../utils/emailBatcher');
const { deliverNotification } = require('./notificationsInbox.service');
const {
  sendTaskAssignedEmail,
  sendMeetingInviteEmail,
  sendMissedCallEmail,
} = require('./email.service');

function isUserOnline(io, userId) {
  const room = io.sockets.adapter.rooms.get(`user:${userId}`);
  return Boolean(room && room.size > 0);
}

async function notifyTaskAssigned(io, { assigneeId, task, project, actor, workspaceId }) {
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
    taskId: task.id,
    projectId: project.id,
    title: task.title,
    projectName: project.name,
    actorName: actor.name,
  };

  await deliverNotification(io, assignee.id, workspaceId, { type: 'TASK_ASSIGNED', payload });

  if (!isUserOnline(io, assignee.id)) {
    await sendTaskAssignedEmail({
      to: assignee.email,
      assigneeName: assignee.name,
      taskTitle: task.title,
      projectName: project.name,
      actorName: actor.name,
    });
  }
}

async function notifyMeetingInvite(io, { participantIds, event, actor, workspaceId }) {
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
    };

    await deliverNotification(io, participant.id, workspaceId, { type: 'MEETING_INVITE', payload });

    if (!isUserOnline(io, participant.id)) {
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

async function notifyCallMissed(io, { calleeId, callerId, callLogId, workspaceId }) {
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
    callerId: caller.id,
    callerName: caller.name,
    callLogId: callLogId ?? null,
  };

  await deliverNotification(io, callee.id, workspaceId, { type: 'CALL_MISSED', payload });

  if (!isUserOnline(io, callee.id)) {
    await sendMissedCallEmail({
      to: callee.email,
      calleeName: callee.name,
      callerName: caller.name,
    });
  }
}

async function notifyCallDeclined(io, { callerId, calleeId, callLogId, workspaceId }) {
  if (!io || !callerId || !calleeId) return;

  const caller = await prisma.user.findFirst({
    where: { id: Number(callerId), isActive: true, deletedAt: null },
    select: {
      id: true,
      prefCallMissed: true,
    },
  });

  const callee = await prisma.user.findFirst({
    where: { id: Number(calleeId), isActive: true, deletedAt: null },
    select: { id: true, name: true },
  });

  if (!caller || !callee || !caller.prefCallMissed) return;

  const payload = {
    calleeId: callee.id,
    calleeName: callee.name,
    callLogId: callLogId ?? null,
  };

  await deliverNotification(io, caller.id, workspaceId, { type: 'CALL_DECLINED', payload });
}

async function notifyAnnouncement(io, { channelId, message, actor, recipients, workspaceId }) {
  if (!io || !recipients?.length) return;

  for (const recipient of recipients) {
    const payload = {
      channelId: Number(channelId),
      messageId: message.id,
      title: message.content?.slice(0, 80) || 'Company announcement',
      actorName: actor.name,
    };

    await deliverNotification(io, recipient.id, workspaceId, { type: 'ANNOUNCEMENT', payload });

    if (!isUserOnline(io, recipient.id)) {
      queueBatchedEmail({
        userId: recipient.id,
        eventType: 'ANNOUNCEMENT',
        to: recipient.email,
        name: recipient.name,
        eventPayload: {
          title: payload.title,
          actorName: actor.name,
          messageId: message.id,
        },
      });
    }
  }
}

async function fetchAnnouncementRecipients(senderId, workspaceId) {
  const memberships = await prisma.workspaceMember.findMany({
    where: {
      workspaceId: Number(workspaceId),
      status: 'ACTIVE',
      userId: { not: Number(senderId) },
      user: { isActive: true, deletedAt: null, prefAnnouncement: true },
    },
    select: {
      user: { select: { id: true, name: true, email: true, prefAnnouncement: true } },
    },
  });
  return memberships.map((m) => m.user);
}

async function notifyChatMention(io, {
  channelId,
  channelName,
  message,
  mentionedUserIds,
  actor,
  members,
  workspaceId,
}) {
  if (!io || !mentionedUserIds?.length) return;

  const memberByUserId = new Map(
    (members || [])
      .filter((m) => m.user)
      .map((m) => [Number(m.userId), m.user])
  );

  for (const userId of mentionedUserIds) {
    const user = memberByUserId.get(Number(userId));
    if (!user || !user.prefChatMention || !user.isActive || user.deletedAt) continue;

    const payload = {
      channelId: Number(channelId),
      messageId: message.id,
      channelName,
      preview: message.content?.slice(0, 80) || '',
      actorName: actor.name,
    };

    await deliverNotification(io, user.id, workspaceId, { type: 'CHAT_MENTION', payload });

    if (!isUserOnline(io, user.id)) {
      queueBatchedEmail({
        userId: user.id,
        eventType: 'CHAT_MENTION',
        to: user.email,
        name: user.name,
        eventPayload: {
          channelName,
          preview: payload.preview,
          actorName: actor.name,
          messageId: message.id,
        },
      });
    }
  }
}

async function notifyDirectMessage(io, { channelId, message, actor, recipient, workspaceId }) {
  if (!io || !recipient || !recipient.prefDirectMessage || !recipient.isActive || recipient.deletedAt) return;

  const preview =
    message.content?.trim().slice(0, 80) || (message.attachments?.length ? 'Sent an attachment' : '');

  const payload = {
    channelId: Number(channelId),
    messageId: message.id,
    preview,
    actorName: actor.name,
  };

  await deliverNotification(io, recipient.id, workspaceId, { type: 'DIRECT_MESSAGE', payload });

  if (!isUserOnline(io, recipient.id)) {
    queueBatchedEmail({
      userId: recipient.id,
      eventType: 'DIRECT_MESSAGE',
      to: recipient.email,
      name: recipient.name,
      eventPayload: {
        actorName: actor.name,
        preview,
      },
    });
  }
}

module.exports = {
  notifyTaskAssigned,
  notifyMeetingInvite,
  notifyCallMissed,
  notifyCallDeclined,
  notifyAnnouncement,
  notifyChatMention,
  notifyDirectMessage,
  fetchAnnouncementRecipients,
};
