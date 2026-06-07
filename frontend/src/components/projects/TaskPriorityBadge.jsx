import { formatPriority, getPriorityBadgeClass } from '../../utils/taskDisplay';

function TaskPriorityBadge({ priority }) {
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${getPriorityBadgeClass(priority)}`}
    >
      {formatPriority(priority)}
    </span>
  );
}

export default TaskPriorityBadge;
