import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  formatDeadline,
  isTaskOverdue,
  isTaskBlocked,
  getSubtaskProgress,
} from '../../utils/taskDisplay';
import TaskPriorityBadge from './TaskPriorityBadge';
import AvatarWithPresence from '../shared/AvatarWithPresence';

function LockIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className="h-2.5 w-2.5" aria-hidden="true">
      <path
        fillRule="evenodd"
        d="M10 1a4 4 0 00-4 4v2H5a2 2 0 00-2 2v7a2 2 0 002 2h10a2 2 0 002-2V9a2 2 0 00-2-2h-1V5a4 4 0 00-4-4zm2 6V5a2 2 0 10-4 0v2h4z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function KanbanTaskCardContent({ task, onClick, isDragOverlay = false, style, dragHandleProps }) {
  const assignee = task.assignee;
  const commentCount = task._count?.comments ?? 0;
  const overdue = isTaskOverdue(task.deadline, task.status);
  const blocked = isTaskBlocked(task);
  const subtasks = getSubtaskProgress(task);

  const cardClass = isDragOverlay
    ? 'bg-stone-100/50 border-2 border-dashed border-stone-300/80 shadow-none'
    : `bg-card-base shadow-card hover:shadow-card-hover ${
        blocked ? 'border border-semantic-warning/40' : 'border border-stone-200/60'
      }`;

  return (
    <div
      style={style}
      {...dragHandleProps}
      onClick={() => onClick?.(task.id)}
      className={`cursor-pointer rounded-xl p-3 transition-shadow ${cardClass}`}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <TaskPriorityBadge priority={task.priority} />
          {blocked && (
            <span className="inline-flex items-center gap-1 rounded-full bg-semantic-warning/10 px-1.5 py-0.5 text-[10px] font-medium text-semantic-warning">
              <LockIcon />
              Blocked
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {subtasks.total > 0 && (
            <span className="text-[10px] text-ink-muted">
              {subtasks.completed}/{subtasks.total}
            </span>
          )}
          {commentCount > 0 && (
            <span className="text-[10px] text-ink-muted">{commentCount} comments</span>
          )}
        </div>
      </div>

      <h4 className="text-sm font-semibold text-ink-primary">{task.title}</h4>

      {task.description && (
        <p className="mt-1 line-clamp-2 text-xs text-ink-muted">{task.description}</p>
      )}

      <div className="mt-3 flex items-center justify-between">
        {task.deadline ? (
          <span
            className={`text-[10px] font-medium ${
              overdue ? 'text-semantic-error' : 'text-ink-muted'
            }`}
          >
            {overdue ? 'Overdue · ' : ''}
            {formatDeadline(task.deadline)}
          </span>
        ) : (
          <span />
        )}

        {assignee && <AvatarWithPresence user={assignee} size="sm" />}
      </div>
    </div>
  );
}

function KanbanTaskCard({ task, onClick, isDragOverlay = false }) {
  if (isDragOverlay) {
    return <KanbanTaskCardContent task={task} onClick={onClick} isDragOverlay />;
  }

  // A blocked card doesn't lift at all, so the rule is legible before the user
  // commits to a gesture. Clicking still opens the drawer, which is where the
  // blocker can be cleared.
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { task, status: task.status },
    disabled: isTaskBlocked(task),
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  return (
    <div ref={setNodeRef}>
      <KanbanTaskCardContent
        task={task}
        onClick={onClick}
        style={style}
        dragHandleProps={{ ...attributes, ...listeners }}
      />
    </div>
  );
}

export default KanbanTaskCard;
