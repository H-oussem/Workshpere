const prisma = require('../utils/prisma');
const { EVENT_SELECT } = require('../utils/eventSelect');
const { buildIcsCalendar } = require('../utils/icalExport');
const { notifyMeetingInvite } = require('./notification.service');

function isAdminOrManager(role) {
  return role === 'ADMIN' || role === 'MANAGER';
}

function buildRangeFilter(startDate, endDate) {
  return {
    startTime: { lt: endDate },
    OR: [
      { endTime: { gte: startDate } },
      { AND: [{ endTime: null }, { startTime: { gte: startDate } }] },
    ],
  };
}

function buildStartsInRangeFilter(startDate, endDate) {
  return {
    startTime: {
      gte: startDate,
      lte: endDate,
    },
  };
}

function buildVisibilityFilter(userId, role) {
  const uid = Number(userId);
  const conditions = [{ type: 'COMPANY_EVENT' }];

  if (isAdminOrManager(role)) {
    conditions.push({ type: 'MEETING' });
  } else {
    conditions.push({
      type: 'MEETING',
      OR: [
        { createdBy: uid },
        { participants: { some: { userId: uid } } },
      ],
    });
  }

  conditions.push({
    type: 'DEADLINE',
    participants: { some: { userId: uid } },
  });

  return { OR: conditions };
}

function canViewEvent(event, userId, role) {
  if (event.type === 'COMPANY_EVENT') return true;
  if (event.type === 'MEETING') {
    if (isAdminOrManager(role)) return true;
    const uid = Number(userId);
    return (
      event.createdBy === uid ||
      event.participants.some((participant) => participant.userId === uid)
    );
  }
  if (event.type === 'DEADLINE') {
    const uid = Number(userId);
    return event.participants.some((participant) => participant.userId === uid);
  }
  return false;
}

async function listEventsInRange(userId, role, start, end, workspaceId, { matchStart = false } = {}) {
  const startDate = new Date(start);
  const endDate = new Date(end);

  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    const error = new Error('Invalid start or end date');
    error.status = 400;
    throw error;
  }

  const rangeFilter = matchStart
    ? buildStartsInRangeFilter(startDate, endDate)
    : buildRangeFilter(startDate, endDate);

  return prisma.calendarEvent.findMany({
    where: {
      deletedAt: null,
      workspaceId: Number(workspaceId),
      AND: [rangeFilter, buildVisibilityFilter(userId, role)],
    },
    select: EVENT_SELECT,
    orderBy: { startTime: 'asc' },
  });
}

async function getEventById(eventId, userId, role, workspaceId) {
  const event = await prisma.calendarEvent.findFirst({
    where: { id: eventId, deletedAt: null, workspaceId: Number(workspaceId) },
    select: EVENT_SELECT,
  });

  if (!event) {
    const error = new Error('Event not found or has been deleted');
    error.status = 404;
    throw error;
  }

  if (!canViewEvent(event, userId, role)) {
    const error = new Error('Forbidden');
    error.status = 403;
    throw error;
  }

  return event;
}

async function assertParticipantsExist(participantIds, workspaceId) {
  if (!participantIds?.length) return;

  const ids = [...new Set(participantIds.map((id) => Number(id)).filter((id) => id > 0))];
  const members = await prisma.workspaceMember.findMany({
    where: {
      workspaceId: Number(workspaceId),
      userId: { in: ids },
      status: 'ACTIVE',
      user: { isActive: true, deletedAt: null },
    },
    select: { userId: true },
  });

  if (members.length !== ids.length) {
    const error = new Error('One or more participants are invalid');
    error.status = 400;
    throw error;
  }
}

async function createEvent(userId, role, { title, type, startTime, endTime, participantIds = [] }, io, workspaceId) {
  if ((type === 'MEETING' || type === 'COMPANY_EVENT') && !isAdminOrManager(role)) {
    const error = new Error('Forbidden');
    error.status = 403;
    throw error;
  }

  if (!['MEETING', 'COMPANY_EVENT'].includes(type)) {
    const error = new Error('Invalid event type');
    error.status = 400;
    throw error;
  }

  if (type === 'MEETING' && (!Array.isArray(participantIds) || participantIds.length < 1)) {
    const error = new Error('MEETING events require at least one participant');
    error.status = 400;
    throw error;
  }

  const uniqueParticipantIds = [
    ...new Set(participantIds.map((id) => Number(id)).filter((id) => id > 0)),
  ];
  await assertParticipantsExist(uniqueParticipantIds, workspaceId);

  const actor = await prisma.user.findFirst({
    where: { id: userId, isActive: true, deletedAt: null },
    select: { id: true, name: true },
  });

  if (!actor) {
    const error = new Error('User not found');
    error.status = 404;
    throw error;
  }

  const event = await prisma.$transaction(async (tx) => {
    return tx.calendarEvent.create({
      data: {
        workspaceId,
        title: title.trim(),
        type,
        startTime: new Date(startTime),
        endTime: endTime ? new Date(endTime) : null,
        createdBy: userId,
        participants: uniqueParticipantIds.length
          ? { create: uniqueParticipantIds.map((pid) => ({ userId: pid })) }
          : undefined,
      },
      select: EVENT_SELECT,
    });
  });

  if (type === 'MEETING' && io) {
    const notifyIds = uniqueParticipantIds.filter((id) => id !== Number(userId));
    await notifyMeetingInvite(io, {
      participantIds: notifyIds,
      event,
      actor,
      workspaceId,
    });
  }

  return event;
}

async function updateEvent(eventId, userId, role, body, io, workspaceId) {
  const existing = await prisma.calendarEvent.findFirst({
    where: { id: eventId, deletedAt: null, workspaceId: Number(workspaceId) },
    include: { participants: { select: { userId: true } } },
  });

  if (!existing) {
    const error = new Error('Event not found or has been deleted');
    error.status = 404;
    throw error;
  }

  if (existing.taskId) {
    const error = new Error('Task-linked calendar events cannot be modified via this API');
    error.status = 403;
    throw error;
  }

  const uid = Number(userId);
  if (existing.createdBy !== uid && role !== 'ADMIN') {
    const error = new Error('Forbidden');
    error.status = 403;
    throw error;
  }

  const { title, startTime, endTime } = body;
  const hasParticipantIds = Object.prototype.hasOwnProperty.call(body, 'participantIds');
  const updateData = {};

  if (title !== undefined) updateData.title = title.trim();
  if (startTime !== undefined) updateData.startTime = new Date(startTime);
  if (endTime !== undefined) updateData.endTime = endTime ? new Date(endTime) : null;

  let newParticipantIds = null;
  if (hasParticipantIds) {
    const participantIds = body.participantIds;
    const uniqueParticipantIds = [
      ...new Set((participantIds || []).map((id) => Number(id)).filter((id) => id > 0)),
    ];
    await assertParticipantsExist(uniqueParticipantIds, workspaceId);
    newParticipantIds = uniqueParticipantIds;
  }

  const actor = await prisma.user.findFirst({
    where: { id: userId, isActive: true, deletedAt: null },
    select: { id: true, name: true },
  });

  const oldParticipantIds = existing.participants.map((participant) => participant.userId);

  const event = await prisma.$transaction(async (tx) => {
    if (newParticipantIds !== null) {
      await tx.eventParticipant.deleteMany({ where: { eventId } });
      if (newParticipantIds.length > 0) {
        await tx.eventParticipant.createMany({
          data: newParticipantIds.map((pid) => ({ eventId, userId: pid })),
        });
      }
    }

    return tx.calendarEvent.update({
      where: { id: eventId },
      data: updateData,
      select: EVENT_SELECT,
    });
  });

  if (existing.type === 'MEETING' && newParticipantIds !== null && io) {
    const oldSet = new Set(oldParticipantIds);
    const addedIds = newParticipantIds.filter((id) => !oldSet.has(id) && id !== uid);
    if (addedIds.length > 0) {
      await notifyMeetingInvite(io, {
        participantIds: addedIds,
        event,
        actor,
        workspaceId,
      });
    }
  }

  return event;
}

async function deleteEvent(eventId, userId, role, workspaceId) {
  const existing = await prisma.calendarEvent.findFirst({
    where: { id: eventId, deletedAt: null, workspaceId: Number(workspaceId) },
    select: { id: true, createdBy: true, taskId: true },
  });

  if (!existing) {
    const error = new Error('Event not found or has been deleted');
    error.status = 404;
    throw error;
  }

  if (existing.taskId) {
    const error = new Error('Task-linked calendar events cannot be modified via this API');
    error.status = 403;
    throw error;
  }

  const uid = Number(userId);
  if (existing.createdBy !== uid && role !== 'ADMIN') {
    const error = new Error('Forbidden');
    error.status = 403;
    throw error;
  }

  await prisma.calendarEvent.update({
    where: { id: eventId },
    data: { deletedAt: new Date() },
  });

  return { deleted: true };
}

async function exportEventsToIcs(userId, role, start, end, workspaceId) {
  const events = await listEventsInRange(userId, role, start, end, workspaceId);
  return buildIcsCalendar(events, { calendarName: 'CentraSpace' });
}

module.exports = {
  listEventsInRange,
  getEventById,
  createEvent,
  updateEvent,
  deleteEvent,
  exportEventsToIcs,
};
