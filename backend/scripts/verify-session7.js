require('dotenv').config();

const calendarService = require('../src/services/calendar.service');
const prisma = require('../src/utils/prisma');

const RANGE_START = '2026-06-10T00:00:00.000Z';
const RANGE_END = '2026-06-20T00:00:00.000Z';
const TEST_PREFIX = '[S7TEST]';

function createMockIo() {
  const emissions = [];
  return {
    emissions,
    to: (room) => ({
      emit: (event, payload) => {
        emissions.push({ room, event, payload });
      },
    }),
    sockets: {
      adapter: {
        rooms: new Map(),
      },
    },
  };
}

async function expectStatus(fn, status) {
  try {
    await fn();
    return false;
  } catch (err) {
    return err.status === status;
  }
}

async function cleanupTestEvents() {
  const events = await prisma.calendarEvent.findMany({
    where: { title: { startsWith: TEST_PREFIX } },
    select: { id: true },
  });
  const ids = events.map((event) => event.id);
  if (ids.length === 0) return;
  await prisma.eventParticipant.deleteMany({ where: { eventId: { in: ids } } });
  await prisma.calendarEvent.deleteMany({ where: { id: { in: ids } } });
}

async function createTestEvent(data) {
  return prisma.calendarEvent.create({
    data: {
      title: `${TEST_PREFIX} ${data.title}`,
      type: data.type,
      startTime: data.startTime,
      endTime: data.endTime ?? null,
      createdBy: data.createdBy,
      taskId: data.taskId ?? null,
      participants: data.participantIds?.length
        ? { create: data.participantIds.map((userId) => ({ userId })) }
        : undefined,
    },
    include: { participants: true },
  });
}

async function main() {
  const checks = [];

  await cleanupTestEvents();

  const admin = await prisma.user.findFirst({
    where: { email: 'houssem@worksphere.com', isActive: true, deletedAt: null },
  });
  const employee = await prisma.user.findFirst({
    where: { email: 'khalil@worksphere.com', isActive: true, deletedAt: null },
  });
  const otherEmployee = await prisma.user.findFirst({
    where: { email: 'hassib@worksphere.com', isActive: true, deletedAt: null },
  });

  let manager = await prisma.user.findFirst({
    where: { email: 'nahed@worksphere.com', isActive: true, deletedAt: null },
  });

  if (manager && manager.role !== 'MANAGER') {
    manager = await prisma.user.update({
      where: { id: manager.id },
      data: { role: 'MANAGER' },
    });
  }

  checks.push(['Test users exist', !!(admin && employee && otherEmployee && manager)]);

  const deadlineEvent = await createTestEvent({
    title: 'Assignee deadline',
    type: 'DEADLINE',
    startTime: new Date('2026-06-12T10:00:00.000Z'),
    endTime: new Date('2026-06-12T10:00:00.000Z'),
    createdBy: admin.id,
    participantIds: [employee.id],
  });

  const assigneeEvents = await calendarService.listEventsInRange(
    employee.id,
    employee.role,
    RANGE_START,
    RANGE_END
  );
  const otherEvents = await calendarService.listEventsInRange(
    otherEmployee.id,
    otherEmployee.role,
    RANGE_START,
    RANGE_END
  );
  const adminDeadlineEvents = await calendarService.listEventsInRange(
    admin.id,
    admin.role,
    RANGE_START,
    RANGE_END
  );

  checks.push([
    'DEADLINE visible to assignee only',
    assigneeEvents.some((event) => event.id === deadlineEvent.id) &&
      !otherEvents.some((event) => event.id === deadlineEvent.id) &&
      !adminDeadlineEvents.some((event) => event.id === deadlineEvent.id),
  ]);

  const meetingForEmployee = await createTestEvent({
    title: 'Employee meeting',
    type: 'MEETING',
    startTime: new Date('2026-06-11T14:00:00.000Z'),
    endTime: new Date('2026-06-11T15:00:00.000Z'),
    createdBy: admin.id,
    participantIds: [employee.id],
  });

  const meetingHiddenFromEmployee = await createTestEvent({
    title: 'Other meeting',
    type: 'MEETING',
    startTime: new Date('2026-06-13T14:00:00.000Z'),
    endTime: new Date('2026-06-13T15:00:00.000Z'),
    createdBy: admin.id,
    participantIds: [otherEmployee.id],
  });

  const adminMeetings = await calendarService.listEventsInRange(
    admin.id,
    admin.role,
    RANGE_START,
    RANGE_END
  );
  checks.push([
    'ADMIN sees all MEETING in range',
    adminMeetings.some((event) => event.id === meetingForEmployee.id) &&
      adminMeetings.some((event) => event.id === meetingHiddenFromEmployee.id),
  ]);

  const employeeMeetings = await calendarService.listEventsInRange(
    employee.id,
    employee.role,
    RANGE_START,
    RANGE_END
  );
  checks.push([
    'EMPLOYEE excludes meetings not part of',
    employeeMeetings.some((event) => event.id === meetingForEmployee.id) &&
      !employeeMeetings.some((event) => event.id === meetingHiddenFromEmployee.id),
  ]);

  checks.push([
    'EMPLOYEE create MEETING throws 403',
    await expectStatus(
      () =>
        calendarService.createEvent(
          employee.id,
          employee.role,
          {
            title: `${TEST_PREFIX} forbidden meeting`,
            type: 'MEETING',
            startTime: '2026-06-14T10:00:00.000Z',
            endTime: '2026-06-14T11:00:00.000Z',
            participantIds: [otherEmployee.id],
          },
          null
        ),
      403
    ),
  ]);

  checks.push([
    'EMPLOYEE create COMPANY_EVENT throws 403',
    await expectStatus(
      () =>
        calendarService.createEvent(
          employee.id,
          employee.role,
          {
            title: `${TEST_PREFIX} forbidden company event`,
            type: 'COMPANY_EVENT',
            startTime: '2026-06-14T12:00:00.000Z',
            endTime: '2026-06-14T13:00:00.000Z',
          },
          null
        ),
      403
    ),
  ]);

  const mockIo = createMockIo();
  let managerMeeting;
  try {
    managerMeeting = await calendarService.createEvent(
      manager.id,
      manager.role,
      {
        title: `${TEST_PREFIX} Manager meeting`,
        type: 'MEETING',
        startTime: '2026-06-15T10:00:00.000Z',
        endTime: '2026-06-15T11:00:00.000Z',
        participantIds: [employee.id],
      },
      mockIo
    );
  } catch (err) {
    managerMeeting = null;
  }

  checks.push([
    'MANAGER creates MEETING succeeds; mock io tracks notification_receive',
    !!managerMeeting?.id &&
      mockIo.emissions.some(
        (entry) =>
          entry.event === 'notification_receive' &&
          entry.payload?.type === 'MEETING_INVITE' &&
          entry.payload?.eventId === managerMeeting.id
      ),
  ]);

  const patchTarget = await createTestEvent({
    title: 'Patch participants',
    type: 'MEETING',
    startTime: new Date('2026-06-16T10:00:00.000Z'),
    endTime: new Date('2026-06-16T11:00:00.000Z'),
    createdBy: admin.id,
    participantIds: [employee.id, otherEmployee.id],
  });

  const untouched = await calendarService.updateEvent(
    patchTarget.id,
    admin.id,
    admin.role,
    { title: `${TEST_PREFIX} Patch participants updated` },
    null
  );
  checks.push([
    'PATCH without participantIds leaves participants',
    untouched.participants.length === 2 &&
      untouched.participants.some((participant) => participant.userId === employee.id) &&
      untouched.participants.some((participant) => participant.userId === otherEmployee.id),
  ]);

  const cleared = await calendarService.updateEvent(
    patchTarget.id,
    admin.id,
    admin.role,
    { participantIds: [] },
    null
  );
  checks.push([
    'PATCH with [] clears participants',
    cleared.participants.length === 0,
  ]);

  let taskLinked = await prisma.calendarEvent.findFirst({
    where: { taskId: { not: null }, deletedAt: null, type: 'DEADLINE' },
    select: { id: true, taskId: true },
  });

  if (!taskLinked) {
    const project = await prisma.project.findFirst({
      where: { deletedAt: null },
      select: { id: true },
    });
    if (project) {
      const task = await prisma.task.create({
        data: {
          title: `${TEST_PREFIX} temp task`,
          projectId: project.id,
          status: 'TODO',
          position: 9999,
        },
      });
      const created = await createTestEvent({
        title: 'Task-linked deadline',
        type: 'DEADLINE',
        startTime: new Date('2026-06-17T10:00:00.000Z'),
        endTime: new Date('2026-06-17T10:00:00.000Z'),
        createdBy: admin.id,
        participantIds: [employee.id],
        taskId: task.id,
      });
      taskLinked = { id: created.id, taskId: task.id };
    }
  }

  checks.push([
    'PATCH on task-linked DEADLINE throws 403',
    taskLinked?.id
      ? await expectStatus(
          () => calendarService.updateEvent(taskLinked.id, admin.id, admin.role, { title: 'nope' }, null),
          403
        )
      : false,
  ]);

  const openEndedBeforeRange = await createTestEvent({
    title: 'Open-ended before range',
    type: 'COMPANY_EVENT',
    startTime: new Date('2026-06-05T10:00:00.000Z'),
    endTime: null,
    createdBy: admin.id,
  });

  const openEndedInRange = await createTestEvent({
    title: 'Open-ended in range',
    type: 'COMPANY_EVENT',
    startTime: new Date('2026-06-15T10:00:00.000Z'),
    endTime: null,
    createdBy: admin.id,
  });

  const rangeEvents = await calendarService.listEventsInRange(
    admin.id,
    admin.role,
    RANGE_START,
    RANGE_END
  );
  checks.push([
    'Open-ended event before range excluded',
    !rangeEvents.some((event) => event.id === openEndedBeforeRange.id) &&
      rangeEvents.some((event) => event.id === openEndedInRange.id),
  ]);

  console.log('\nSession 7 automated checks:\n');
  let failed = 0;
  for (const [name, pass] of checks) {
    console.log(`${pass ? 'PASS' : 'FAIL'} — ${name}`);
    if (!pass) failed += 1;
  }

  await cleanupTestEvents();
  await prisma.$disconnect();

  if (failed > 0) {
    console.log(`\n${failed} check(s) failed.`);
    process.exit(1);
  }

  console.log('\nAll automated checks passed.');
}

main().catch(async (err) => {
  console.error('Automated test error:', err.message);
  await cleanupTestEvents().catch(() => {});
  await prisma.$disconnect();
  process.exit(1);
});
