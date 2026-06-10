/**
 * iCal (RFC 5545) export utilities for WorkSphere calendar events.
 *
 * TIMEZONE CONTRACT
 * - PostgreSQL stores CalendarEvent datetimes as TIMESTAMP(3) (naive, no time zone).
 * - The application writes UTC ISO strings from the frontend (toUTCISOString).
 * - Prisma returns JavaScript Date objects; export always serializes via
 *   date.toISOString() before formatting as UTC Zulu (…Z suffix).
 * - Do not derive export times from local server clock math.
 */

const CRLF = '\r\n';
const MAX_LINE_BYTES = 75;

const TYPE_LABELS = {
  MEETING: 'Meeting',
  COMPANY_EVENT: 'Company Event',
  DEADLINE: 'Deadline',
};

const TYPE_CATEGORIES = {
  MEETING: 'Meeting',
  COMPANY_EVENT: 'Company Event',
  DEADLINE: 'Deadline',
};

function escapeIcalText(value) {
  if (value == null) return '';
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n/g, '\\n')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\n');
}

function formatIcalUtc(date) {
  const iso = new Date(date).toISOString();
  return `${iso.slice(0, 19).replace(/[-:]/g, '')}Z`;
}

function formatIcalDate(date) {
  const iso = new Date(date).toISOString();
  return iso.slice(0, 10).replace(/-/g, '');
}

function addDaysToDateValue(dateValue, days) {
  const y = Number(dateValue.slice(0, 4));
  const m = Number(dateValue.slice(4, 6)) - 1;
  const d = Number(dateValue.slice(6, 8));
  const next = new Date(Date.UTC(y, m, d + days));
  return formatIcalDate(next);
}

/**
 * Invariant: calendarSync.service sets startTime === endTime for task-linked DEADLINE rows.
 * Do not use this check outside buildVevent timing logic.
 */
function isAllDayDeadline(event) {
  if (event.type !== 'DEADLINE' || !event.endTime) return false;
  return new Date(event.startTime).getTime() === new Date(event.endTime).getTime();
}

function foldIcalLine(line) {
  const lineBytes = Buffer.from(line, 'utf8');
  if (lineBytes.length <= MAX_LINE_BYTES) {
    return line;
  }

  const parts = [];
  let offset = 0;

  while (offset < lineBytes.length) {
    let chunkEnd = Math.min(offset + MAX_LINE_BYTES, lineBytes.length);

    while (
      chunkEnd > offset &&
      (lineBytes[chunkEnd] & 0xc0) === 0x80
    ) {
      chunkEnd -= 1;
    }

    if (chunkEnd === offset) {
      chunkEnd = Math.min(offset + MAX_LINE_BYTES, lineBytes.length);
    }

    const chunk = lineBytes.subarray(offset, chunkEnd).toString('utf8');
    parts.push(chunk);
    offset = chunkEnd;
  }

  return parts.join(CRLF + ' ');
}

function foldProperty(name, value) {
  return foldIcalLine(`${name}:${value}`);
}

function buildDescription(event) {
  const parts = [TYPE_LABELS[event.type] || event.type];
  const projectId = event.task?.projectId;
  if (event.type === 'DEADLINE' && projectId != null) {
    parts.push(`Project ID: ${projectId}`);
  }
  return escapeIcalText(parts.join(' — '));
}

function resolveTimedEnd(event) {
  if (event.endTime) {
    return new Date(event.endTime);
  }
  const start = new Date(event.startTime);
  return new Date(start.getTime() + 60 * 60 * 1000);
}

function buildVevent(event) {
  // TODO(v2): ATTENDEE lines
  const lines = ['BEGIN:VEVENT'];
  const uid = `worksphere-event-${event.id}@worksphere`;

  lines.push(foldProperty('UID', uid));
  lines.push(foldProperty('DTSTAMP', formatIcalUtc(new Date())));
  lines.push(foldProperty('CREATED', formatIcalUtc(event.createdAt)));
  lines.push(foldProperty('LAST-MODIFIED', formatIcalUtc(event.updatedAt)));
  lines.push(foldProperty('SUMMARY', escapeIcalText(event.title)));

  const description = buildDescription(event);
  if (description) {
    lines.push(foldProperty('DESCRIPTION', description));
  }

  const category = TYPE_CATEGORIES[event.type];
  if (category) {
    lines.push(foldProperty('CATEGORIES', escapeIcalText(category)));
  }

  if (isAllDayDeadline(event)) {
    const startDate = formatIcalDate(event.startTime);
    const endDate = addDaysToDateValue(startDate, 1);
    lines.push(foldProperty('DTSTART;VALUE=DATE', startDate));
    lines.push(foldProperty('DTEND;VALUE=DATE', endDate));
  } else {
    lines.push(foldProperty('DTSTART', formatIcalUtc(event.startTime)));
    lines.push(foldProperty('DTEND', formatIcalUtc(resolveTimedEnd(event))));
  }

  lines.push('END:VEVENT');
  return lines.join(CRLF);
}

function buildIcsCalendar(events, { calendarName = 'WorkSphere' } = {}) {
  const header = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//WorkSphere//Calendar Export//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    foldProperty('X-WR-CALNAME', escapeIcalText(calendarName)),
  ];

  const body = (events || []).map((event) => buildVevent(event));
  const footer = ['END:VCALENDAR'];

  return [...header, ...body, ...footer].join(CRLF) + CRLF;
}

module.exports = {
  escapeIcalText,
  formatIcalUtc,
  formatIcalDate,
  foldIcalLine,
  isAllDayDeadline,
  buildVevent,
  buildIcsCalendar,
  MAX_LINE_BYTES,
};
