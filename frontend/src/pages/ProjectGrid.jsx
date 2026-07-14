import { useEffect } from 'react';
import ProjectCard from '../components/projects/ProjectCard';
import NewProjectModal from '../components/projects/NewProjectModal';
import useAuthStore from '../store/authStore';
import useProjectsStore from '../store/projectsStore';
import { canManageProjects } from '../utils/projectPermissions';

const SKELETON_COUNT = 6;

const SHIMMER_CLASS =
  'animate-shimmer rounded-xl bg-gradient-to-r from-stone-100 via-stone-200/60 to-stone-100 bg-[length:200%_100%]';

function FolderIcon({ className }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z" />
    </svg>
  );
}

function EmptyState({ canCreate, onCreate }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-warm-surface text-ink-muted">
        <FolderIcon className="h-7 w-7" />
      </div>
      <h3 className="font-display text-base font-semibold text-ink-primary">No projects yet</h3>
      <p className="mt-1 max-w-sm text-sm text-ink-muted">
        {canCreate
          ? 'Create a project to start organizing tasks with your team.'
          : 'Projects your team creates will show up here.'}
      </p>
      {canCreate && (
        <button
          type="button"
          onClick={onCreate}
          className="mt-4 rounded-lg bg-accent-warm px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
        >
          + New Project
        </button>
      )}
    </div>
  );
}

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
        <EmptyState canCreate={canCreate} onCreate={openNewProjectModal} />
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
