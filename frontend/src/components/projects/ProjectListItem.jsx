import { computeProgress } from '../../utils/taskDisplay';
import { PROJECT_STATUS_OPTIONS } from '../../utils/selectOptions';

function ProjectListItem({ project, isActive, onSelect }) {
  const progress = computeProgress(project.taskProgress);
  const { completed = 0, total = 0 } = project.taskProgress || {};
  const statusMeta =
    PROJECT_STATUS_OPTIONS.find((o) => o.value === project.status) || PROJECT_STATUS_OPTIONS[0];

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
        <div className="flex items-center gap-1.5">
          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusMeta.dotClass}`} aria-hidden="true" />
          <p className="truncate text-sm font-medium text-ink-primary">{project.name}</p>
        </div>
        <p className="mt-0.5 pl-3 text-xs text-ink-muted">
          {completed}/{total} tasks · {progress}%
        </p>
      </div>
    </button>
  );
}

export default ProjectListItem;
