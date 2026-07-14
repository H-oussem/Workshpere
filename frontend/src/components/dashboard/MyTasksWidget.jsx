import useAuthStore from '../../store/authStore';
import useProjectsStore from '../../store/projectsStore';
import { formatDeadline, getMyAssignedTasks } from '../../utils/taskDisplay';
import DashboardEmptyState from './DashboardEmptyState';
import DashboardWidget from './DashboardWidget';

function MyTasksWidget() {
  const userId = useAuthStore((s) => s.user?.id);
  const tasksByProjectId = useProjectsStore((s) => s.tasksByProjectId);
  const isLoadingProjects = useProjectsStore((s) => s.isLoadingProjects);
  const isLoadingTasks = useProjectsStore((s) => s.isLoadingTasks);
  const hasFetchedProjects = useProjectsStore((s) => s.hasFetchedProjects);
  const hasFetchedTasks = useProjectsStore((s) => s.hasFetchedTasks);
  const openTaskDrawer = useProjectsStore((s) => s.openTaskDrawer);
  const projects = useProjectsStore((s) => s.projects);

  const myTasks = getMyAssignedTasks(tasksByProjectId, userId, { limit: 5 });
  const isLoading =
    isLoadingProjects ||
    !hasFetchedProjects ||
    (isLoadingTasks && projects.length > 0) ||
    (!hasFetchedTasks && projects.length > 0);

  function getProjectName(projectId) {
    return projects.find((p) => Number(p.id) === Number(projectId))?.name || 'Project';
  }

  return (
    <DashboardWidget title="My Tasks" footerLabel="View projects →" footerTo="/projects">
      {isLoading ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="h-10 animate-pulse rounded-lg bg-stone-100" />
          ))}
        </div>
      ) : myTasks.length === 0 ? (
        <DashboardEmptyState
          icon="projects"
          title="You're all caught up"
          description="No open tasks assigned to you."
          actionLabel="View projects"
          actionTo="/projects"
          showAction
        />
      ) : (
        <div className="flex flex-col gap-1">
          {myTasks.map((task) => (
            <button
              key={task.id}
              type="button"
              onClick={() => openTaskDrawer(task.id, task.projectId)}
              className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left transition-colors hover:bg-warm-surface"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink-primary">{task.title}</p>
                <p className="truncate text-xs text-ink-muted">{getProjectName(task.projectId)}</p>
              </div>
              <span className="shrink-0 text-xs text-ink-muted">
                {formatDeadline(task.deadline) || 'No deadline'}
              </span>
            </button>
          ))}
        </div>
      )}
    </DashboardWidget>
  );
}

export default MyTasksWidget;
