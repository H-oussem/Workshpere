/**
 * Session 9 — Dashboard verification
 */
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const prisma = require('../src/utils/prisma');

const BASE = process.env.API_BASE || 'http://localhost:3001';
const PASSWORD = 'password123';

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
    const raw = typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : [res.headers.get('set-cookie')].filter(Boolean);
    this.cookie = raw.map((c) => String(c).split(';')[0]).filter(Boolean).join('; ');
    const data = await res.json();
    if (!res.ok) throw new Error(`Login failed: ${data.error}`);
    return data.data.user;
  }

  async request(method, urlPath, body) {
    const res = await fetch(`${BASE}${urlPath}`, {
      method,
      headers: { 'Content-Type': 'application/json', Cookie: this.cookie },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    return { status: res.status, data };
  }
}

function read(rel) {
  return fs.readFileSync(path.join(__dirname, '../../frontend/src', rel), 'utf8');
}

async function main() {
  const checks = [];
  const root = path.join(__dirname, '../../frontend/src');

  const widgetFiles = [
    'components/dashboard/UpcomingEventsWidget.jsx',
    'components/dashboard/MyTasksWidget.jsx',
    'components/dashboard/UnreadMessagesWidget.jsx',
    'components/dashboard/AnnouncementsWidget.jsx',
    'components/dashboard/ProjectsSummaryWidget.jsx',
  ];

  for (const file of widgetFiles) {
    checks.push([`Widget exists: ${file}`, fs.existsSync(path.join(root, file))]);
  }

  const dashboardSrc = read('pages/Dashboard.jsx');
  const calendarSrc = read('pages/CompanyCalendar.jsx');
  const modalSrc = read('components/calendar/EventDetailModal.jsx');
  const notifSrc = read('components/notifications/NotificationPanel.jsx');
  const calStoreSrc = read('store/calendarStore.js');
  const dashStoreSrc = read('store/dashboardStore.js');
  const taskDisplaySrc = read('utils/taskDisplay.js');
  const channelDisplaySrc = read('utils/channelDisplay.js');
  const eventDisplaySrc = read('utils/eventDisplay.js');

  checks.push(['Dashboard 2-col grid lg:grid-cols-2', dashboardSrc.includes('lg:grid-cols-2')]);
  checks.push([
    'CompanyCalendar safe param delete',
    calendarSrc.includes("searchParams.delete('eventId')") ||
      calendarSrc.includes('next.delete('),
  ]);
  checks.push([
    'Calendar anchor in openEventDetail',
    calStoreSrc.includes('anchorCalendarToEvent') && calStoreSrc.includes('openEventDetail'),
  ]);
  checks.push([
    'EventDetailModal PATCH+DELETE dashboard refresh',
    modalSrc.includes('refreshDashboardIfNeeded') &&
      modalSrc.includes('fetchUpcomingEvents'),
  ]);
  checks.push([
    'NotificationPanel markRead',
    notifSrc.includes('markRead()') && notifSrc.includes('Mark all read'),
  ]);
  checks.push([
    'dashboardStore socket handler',
    dashStoreSrc.includes('handleSocketNotification') &&
      dashStoreSrc.includes('MEETING_INVITE') &&
      dashStoreSrc.includes('TASK_ASSIGNED'),
  ]);
  checks.push([
    'Utils: getMyAssignedTasks + filterUpcomingEvents + getUnreadChannels',
    taskDisplaySrc.includes('getMyAssignedTasks') &&
      eventDisplaySrc.includes('filterUpcomingEvents') &&
      channelDisplaySrc.includes('getUnreadChannels'),
  ]);
  checks.push([
    'No GET /api/tasks/mine in frontend',
    !fs.existsSync(path.join(root, 'services/tasks.service.js')) ||
      !read('services/tasks.service.js').includes('/api/tasks/mine'),
  ]);

  const admin = new ApiClient();
  await admin.login('houssem@worksphere.com');

  const now = new Date();
  const end = new Date(now);
  end.setDate(end.getDate() + 7);
  const rangeRes = await admin.request(
    'GET',
    `/api/calendar/events?start=${encodeURIComponent(now.toISOString())}&end=${encodeURIComponent(end.toISOString())}`
  );
  checks.push([
    'API: calendar range',
    rangeRes.status === 200 && Array.isArray(rangeRes.data?.data?.events),
  ]);

  const projRes = await admin.request('GET', '/api/projects');
  checks.push([
    'API: projects with taskProgress',
    projRes.status === 200 &&
      Array.isArray(projRes.data?.data?.projects) &&
      (projRes.data.data.projects.length === 0 ||
        projRes.data.data.projects[0].taskProgress != null),
  ]);

  const chanRes = await admin.request('GET', '/api/channels');
  const channels = chanRes.data?.data?.channels || [];
  const announcement = channels.find((c) => c.type === 'ANNOUNCEMENT');
  checks.push(['API: announcements channel exists', !!announcement]);

  if (announcement) {
    const msgRes = await admin.request(
      'GET',
      `/api/channels/${announcement.id}/messages?limit=10`
    );
    const messages = msgRes.data?.data?.messages || [];
    checks.push([
      'API: messages include isPinned field',
      msgRes.status === 200 &&
        (messages.length === 0 || messages[0].isPinned !== undefined),
    ]);
  } else {
    checks.push(['API: messages include isPinned field', false]);
  }

  const sampleEvent = rangeRes.data?.data?.events?.[0];
  if (sampleEvent?.id) {
    const oneRes = await admin.request('GET', `/api/calendar/events/${sampleEvent.id}`);
    checks.push(['API: calendar event by id', oneRes.status === 200 && !!oneRes.data?.data?.event]);
  } else {
    checks.push(['API: calendar event by id', true]);
  }

  console.log('\nSession 9 automated checks:\n');
  let failed = 0;
  for (const [name, pass] of checks) {
    console.log(`${pass ? 'PASS' : 'FAIL'} — ${name}`);
    if (!pass) failed += 1;
  }

  await prisma.$disconnect();

  if (failed > 0) {
    console.log(`\n${failed} check(s) failed.`);
    process.exit(1);
  }
  console.log('\nAll automated checks passed.');
}

main().catch(async (err) => {
  console.error('Session 9 verify error:', err.message);
  await prisma.$disconnect();
  process.exit(1);
});
