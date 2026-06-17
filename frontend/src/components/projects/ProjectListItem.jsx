import { computeProgress } from '../../utils/taskDisplay';

function ProjectListItem({ project, isActive, onSelect }) {
  const progress = computeProgress(project.taskProgress);
  const { completed = 0, total = 0 } = project.taskProgress || {};

  return (
    <button
      type="button"
      onClick={() => onSelect(project.id)}
      className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left transition-colors ${
        isActive
          ? 'bg-warm-surface text-ink-primary'
          : 'text-ink-muted hover:bg-warm-surface/60 hover:text-ink-primary'
      }`}
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-ink-primary">{project.name}</p>
        <p className="text-xs text-ink-muted">
          {completed}/{total} tasks · {progress}%
        </p>
      </div>
      {project.status === 'COMPLETED' && (
        <span className="ml-2 shrink-0 rounded-full bg-stone-200 px-2 py-0.5 text-[10px] text-ink-muted">
          Done
        </span>
      )}
    </button>
  );
}

export default ProjectListItem;
