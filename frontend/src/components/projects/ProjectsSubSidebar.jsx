import { useNavigate } from 'react-router-dom';
import useProjectsStore from '../../store/projectsStore';
import ProjectListItem from './ProjectListItem';
import EmptyState from '../shared/EmptyState';

const SKELETON_COUNT = 6;

const SHIMMER_CLASS =
  'animate-shimmer rounded-lg bg-gradient-to-r from-stone-100 via-stone-200/60 to-stone-100 bg-[length:200%_100%]';

function ProjectsSubSidebar({ activeProjectId = null }) {
  const navigate = useNavigate();
  const projects = useProjectsStore((state) => state.projects);
  const isLoadingProjects = useProjectsStore((state) => state.isLoadingProjects);

  function handleSelect(projectId) {
    navigate(`/projects/${projectId}`);
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-stone-200/60 px-4 py-3">
        <h2 className="font-display text-sm font-semibold text-ink-primary">Projects</h2>
      </div>

      <div className="flex-1 overflow-y-auto p-2">
        {isLoadingProjects ? (
          <div className="flex flex-col gap-2">
            {Array.from({ length: SKELETON_COUNT }, (_, i) => (
              <div key={i} className={`h-[52px] px-3 py-4 ${SHIMMER_CLASS}`} />
            ))}
          </div>
        ) : projects.length === 0 ? (
          <EmptyState icon="projects" title="No projects yet" />
        ) : (
          projects.map((project) => (
            <ProjectListItem
              key={project.id}
              project={project}
              isActive={Number(activeProjectId) === Number(project.id)}
              onSelect={handleSelect}
            />
          ))
        )}
      </div>
    </div>
  );
}

export default ProjectsSubSidebar;
