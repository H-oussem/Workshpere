import { useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import useAuthStore from '../../store/authStore';
import useCalendarStore from '../../store/calendarStore';
import useDashboardStore from '../../store/dashboardStore';
import useMessagesStore from '../../store/messagesStore';
import useNotificationsStore from '../../store/notificationsStore';
import useProjectsStore from '../../store/projectsStore';
import DashboardEmptyState from './DashboardEmptyState';
import {
  ACTIVITY_TYPE_META,
  buildRecentActivity,
} from '../../utils/dashboardDisplay';

function RecentActivityPanel() {
  const navigate = useNavigate();
  const userId = useAuthStore((s) => s.user?.id);

  const channels = useMessagesStore((s) => s.channels);
  const fetchChannels = useMessagesStore((s) => s.fetchChannels);
  const isLoadingChannels = useMessagesStore((s) => s.isLoadingChannels);
  const hasFetchedChannels = useMessagesStore((s) => s.hasFetchedChannels);
  const setActiveChannel = useMessagesStore((s) => s.setActiveChannel);

  const projects = useProjectsStore((s) => s.projects);
  const tasksByProjectId = useProjectsStore((s) => s.tasksByProjectId);
  const fetchProjects = useProjectsStore((s) => s.fetchProjects);
  const refreshAllProjectTasks = useProjectsStore((s) => s.refreshAllProjectTasks);
  const isLoadingProjects = useProjectsStore((s) => s.isLoadingProjects);
  const hasFetchedProjects = useProjectsStore((s) => s.hasFetchedProjects);
  const openTaskDrawer = useProjectsStore((s) => s.openTaskDrawer);

  const upcomingEvents = useDashboardStore((s) => s.upcomingEvents);
  const fetchUpcomingEvents = useDashboardStore((s) => s.fetchUpcomingEvents);
  const isLoadingUpcoming = useDashboardStore((s) => s.isLoadingUpcoming);
  const hasFetchedUpcoming = useDashboardStore((s) => s.hasFetchedUpcoming);
  const pinnedAnnouncements = useDashboardStore((s) => s.pinnedAnnouncements);
  const announcementChannelId = useDashboardStore((s) => s.announcementChannelId);

  const notifications = useNotificationsStore((s) => s.notifications);
  const openEventDetail = useCalendarStore((s) => s.openEventDetail);

  useEffect(() => {
    if (!channels.length) fetchChannels();
    if (!projects.length) {
      fetchProjects().then(() => refreshAllProjectTasks());
    }
    if (!upcomingEvents.length) fetchUpcomingEvents();
  }, [
    channels.length,
    projects.length,
    upcomingEvents.length,
    fetchChannels,
    fetchProjects,
    refreshAllProjectTasks,
    fetchUpcomingEvents,
  ]);

  const activity = useMemo(
    () =>
      buildRecentActivity({
        channels,
        tasksByProjectId,
        projects,
        upcomingEvents,
        notifications,
        pinnedAnnouncements,
        userId,
        limit: 12,
      }),
    [
      channels,
      tasksByProjectId,
      projects,
      upcomingEvents,
      notifications,
      pinnedAnnouncements,
      userId,
    ]
  );

  const isLoading =
    ((isLoadingChannels || !hasFetchedChannels) && !channels.length) ||
    ((isLoadingProjects || !hasFetchedProjects) && !projects.length) ||
    ((isLoadingUpcoming || !hasFetchedUpcoming) && !upcomingEvents.length);

  async function handleRowClick(item) {
    if (item.type === 'MESSAGE' && item.channelId) {
      await setActiveChannel(item.channelId);
      navigate('/messages');
      return;
    }
    if (item.type === 'TASK_UPDATED' && item.taskId && item.projectId) {
      openTaskDrawer(item.taskId, item.projectId);
      return;
    }
    if (item.type === 'EVENT_UPCOMING' && item.eventId) {
      openEventDetail(item.eventId);
      return;
    }
    if (item.type === 'ANNOUNCEMENT') {
      if (announcementChannelId) {
        await setActiveChannel(announcementChannelId);
      }
      navigate('/messages');
      return;
    }
    if (item.type === 'MEETING_INVITE' && item.notification?.eventId) {
      openEventDetail(item.notification.eventId);
      return;
    }
    if (item.type === 'TASK_ASSIGNED' && item.notification?.taskId && item.notification?.projectId) {
      openTaskDrawer(item.notification.taskId, item.notification.projectId);
      return;
    }
    if (item.type === 'CHAT_MENTION' && item.channelId) {
      await setActiveChannel(item.channelId);
      navigate('/messages');
    }
  }

  return (
    <aside className="w-full shrink-0 xl:w-80">
      <section className="sticky top-6 flex flex-col rounded-xl border border-stone-200/50 bg-card-base shadow-premium-sm">
        <div className="border-b border-stone-200/50 bg-warm-surface/30 px-5 py-3">
          <h3 className="font-display text-sm font-semibold text-ink-primary">
            Recent Activity
          </h3>
        </div>

        <div className="p-4">
          {isLoading ? (
            <div className="flex flex-col gap-3">
              {Array.from({ length: 5 }, (_, i) => (
                <div key={i} className="h-12 animate-pulse rounded-lg bg-stone-100" />
              ))}
            </div>
          ) : activity.length === 0 ? (
            <DashboardEmptyState
              icon="bell"
              title="No recent activity yet"
              description="Updates from messages, tasks, and events will appear here."
            />
          ) : (
            <ul className="flex flex-col">
              {activity.map((item, index) => {
                const meta = ACTIVITY_TYPE_META[item.type] || ACTIVITY_TYPE_META.NOTIFICATION;
                const isLast = index === activity.length - 1;

                return (
                  <li key={item.id} className="relative flex gap-3 pb-4">
                    {!isLast && (
                      <span
                        className="absolute left-[7px] top-4 h-full w-px bg-stone-200/80"
                        aria-hidden="true"
                      />
                    )}
                    <span
                      className={`relative z-10 mt-1.5 h-3.5 w-3.5 shrink-0 rounded-full ${meta.dotClass}`}
                      aria-hidden="true"
                    />
                    <button
                      type="button"
                      onClick={() => handleRowClick(item)}
                      className="min-w-0 flex-1 rounded-lg px-2 py-1 text-left transition-colors hover:bg-warm-surface"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate text-sm font-medium text-ink-primary">
                          {item.title}
                        </p>
                        <span className="shrink-0 text-xs text-ink-muted">
                          {item.relativeTime}
                        </span>
                      </div>
                      {item.subtitle && (
                        <p className="mt-0.5 line-clamp-2 text-xs text-ink-muted">
                          {item.subtitle}
                        </p>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </aside>
  );
}

export default RecentActivityPanel;
