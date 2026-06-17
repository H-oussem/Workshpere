/**
 * Session 8 — Company Calendar Frontend verification
 * Maps to the manual test checklist (API + data-contract checks).
 * UI rendering (chip colors, week grid layout) verified via static assertions.
 */
require('dotenv').config();

const prisma = require('../src/utils/prisma');
const calendarService = require('../src/services/calendar.service');

const BASE = process.env.API_BASE || 'http://localhost:3001';
const PASSWORD = 'password123';
const TEST_PREFIX = '[S8TEST]';

const USERS = {
  admin: 'houssem@worksphere.com',
  manager: 'nahed@worksphere.com',
  employee: 'khalil@worksphere.com',
  other: 'hassib@worksphere.com',
};

function parseSetCookie(headers) {
  const raw = typeof headers.getSetCookie === 'function'
    ? headers.getSetCookie()
    : [headers.get('set-cookie')].filter(Boolean);
  return raw
    .map((entry) => String(entry).split(';')[0])
    .filter(Boolean)
    .join('; ');
}

class ApiClient {
  constructor() {
    this.cookie = '';
  }

  async login(email) {
    const res = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: PASSWORD }),
    });
    const next = parseSetCookie(res.headers);
    if (next) this.cookie = next;
    const data = await res.json();
    if (!res.ok) throw new Error(`Login failed for ${email}: ${data.error}`);
    return data.data.user;
  }

  async request(method, path, body) {
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Cookie: this.cookie,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const next = parseSetCookie(res.headers);
    if (next) this.cookie = next;
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    return { status: res.status, data };
  }
}

async function cleanupTestEvents() {
  const events = await prisma.calendarEvent.findMany({
    where: { title: { startsWith: TEST_PREFIX } },
    select: { id: true, taskId: true },
  });
  const ids = events.map((e) => e.id);
  const taskIds = events.map((e) => e.taskId).filter(Boolean);
  if (ids.length) {
    await prisma.eventParticipant.deleteMany({ where: { eventId: { in: ids } } });
    await prisma.calendarEvent.deleteMany({ where: { id: { in: ids } } });
  }
  if (taskIds.length) {
    await prisma.task.deleteMany({ where: { id: { in: taskIds } } });
  }
}

function monthRangeIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const first = new Date(y, m, 1);
  const day = first.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  const gridStart = new Date(y, m, 1);
  gridStart.setDate(gridStart.getDate() + diff);
  const gridEnd = new Date(gridStart);
  gridEnd.setDate(gridStart.getDate() + 41);
  gridEnd.setHours(23, 59, 59, 999);
  return { start: gridStart.toISOString(), end: gridEnd.toISOString() };
}

function weekRangeIso() {
  const now = new Date();
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  const weekStart = d;
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 6);
  weekEnd.setHours(23, 59, 59, 999);
  return { start: weekStart.toISOString(), end: weekEnd.toISOString() };
}

async function main() {
  const checks = [];
  const created = { eventIds: [], taskId: null };

  await cleanupTestEvents();

  // --- Static UI contract checks (Ledger §5.5) ---
  const fs = require('fs');
  const path = require('path');
  const eventDisplaySrc = fs.readFileSync(
    path.join(__dirname, '../../frontend/src/utils/eventDisplay.js'),
    'utf8'
  );
  const chipSrc = fs.readFileSync(
    path.join(__dirname, '../../frontend/src/components/calendar/CalendarEventChip.jsx'),
    'utf8'
  );
  const weekGridSrc = fs.readFileSync(
    path.join(__dirname, '../../frontend/src/components/calendar/CalendarWeekGrid.jsx'),
    'utf8'
  );
  const topBarSrc = fs.readFileSync(
    path.join(__dirname, '../../frontend/src/components/layout/TopUtilityBar.jsx'),
    'utf8'
  );
  const detailModalSrc = fs.readFileSync(
    path.join(__dirname, '../../frontend/src/components/calendar/EventDetailModal.jsx'),
    'utf8'
  );

  checks.push([
    '1–2 Week view: grid-cols-[64px_repeat(7,1fr)] + 24-hour axis',
    weekGridSrc.includes('grid-cols-[64px_repeat(7,1fr)]') &&
      weekGridSrc.includes('Array.from({ length: 24 }') &&
      weekGridSrc.includes("padStart(2, '0')}:00"),
  ]);

  checks.push([
    '3 DEADLINE chip: semantic-warning + TASK badge (not status-busy/remote)',
    eventDisplaySrc.includes('bg-semantic-warning/10 border-l-2 border-semantic-warning') &&
      chipSrc.includes('TASK') &&
      !eventDisplaySrc.includes('status-busy') &&
      !eventDisplaySrc.includes('status-remote'),
  ]);

  checks.push([
    '3 MEETING chip: accent-warm left border',
    eventDisplaySrc.includes('bg-accent-warm/10 border-l-2 border-accent-warm'),
  ]);

  checks.push([
    '3 COMPANY_EVENT chip: stone-600 left border',
    eventDisplaySrc.includes('bg-stone-100 border-l-2 border-stone-600'),
  ]);

  checks.push([
    '5 datetime-local helpers present in eventDisplay',
    eventDisplaySrc.includes('toLocalInputString') &&
      eventDisplaySrc.includes('toUTCISOString'),
  ]);

  checks.push([
    '7 Edit cancel: editDraft isolated (no store mutation in modal)',
    detailModalSrc.includes('editDraft') &&
      detailModalSrc.includes('cloneEventForEdit') &&
      detailModalSrc.includes('setEditDraft(null)'),
  ]);

  checks.push([
    '6 PATCH safety: participantIds only when hasParticipantChanges',
    detailModalSrc.includes('hasParticipantChanges') &&
      detailModalSrc.includes('if (hasParticipantChanges)'),
  ]);

  checks.push([
    '8 DEADLINE deep-link: Open in Project → activeTask query',
    detailModalSrc.includes('activeTask=') &&
      detailModalSrc.includes('Open in Project'),
  ]);

  checks.push([
    '10 Role gate: TopUtilityBar uses canManageCalendarEvents on /calendar',
    topBarSrc.includes('canManageCalendarEvents') &&
      topBarSrc.includes("startsWith('/calendar')"),
  ]);

  // --- Live API checks ---
  const admin = new ApiClient();
  const manager = new ApiClient();
  const employee = new ApiClient();

  const adminUser = await admin.login(USERS.admin);
  const managerUser = await manager.login(USERS.manager);
  const employeeUser = await employee.login(USERS.employee);

  checks.push(['Auth: admin/manager/employee login', !!(adminUser && managerUser && employeeUser)]);

  const monthRange = monthRangeIso();
  const weekRange = weekRangeIso();

  const monthRes = await admin.request(
    'GET',
    `/api/calendar/events?start=${encodeURIComponent(monthRange.start)}&end=${encodeURIComponent(monthRange.end)}`
  );
  const weekRes = await admin.request(
    'GET',
    `/api/calendar/events?start=${encodeURIComponent(weekRange.start)}&end=${encodeURIComponent(weekRange.end)}`
  );

  checks.push([
    '1–2 Month + Week ranges: GET /api/calendar/events returns events array',
    monthRes.status === 200 &&
      Array.isArray(monthRes.data?.data?.events) &&
      weekRes.status === 200 &&
      Array.isArray(weekRes.data?.data?.events),
  ]);

  // Create meeting with specific local-friendly times
  const startTime = new Date();
  startTime.setDate(startTime.getDate() + 1);
  startTime.setHours(14, 30, 0, 0);
  const endTime = new Date(startTime);
  endTime.setHours(15, 30, 0, 0);

  const createRes = await manager.request('POST', '/api/calendar/events', {
    title: `${TEST_PREFIX} Manager meeting`,
    type: 'MEETING',
    startTime: startTime.toISOString(),
    endTime: endTime.toISOString(),
    participantIds: [employeeUser.id],
  });

  const createdEvent = createRes.data?.data?.event;
  if (createdEvent?.id) created.eventIds.push(createdEvent.id);

  checks.push([
    '4 Create meeting (MANAGER): 201 + round-trip startTime',
    createRes.status === 201 &&
      createdEvent?.startTime &&
      new Date(createdEvent.startTime).getTime() === startTime.getTime(),
  ]);

  // Title-only PATCH (simulates frontend omitting participantIds)
  if (createdEvent?.id) {
    const beforeParticipants = createdEvent.participants?.length ?? 0;
    const patchRes = await manager.request('PATCH', `/api/calendar/events/${createdEvent.id}`, {
      title: `${TEST_PREFIX} Manager meeting updated`,
    });
    const patched = patchRes.data?.data?.event;
    checks.push([
      '6 Edit title only: PATCH without participantIds preserves participants',
      patchRes.status === 200 &&
        patched?.participants?.length === beforeParticipants &&
        patched?.participants?.some((p) => Number(p.userId) === Number(employeeUser.id)),
    ]);

    // Add participant via PATCH (simulates hasParticipantChanges=true)
    const other = await prisma.user.findFirst({
      where: { email: USERS.other, isActive: true, deletedAt: null },
    });
    if (other) {
      const addRes = await manager.request('PATCH', `/api/calendar/events/${createdEvent.id}`, {
        participantIds: [employeeUser.id, other.id],
      });
      const added = addRes.data?.data?.event;
      checks.push([
        '6 Edit participants: PATCH with participantIds updates list',
        addRes.status === 200 &&
          added?.participants?.length === 2 &&
          added.participants.some((p) => Number(p.userId) === Number(other.id)),
      ]);
    } else {
      checks.push(['6 Edit participants: PATCH with participantIds updates list', false]);
    }
  } else {
    checks.push(['6 Edit title only: PATCH without participantIds preserves participants', false]);
    checks.push(['6 Edit participants: PATCH with participantIds updates list', false]);
  }

  // EMPLOYEE cannot create
  const empCreate = await employee.request('POST', '/api/calendar/events', {
    title: `${TEST_PREFIX} forbidden`,
    type: 'COMPANY_EVENT',
    startTime: startTime.toISOString(),
    endTime: endTime.toISOString(),
  });
  checks.push(['10 EMPLOYEE create blocked (403)', empCreate.status === 403]);

  // DEADLINE with task.projectId in API response
  const project = await prisma.project.findFirst({
    where: { deletedAt: null },
    select: { id: true },
  });
  let deadlineEventId = null;
  if (project && employeeUser) {
    const task = await prisma.task.create({
      data: {
        title: `${TEST_PREFIX} deadline task`,
        projectId: project.id,
        assigneeId: employeeUser.id,
        status: 'TODO',
        position: 99999,
        deadline: startTime,
      },
    });
    created.taskId = task.id;

    const deadline = await prisma.calendarEvent.create({
      data: {
        title: `${TEST_PREFIX} Task deadline`,
        type: 'DEADLINE',
        startTime: startTime,
        endTime: startTime,
        createdBy: adminUser.id,
        taskId: task.id,
        participants: { create: [{ userId: employeeUser.id }] },
      },
    });
    deadlineEventId = deadline.id;
    created.eventIds.push(deadline.id);

    const empRange = await employee.request(
      'GET',
      `/api/calendar/events?start=${encodeURIComponent(monthRange.start)}&end=${encodeURIComponent(monthRange.end)}`
    );
    const deadlineRow = empRange.data?.data?.events?.find(
      (e) => Number(e.id) === Number(deadline.id)
    );
    checks.push([
      '8 DEADLINE API exposes task.projectId for deep-link',
      !!deadlineRow?.task?.projectId &&
        Number(deadlineRow.task.projectId) === Number(project.id),
    ]);
  } else {
    checks.push(['8 DEADLINE API exposes task.projectId for deep-link', false]);
  }

  // EMPLOYEE cannot PATCH DEADLINE
  if (deadlineEventId) {
    const dlPatch = await employee.request('PATCH', `/api/calendar/events/${deadlineEventId}`, {
      title: 'nope',
    });
    checks.push(['8 DEADLINE read-only: EMPLOYEE PATCH blocked', dlPatch.status === 403]);
  } else {
    checks.push(['8 DEADLINE read-only: EMPLOYEE PATCH blocked', false]);
  }

  // MANAGER can create COMPANY_EVENT
  const companyRes = await manager.request('POST', '/api/calendar/events', {
    title: `${TEST_PREFIX} Company all-hands`,
    type: 'COMPANY_EVENT',
    startTime: startTime.toISOString(),
    endTime: endTime.toISOString(),
  });
  if (companyRes.data?.data?.event?.id) {
    created.eventIds.push(companyRes.data.data.event.id);
  }
  checks.push(['10 MANAGER create COMPANY_EVENT succeeds', companyRes.status === 201]);

  console.log('\nSession 8 manual test checklist (automated):\n');
  let failed = 0;
  for (const [name, pass] of checks) {
    console.log(`${pass ? 'PASS' : 'FAIL'} — ${name}`);
    if (!pass) failed += 1;
  }

  // Cleanup
  if (created.eventIds.length) {
    await prisma.eventParticipant.deleteMany({
      where: { eventId: { in: created.eventIds } },
    });
    await prisma.calendarEvent.deleteMany({ where: { id: { in: created.eventIds } } });
  }
  if (created.taskId) {
    await prisma.task.deleteMany({ where: { id: created.taskId } });
  }
  await cleanupTestEvents();
  await prisma.$disconnect();

  console.log('\n--- Browser-only items (verify manually at http://localhost:5173/calendar) ---');
  console.log('• Toggle Week → hour axis + positioned event blocks visually');
  console.log('• Toggle Month → same events as chips');
  console.log('• Edit → Cancel → title changes discarded in UI');
  console.log('• DEADLINE detail → Open in Project → task drawer opens');
  console.log('• EMPLOYEE login → no + New Event button in top bar');

  if (failed > 0) {
    console.log(`\n${failed} check(s) failed.`);
    process.exit(1);
  }
  console.log('\nAll automated checklist items passed.');
}

main().catch(async (err) => {
  console.error('Session 8 verify error:', err.message);
  await cleanupTestEvents().catch(() => {});
  await prisma.$disconnect();
  process.exit(1);
});
