import { useEffect } from 'react';
import { useOutletContext } from 'react-router-dom';
import ProjectsSubSidebar from '../components/projects/ProjectsSubSidebar';
import ProjectCard from '../components/projects/ProjectCard';
import NewProjectModal from '../components/projects/NewProjectModal';
import useProjectsStore from '../store/projectsStore';

const SKELETON_COUNT = 6;

function ProjectGrid() {
  const { setSubSidebarContent } = useOutletContext();
  const projects = useProjectsStore((state) => state.projects);
  const isLoadingProjects = useProjectsStore((state) => state.isLoadingProjects);
  const error = useProjectsStore((state) => state.error);
  const fetchProjects = useProjectsStore((state) => state.fetchProjects);

  useEffect(() => {
    setSubSidebarContent(<ProjectsSubSidebar />);
    fetchProjects();

    return () => setSubSidebarContent(null);
  }, [setSubSidebarContent, fetchProjects]);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      {error && (
        <p className="px-6 pt-6 text-sm text-semantic-error">{error}</p>
      )}

      {isLoadingProjects ? (
        <div className="grid grid-cols-1 gap-4 p-6 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: SKELETON_COUNT }, (_, i) => (
            <div key={i} className="h-40 animate-pulse rounded-xl bg-stone-100" />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <p className="px-6 py-12 text-center text-sm text-ink-muted">No projects yet.</p>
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
