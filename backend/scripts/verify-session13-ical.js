/**
 * Session 13 — iCal calendar export verification
 */
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const prisma = require('../src/utils/prisma');
const {
  buildIcsCalendar,
  buildVevent,
  foldIcalLine,
  isAllDayDeadline,
  formatIcalUtc,
  MAX_LINE_BYTES,
} = require('../src/utils/icalExport');

const BASE = process.env.API_BASE || 'http://localhost:3001';
const PASSWORD = 'password123';
const TEST_PREFIX = '[S13TEST]';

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

  async request(method, urlPath, body) {
    const res = await fetch(`${BASE}${urlPath}`, {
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
    return { status: res.status, data, headers: res.headers };
  }

  async exportIcs(start, end) {
    const qs = new URLSearchParams({ start, end });
    const res = await fetch(`${BASE}/api/calendar/export.ics?${qs}`, {
      headers: { Cookie: this.cookie },
    });
    const next = parseSetCookie(res.headers);
    if (next) this.cookie = next;
    const contentType = res.headers.get('content-type') || '';
    const disposition = res.headers.get('content-disposition') || '';
    let body = '';
    try {
      body = await res.text();
    } catch {
      body = '';
    }
    let json = null;
    try {
      json = JSON.parse(body);
    } catch {
      json = null;
    }
    return { status: res.status, body, json, contentType, disposition };
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(`FAIL: ${message}`);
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

async function main() {
  const createdEventIds = [];

  try {
    // --- Unit tests (icalExport.js) ---
    const deadlineEvent = {
      id: 9001,
      title: 'Task due',
      type: 'DEADLINE',
      startTime: new Date('2026-06-15T00:00:00.000Z'),
      endTime: new Date('2026-06-15T00:00:00.000Z'),
      createdAt: new Date('2026-06-01T10:00:00.000Z'),
      updatedAt: new Date('2026-06-02T12:00:00.000Z'),
      task: { projectId: 42 },
    };

    assert(isAllDayDeadline(deadlineEvent), 'isAllDayDeadline true for synced DEADLINE');

    const meetingSameTime = {
      type: 'MEETING',
      startTime: new Date('2026-06-15T10:00:00.000Z'),
      endTime: new Date('2026-06-15T10:00:00.000Z'),
    };
    assert(!isAllDayDeadline(meetingSameTime), 'isAllDayDeadline false for MEETING');

    const openEnded = {
      id: 9002,
      title: 'Open ended',
      type: 'MEETING',
      startTime: new Date('2026-06-16T14:00:00.000Z'),
      endTime: null,
      createdAt: new Date('2026-06-01T10:00:00.000Z'),
      updatedAt: new Date('2026-06-01T10:00:00.000Z'),
    };
    const openVevent = buildVevent(openEnded);
    assert(openVevent.includes('DTEND:20260616T150000Z'), 'null endTime gets +1h DTEND');

    const allDayVevent = buildVevent(deadlineEvent);
    assert(allDayVevent.includes('DTSTART;VALUE=DATE:20260615'), 'all-day DTSTART uses VALUE=DATE');
    assert(allDayVevent.includes('DTEND;VALUE=DATE:20260616'), 'all-day DTEND is next day');

    const icsAccented = buildIcsCalendar([
      {
        id: 9003,
        title: 'Réunion équipe',
        type: 'COMPANY_EVENT',
        startTime: new Date('2026-06-17T09:00:00.000Z'),
        endTime: new Date('2026-06-17T10:00:00.000Z'),
        createdAt: new Date('2026-06-01T10:00:00.000Z'),
        updatedAt: new Date('2026-06-01T10:00:00.000Z'),
      },
    ]);
    assert(icsAccented.includes('Réunion'), 'non-ASCII title preserved');
    const folded = foldIcalLine(`SUMMARY:${'é'.repeat(80)}`);
  const foldedLines = folded.split('\r\n');
    for (const line of foldedLines) {
      assert(
        Buffer.byteLength(line, 'utf8') <= MAX_LINE_BYTES,
        'folded lines respect byte limit'
      );
    }

    const commaTitle = buildVevent({
      id: 9004,
      title: 'Meet, discuss; plan',
      type: 'MEETING',
      startTime: new Date('2026-06-18T09:00:00.000Z'),
      endTime: new Date('2026-06-18T10:00:00.000Z'),
      createdAt: new Date('2026-06-01T10:00:00.000Z'),
      updatedAt: new Date('2026-06-01T10:00:00.000Z'),
    });
    assert(commaTitle.includes('Meet\\, discuss\\; plan'), 'SUMMARY escapes comma and semicolon');

    const syncIcs = buildIcsCalendar([deadlineEvent]);
    assert(syncIcs.includes('CREATED:20260601T100000Z'), 'CREATED mapped from createdAt');
    assert(syncIcs.includes('LAST-MODIFIED:20260602T120000Z'), 'LAST-MODIFIED mapped from updatedAt');
    assert(syncIcs.includes('X-WR-CALNAME:WorkSphere'), 'X-WR-CALNAME present');
    assert(!syncIcs.includes('ATTENDEE:'), 'no ATTENDEE lines in v1');
    assert(syncIcs.includes('DTSTAMP:'), 'DTSTAMP present on VEVENT');

    const emptyIcs = buildIcsCalendar([]);
    assert(emptyIcs.includes('BEGIN:VCALENDAR'), 'empty buildIcsCalendar has VCALENDAR');
    assert(!emptyIcs.includes('BEGIN:VEVENT'), 'empty buildIcsCalendar has no VEVENT');

    console.log('PASS: icalExport unit tests');

    // --- Static frontend checks ---
    const calendarServiceSrc = fs.readFileSync(
      path.join(__dirname, '../../frontend/src/services/calendar.service.js'),
      'utf8'
    );
    const headerSrc = fs.readFileSync(
      path.join(__dirname, '../../frontend/src/components/calendar/CalendarHeader.jsx'),
      'utf8'
    );
    assert(
      calendarServiceSrc.includes('responseType: \'blob\'') &&
        calendarServiceSrc.includes('blob.text()'),
      'frontend export parses blob errors'
    );
    assert(headerSrc.includes('exportVisibleRange'), 'CalendarHeader has Export button');
    console.log('PASS: frontend static checks');

    // --- API integration ---
    const range = monthRangeIso();
    const noAuth = await fetch(
      `${BASE}/api/calendar/export.ics?start=${encodeURIComponent(range.start)}&end=${encodeURIComponent(range.end)}`
    );
    assert(noAuth.status === 401, 'unauthenticated export returns 401');

    const admin = new ApiClient();
    const adminUser = await admin.login(USERS.admin);
    const employee = new ApiClient();
    const employeeUser = await employee.login(USERS.employee);
    const manager = new ApiClient();
    await manager.login(USERS.manager);

    const missingEnd = await admin.exportIcs(range.start, '');
    assert(missingEnd.status === 400, 'missing end returns 400');

    const missingStart = await admin.exportIcs('', range.end);
    assert(missingStart.status === 400, 'missing start returns 400');

    const reversed = await admin.exportIcs(range.end, range.start);
    assert(reversed.status === 400, 'end before start returns 400');

    const exactly180Start = new Date('2026-01-01T00:00:00.000Z');
    const exactly180End = new Date(exactly180Start.getTime() + 180 * 24 * 60 * 60 * 1000);
    const atCap = await admin.exportIcs(
      exactly180Start.toISOString(),
      exactly180End.toISOString()
    );
    assert(atCap.status === 200, 'exactly 180-day range is allowed');

    const overRange = await admin.exportIcs('2000-01-01T00:00:00.000Z', '2099-01-01T00:00:00.000Z');
    assert(overRange.status === 400, 'range over 180 days returns 400');
    assert(
      overRange.json?.error?.includes('180 days'),
      'over-range error mentions 180 days'
    );

    const privateTitle = `${TEST_PREFIX} Private admin-only meeting`;
    const companyTitle = `${TEST_PREFIX} Company picnic`;
    const deadlineTitle = `${TEST_PREFIX} Employee deadline`;

    const privateMeeting = await admin.request('POST', '/api/calendar/events', {
      title: privateTitle,
      type: 'MEETING',
      startTime: new Date(Date.now() + 86400000).toISOString(),
      endTime: new Date(Date.now() + 90000000).toISOString(),
      participantIds: [adminUser.id],
    });
    assert(privateMeeting.status === 201, 'private meeting created');
    createdEventIds.push(privateMeeting.data.data.event.id);

    const companyEvent = await admin.request('POST', '/api/calendar/events', {
      title: companyTitle,
      type: 'COMPANY_EVENT',
      startTime: new Date(Date.now() + 172800000).toISOString(),
      endTime: new Date(Date.now() + 176400000).toISOString(),
    });
    assert(companyEvent.status === 201, 'company event created');
    createdEventIds.push(companyEvent.data.data.event.id);

    const deadlineEventRow = await prisma.calendarEvent.create({
      data: {
        title: deadlineTitle,
        type: 'DEADLINE',
        startTime: new Date(Date.now() + 259200000),
        endTime: new Date(Date.now() + 259200000),
        createdBy: adminUser.id,
        participants: { create: [{ userId: employeeUser.id }] },
      },
    });
    createdEventIds.push(deadlineEventRow.id);

    const adminExport = await admin.exportIcs(range.start, range.end);
    assert(adminExport.status === 200, 'admin export succeeds');
    assert(adminExport.contentType.includes('text/calendar'), 'content-type is text/calendar');
    assert(
      adminExport.disposition.includes('worksphere-calendar-'),
      'filename is date-stamped'
    );
    assert(adminExport.body.includes('BEGIN:VCALENDAR'), 'body has VCALENDAR');
    assert(adminExport.body.includes('END:VCALENDAR'), 'body has END:VCALENDAR');
    assert(adminExport.body.includes('BEGIN:VEVENT'), 'body has VEVENT');
    assert(adminExport.body.includes(privateTitle), 'admin sees private meeting');

    const employeeExport = await employee.exportIcs(range.start, range.end);
    assert(employeeExport.status === 200, 'employee export succeeds');
    assert(!employeeExport.body.includes(privateTitle), 'employee cannot see private meeting');
    assert(employeeExport.body.includes(companyTitle), 'employee sees company event');
    assert(employeeExport.body.includes(deadlineTitle), 'employee sees assigned deadline');

    const managerExport = await manager.exportIcs(range.start, range.end);
    assert(managerExport.body.includes(privateTitle), 'manager sees all meetings (FR-CAL-06)');

    const emptyRange = await admin.exportIcs(
      '2090-01-01T00:00:00.000Z',
      '2090-01-02T00:00:00.000Z'
    );
    assert(emptyRange.status === 200, 'empty range returns 200');
    assert(emptyRange.body.includes('BEGIN:VCALENDAR'), 'empty range still valid ICS');
    assert(!emptyRange.body.includes('BEGIN:VEVENT'), 'empty range has no VEVENT');

    console.log('PASS: API integration tests');
    console.log('\nSession 13 automated checks: ALL PASSED\n');
  } finally {
    await cleanupTestEvents();
  }
}

main().catch((err) => {
  console.error('Session 13 verify error:', err.message);
  process.exit(1);
});
