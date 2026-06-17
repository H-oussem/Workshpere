import { useNavigate } from 'react-router-dom';
import ProgressRing from '../projects/ProgressRing';
import { computeProgress } from '../../utils/taskDisplay';

function DashboardProjectCard({ project }) {
  const navigate = useNavigate();
  const { completed = 0, total = 0 } = project.taskProgress || {};
  const percent = computeProgress(project.taskProgress);

  return (
    <button
      type="button"
      onClick={() => navigate(`/projects/${project.id}`)}
      className="flex w-full items-center justify-between gap-3 rounded-lg border border-stone-200/60 bg-warm-surface/50 px-3 py-3 text-left shadow-premium-sm transition-all hover:bg-warm-surface hover:shadow-card-hover"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-ink-primary">{project.name}</p>
        <p className="text-xs text-ink-muted">
          {completed}/{total} done ({percent}%)
        </p>
      </div>
      <ProgressRing completed={completed} total={total} size={40} strokeWidth={3} />
    </button>
  );
}

export default DashboardProjectCard;
