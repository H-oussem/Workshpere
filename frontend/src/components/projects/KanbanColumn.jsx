import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import KanbanTaskCard from './KanbanTaskCard';

function KanbanColumn({ column, tasks, onTaskClick, isDragActive }) {
  const { setNodeRef, isOver } = useDroppable({
    id: column.status,
    data: { status: column.status },
  });

  const showDropZone = isDragActive && isOver;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mb-3 flex items-center justify-between px-1">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
          {column.label}
        </h3>
        <span className="rounded-full bg-warm-surface px-2 py-0.5 text-[10px] font-medium text-ink-muted">
          {tasks.length}
        </span>
      </div>

      <div
        ref={setNodeRef}
        className={`flex min-h-[200px] flex-1 flex-col gap-2 overflow-y-auto rounded-xl p-2 transition-colors ${
          showDropZone
            ? 'animate-pulse border border-dashed border-accent-warm/20 bg-accent-warm/[0.02]'
            : 'bg-warm-surface/40'
        }`}
      >
        <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
          {tasks.map((task) => (
            <KanbanTaskCard key={task.id} task={task} onClick={onTaskClick} />
          ))}
        </SortableContext>

        {tasks.length === 0 && (
          <p className="py-8 text-center text-xs text-ink-muted">No tasks</p>
        )}
      </div>
    </div>
  );
}

export default KanbanColumn;
