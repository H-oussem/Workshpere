import useAuthStore from '../../store/authStore';
import useProjectsStore from '../../store/projectsStore';
import { canManageProjects } from '../../utils/projectPermissions';
import DashboardEmptyState from './DashboardEmptyState';
import DashboardProjectCard from './DashboardProjectCard';
import DashboardWidget from './DashboardWidget';

function ProjectsSummaryWidget() {
  const user = useAuthStore((s) => s.user);
  const projects = useProjectsStore((s) => s.projects);
  const isLoadingProjects = useProjectsStore((s) => s.isLoadingProjects);
  const hasFetchedProjects = useProjectsStore((s) => s.hasFetchedProjects);
  const isLoading = isLoadingProjects || !hasFetchedProjects;
  const openNewProjectModal = useProjectsStore((s) => s.openNewProjectModal);
  const topProjects = projects.slice(0, 2);
  const canCreate = canManageProjects(user?.role);

  return (
    <DashboardWidget title="My Projects" footerLabel="View all →" footerTo="/projects">
      {isLoading ? (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 2 }, (_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-lg bg-stone-100" />
          ))}
        </div>
      ) : topProjects.length === 0 ? (
        <DashboardEmptyState
          icon="projects"
          title="No projects yet"
          description="Join or create a project to get started."
          actionLabel="+ Create Project"
          onAction={openNewProjectModal}
          showAction={canCreate}
        />
      ) : (
        <div className="flex flex-col gap-3">
          {topProjects.map((project) => (
            <DashboardProjectCard key={project.id} project={project} />
          ))}
        </div>
      )}
    </DashboardWidget>
  );
}

export default ProjectsSummaryWidget;
