import { useEffect } from 'react';
import ProjectCard from '../components/projects/ProjectCard';
import NewProjectModal from '../components/projects/NewProjectModal';
import EmptyState from '../components/shared/EmptyState';
import useAuthStore from '../store/authStore';
import useProjectsStore from '../store/projectsStore';
import { canManageProjects } from '../utils/projectPermissions';

const SKELETON_COUNT = 6;

const SHIMMER_CLASS =
  'animate-shimmer rounded-xl bg-gradient-to-r from-stone-100 via-stone-200/60 to-stone-100 bg-[length:200%_100%]';

function ProjectGrid() {
  const user = useAuthStore((state) => state.user);
  const projects = useProjectsStore((state) => state.projects);
  const isLoadingProjects = useProjectsStore((state) => state.isLoadingProjects);
  const error = useProjectsStore((state) => state.error);
  const fetchProjects = useProjectsStore((state) => state.fetchProjects);
  const openNewProjectModal = useProjectsStore((state) => state.openNewProjectModal);
  const canCreate = canManageProjects(user?.role);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      {error && (
        <p className="px-6 pt-6 text-sm text-semantic-error">{error}</p>
      )}

      {isLoadingProjects ? (
        <div className="grid grid-cols-1 gap-4 p-6 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: SKELETON_COUNT }, (_, i) => (
            <div key={i} className={`h-40 ${SHIMMER_CLASS}`} />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <EmptyState
          size="page"
          icon="projects"
          title="No projects yet"
          description={
            canCreate
              ? 'Create a project to start organizing tasks with your team.'
              : 'Projects your team creates will show up here.'
          }
          showAction={canCreate}
          actionLabel="+ New Project"
          onAction={openNewProjectModal}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 p-6 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </div>
      )}

      <NewProjectModal />
    </div>
  );
}

export default ProjectGrid;
