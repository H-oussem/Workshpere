export const EVENT_TYPE_META = {
  MEETING: {
    label: 'Meeting',
    chipClass: 'bg-accent-warm/10 border-l-2 border-accent-warm text-ink-primary',
    dotClass: 'bg-accent-warm',
    showTaskBadge: false,
  },
  DEADLINE: {
    label: 'Deadline',
    chipClass: 'bg-semantic-warning/10 border-l-2 border-semantic-warning text-ink-primary',
    dotClass: 'bg-semantic-warning',
    showTaskBadge: true,
  },
  COMPANY_EVENT: {
    label: 'Company Event',
    chipClass: 'bg-stone-100 border-l-2 border-stone-600 text-ink-primary',
    dotClass: 'bg-stone-600',
    showTaskBadge: false,
  },
};

const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTES_PER_DAY = 1440;

export function canManageCalendarEvents(role) {
  return role === 'ADMIN' || role === 'MANAGER';
}

export function canEditEvent(event, userId, role) {
  if (!event || event.taskId) return false;
  if (role === 'ADMIN') return true;
  return Number(event.createdBy) === Number(userId);
}

export function getEventProjectId(event) {
  return event?.projectId ?? event?.task?.projectId ?? null;
}

export function getParticipantUserIds(event) {
  if (!event?.participants?.length) return [];
  return event.participants.map((p) => Number(p.user?.id ?? p.userId)).filter(Boolean);
}

export function cloneEventForEdit(event) {
  return {
    title: event.title,
    type: event.type,
    startTime: event.startTime,
    endTime: event.endTime,
    participantIds: getParticipantUserIds(event),
  };
}

export function getEventDayKey(date) {
  const d = date instanceof Date ? date : new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function getMonday(date) {
  const d = startOfDay(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

export function getVisibleRange({ viewMode, visibleYear, visibleMonth, visibleWeekStart }) {
  if (viewMode === 'week') {
    const { weekStart, weekEnd } = getWeekRange(visibleWeekStart);
    return { rangeStart: weekStart, rangeEnd: weekEnd };
  }

  const { gridStart, gridEnd } = getMonthGridRange(visibleYear, visibleMonth);
  return { rangeStart: gridStart, rangeEnd: gridEnd };
}

export function getMonthGridRange(year, month) {
  const firstOfMonth = new Date(year, month, 1);
  const gridStart = getMonday(firstOfMonth);
  const weeks = [];

  for (let w = 0; w < 6; w += 1) {
    const week = [];
    for (let d = 0; d < 7; d += 1) {
      const cellDate = new Date(gridStart);
      cellDate.setDate(gridStart.getDate() + w * 7 + d);
      week.push({
        date: cellDate,
        dayKey: getEventDayKey(cellDate),
        isCurrentMonth: cellDate.getMonth() === month,
        isToday: getEventDayKey(cellDate) === getEventDayKey(new Date()),
      });
    }
    weeks.push(week);
  }

  const gridEnd = new Date(weeks[5][6].date);
  gridEnd.setHours(23, 59, 59, 999);

  return { gridStart, gridEnd, weeks };
}

export function getWeekRange(anchorDate) {
  const weekStart = getMonday(anchorDate);
  const days = [];

  for (let i = 0; i < 7; i += 1) {
    const date = new Date(weekStart);
    date.setDate(weekStart.getDate() + i);
    days.push({
      date,
      dayKey: getEventDayKey(date),
      isToday: getEventDayKey(date) === getEventDayKey(new Date()),
    });
  }

  const weekEnd = new Date(days[6].date);
  weekEnd.setHours(23, 59, 59, 999);

  return { weekStart, weekEnd, days };
}

export function groupEventsByDayKey(events) {
  const map = {};
  for (const event of events) {
    const key = getEventDayKey(event.startTime);
    if (!map[key]) map[key] = [];
    map[key].push(event);
  }
  return map;
}

export function formatEventTime(startTime, endTime) {
  const start = new Date(startTime);
  const startStr = start.toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  if (!endTime) return `${startStr} (open-ended)`;
  const end = new Date(endTime);
  const endStr = end.toLocaleString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${startStr} – ${endStr}`;
}

export function toLocalInputString(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const h = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day}T${h}:${min}`;
}

export function toUTCISOString(localInputString) {
  if (!localInputString) return null;
  const d = new Date(localInputString);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

export function getEventDurationMinutes(event) {
  const start = new Date(event.startTime);
  const end = event.endTime ? new Date(event.endTime) : new Date(start.getTime() + 60 * 60 * 1000);
  const minutes = Math.round((end - start) / 60000);
  return Math.max(minutes, 15);
}

export function getEventWeekLayout(event, dayDate) {
  const dayStart = startOfDay(dayDate);
  const eventStart = new Date(event.startTime);
  const eventEnd = event.endTime
    ? new Date(event.endTime)
    : new Date(eventStart.getTime() + 60 * 60 * 1000);

  const dayEnd = new Date(dayStart.getTime() + DAY_MS);
  const clipStart = eventStart < dayStart ? dayStart : eventStart;
  const clipEnd = eventEnd > dayEnd ? dayEnd : eventEnd;

  if (clipEnd <= clipStart) return null;

  const startMinutes = (clipStart - dayStart) / 60000;
  const durationMinutes = (clipEnd - clipStart) / 60000;

  return {
    topPercent: (startMinutes / MINUTES_PER_DAY) * 100,
    heightPercent: Math.max((durationMinutes / MINUTES_PER_DAY) * 100, 2.5),
  };
}

export function layoutWeekDayEvents(dayEvents) {
  if (!dayEvents.length) return [];

  const sorted = [...dayEvents].sort(
    (a, b) => new Date(a.startTime) - new Date(b.startTime)
  );

  const columns = [];

  return sorted.map((event) => {
    const start = new Date(event.startTime).getTime();
    const end = event.endTime
      ? new Date(event.endTime).getTime()
      : start + 60 * 60 * 1000;

    let columnIndex = columns.findIndex((col) => col.end <= start);
    if (columnIndex === -1) {
      columnIndex = columns.length;
      columns.push({ end: 0 });
    }
    columns[columnIndex].end = end;

    const totalColumns = Math.max(columns.length, 1);

    return {
      event,
      columnIndex,
      totalColumns,
    };
  });
}

export function formatMonthTitle(year, month) {
  return new Date(year, month, 1).toLocaleString(undefined, {
    month: 'long',
    year: 'numeric',
  });
}

export function formatWeekTitle(weekStart) {
  const start = new Date(weekStart);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  const opts = { month: 'short', day: 'numeric' };
  return `${start.toLocaleDateString(undefined, opts)} – ${end.toLocaleDateString(undefined, opts)}, ${end.getFullYear()}`;
}

export function getUpcomingEventsRange(daysAhead = 7) {
  const start = new Date();
  const end = new Date(start);
  end.setDate(end.getDate() + daysAhead);
  end.setHours(23, 59, 59, 999);
  return { start, end };
}

export function getTodayEventsRange() {
  const start = startOfDay(new Date());
  const end = new Date(start);
  end.setHours(23, 59, 59, 999);
  return { start, end };
}

export function filterTodayEvents(events, { limit = 8 } = {}) {
  const todayKey = getEventDayKey(new Date());
  return [...events]
    .filter((e) => e.type === 'MEETING' && getEventDayKey(e.startTime) === todayKey)
    .sort((a, b) => new Date(a.startTime) - new Date(b.startTime))
    .slice(0, limit);
}

export function filterUpcomingEvents(events, { limit = 8 } = {}) {
  const now = Date.now();
  return [...events]
    .filter((e) => new Date(e.startTime).getTime() >= now)
    .sort((a, b) => new Date(a.startTime) - new Date(b.startTime))
    .slice(0, limit);
}

export function getGreetingForHour(date = new Date()) {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function anchorCalendarToEvent(startTime) {
  const d = new Date(startTime);
  return {
    visibleYear: d.getFullYear(),
    visibleMonth: d.getMonth(),
    visibleWeekStart: getWeekRange(d).weekStart,
  };
}
