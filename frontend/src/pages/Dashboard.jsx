import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import DashboardHeader from '../components/dashboard/DashboardHeader';
import DashboardQuickActions from '../components/dashboard/DashboardQuickActions';
import UpcomingEventsWidget from '../components/dashboard/UpcomingEventsWidget';
import MyTasksWidget from '../components/dashboard/MyTasksWidget';
import UnreadMessagesWidget from '../components/dashboard/UnreadMessagesWidget';
import AnnouncementsWidget from '../components/dashboard/AnnouncementsWidget';
import ProjectsSummaryWidget from '../components/dashboard/ProjectsSummaryWidget';
import CatchUpWidget from '../components/dashboard/CatchUpWidget';
import OnboardingChecklist from '../components/dashboard/OnboardingChecklist';
import RecentActivityPanel from '../components/dashboard/RecentActivityPanel';
import EventDetailModal from '../components/calendar/EventDetailModal';
import NewEventModal from '../components/calendar/NewEventModal';
import NewMessageModal from '../components/messages/NewMessageModal';
import NewProjectModal from '../components/projects/NewProjectModal';
import NewTaskModal from '../components/projects/NewTaskModal';
import TaskDetailDrawer from '../components/drawers/TaskDetailDrawer';
import useDashboardStore from '../store/dashboardStore';
import useMessagesStore from '../store/messagesStore';
import useProjectsStore from '../store/projectsStore';

function Dashboard() {
  const location = useLocation();
  const fetchUpcomingEvents = useDashboardStore((s) => s.fetchUpcomingEvents);
  const fetchPinnedAnnouncements = useDashboardStore((s) => s.fetchPinnedAnnouncements);
  const error = useDashboardStore((s) => s.error);
  const clearError = useDashboardStore((s) => s.clearError);

  const channels = useMessagesStore((s) => s.channels);
  const fetchChannels = useMessagesStore((s) => s.fetchChannels);

  const fetchProjects = useProjectsStore((s) => s.fetchProjects);
  const refreshAllProjectTasks = useProjectsStore((s) => s.refreshAllProjectTasks);
  const projects = useProjectsStore((s) => s.projects);
  const activeTaskProjectId = useProjectsStore((s) => s.activeTaskProjectId);

  const activeProject = projects.find(
    (p) => Number(p.id) === Number(activeTaskProjectId)
  );

  useEffect(() => {
    fetchUpcomingEvents();
    fetchPinnedAnnouncements();
    if (!channels.length) fetchChannels();

    fetchProjects().then(() => refreshAllProjectTasks());
  }, [
    location.pathname,
    fetchUpcomingEvents,
    fetchPinnedAnnouncements,
    fetchChannels,
    fetchProjects,
    refreshAllProjectTasks,
    channels.length,
  ]);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-warm-canvas">
      <DashboardHeader />
      <DashboardQuickActions />

      {error && (
        <div className="mx-6 flex items-center justify-between rounded-lg border border-semantic-error/30 bg-semantic-error/5 px-4 py-2">
          <p className="text-sm text-semantic-error">{error}</p>
          <button
            type="button"
            onClick={clearError}
            className="text-xs text-ink-muted hover:text-ink-primary"
          >
            Dismiss
          </button>
        </div>
      )}

      <OnboardingChecklist />

      <div className="flex flex-col gap-6 p-6 xl:flex-row xl:items-start">
        <div className="min-w-0 flex-1">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <CatchUpWidget />
            <UpcomingEventsWidget />
            <MyTasksWidget />
            <UnreadMessagesWidget />
            <AnnouncementsWidget />
            <ProjectsSummaryWidget />
          </div>
        </div>

        <RecentActivityPanel />
      </div>

      <NewProjectModal />
      <NewTaskModal />
      <NewEventModal />
      <NewMessageModal />
      <EventDetailModal />

      {activeTaskProjectId && (
        <TaskDetailDrawer
          projectId={activeTaskProjectId}
          projectStatus={activeProject?.status}
        />
      )}
    </div>
  );
}

export default Dashboard;
