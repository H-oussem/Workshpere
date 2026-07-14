import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { formatDeadline, isTaskOverdue } from '../../utils/taskDisplay';
import TaskPriorityBadge from './TaskPriorityBadge';
import AvatarWithPresence from '../shared/AvatarWithPresence';

function KanbanTaskCardContent({ task, onClick, isDragOverlay = false, style, dragHandleProps }) {
  const assignee = task.assignee;
  const commentCount = task._count?.comments ?? 0;
  const overdue = isTaskOverdue(task.deadline, task.status);

  const cardClass = isDragOverlay
    ? 'bg-stone-100/50 border-2 border-dashed border-stone-300/80 shadow-none'
    : 'border border-stone-200/60 bg-card-base shadow-card hover:shadow-card-hover';

  return (
    <div
      style={style}
      {...dragHandleProps}
      onClick={() => onClick?.(task.id)}
      className={`cursor-pointer rounded-xl p-3 transition-shadow ${cardClass}`}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <TaskPriorityBadge priority={task.priority} />
        {commentCount > 0 && (
          <span className="text-[10px] text-ink-muted">{commentCount} comments</span>
        )}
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

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { task, status: task.status },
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
