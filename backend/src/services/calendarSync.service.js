async function syncTaskDeadline(client, task, actorUserId) {
  try {
    if (!task?.id) return;

    const existing = await client.calendarEvent.findFirst({
      where: { taskId: task.id, deletedAt: null },
    });

    if (!task.deadline) {
      if (existing) {
        await client.calendarEvent.update({
          where: { id: existing.id },
          data: { deletedAt: new Date() },
        });
      }
      return;
    }

    const deadline = new Date(task.deadline);

    // Task doesn't carry workspaceId directly — derive it from its project
    // (Project.workspaceId), which is always set now that workspaces exist.
    const project = await client.project.findUnique({
      where: { id: task.projectId },
      select: { workspaceId: true },
    });
    if (!project) return;

    const eventData = {
      workspaceId: project.workspaceId,
      title: task.title,
      type: 'DEADLINE',
      startTime: deadline,
      endTime: deadline,
      createdBy: actorUserId,
      taskId: task.id,
      deletedAt: null,
    };

    let event;
    if (existing) {
      event = await client.calendarEvent.update({
        where: { id: existing.id },
        data: eventData,
      });
    } else {
      event = await client.calendarEvent.create({ data: eventData });
    }

    if (task.assigneeId) {
      await client.eventParticipant.deleteMany({ where: { eventId: event.id } });
      await client.eventParticipant.create({
        data: { eventId: event.id, userId: task.assigneeId },
      });
    } else {
      await client.eventParticipant.deleteMany({ where: { eventId: event.id } });
    }
  } catch (err) {
    console.error('[calendarSync] Deadline sync failed', { taskId: task?.id, err });
  }
}

async function softDeleteTaskCalendarEvent(client, taskId) {
  try {
    const existing = await client.calendarEvent.findFirst({
      where: { taskId, deletedAt: null },
    });
    if (existing) {
      await client.calendarEvent.update({
        where: { id: existing.id },
        data: { deletedAt: new Date() },
      });
    }
  } catch (err) {
    console.error('[calendarSync] Failed to soft-delete calendar event', { taskId, err });
  }
}

module.exports = {
  syncTaskDeadline,
  softDeleteTaskCalendarEvent,
};
