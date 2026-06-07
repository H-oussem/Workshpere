import { useNavigate } from 'react-router-dom';
import { computeProgress } from '../../utils/taskDisplay';
import ProgressRing from './ProgressRing';

function ProjectCard({ project }) {
  const navigate = useNavigate();
  const { completed = 0, total = 0 } = project.taskProgress || {};
  const percent = computeProgress(project.taskProgress);

  return (
    <article
      onClick={() => navigate(`/projects/${project.id}`)}
      className="cursor-pointer rounded-xl border border-stone-200/60 bg-card-base p-5 transition-all duration-200 hover:scale-[1.01] hover:shadow-card-hover"
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-display text-base font-semibold text-ink-primary">
            {project.name}
          </h3>
          {project.description && (
            <p className="mt-1 line-clamp-2 text-xs text-ink-muted">{project.description}</p>
          )}
        </div>
        <ProgressRing completed={completed} total={total} />
      </div>

      <div className="flex items-center justify-between">
        <span className="rounded-full bg-warm-surface px-2 py-0.5 text-xs text-ink-muted">
          {project.status?.replace('_', ' ') || 'ACTIVE'}
        </span>
        <span className="text-xs text-ink-muted">
          {completed}/{total} done ({percent}%)
        </span>
      </div>
    </article>
  );
}

export default ProjectCard;
