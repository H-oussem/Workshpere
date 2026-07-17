import { useState } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { TASK_COLUMNS, partitionTasksByStatus, isTaskBlocked } from '../../utils/taskDisplay';
import { isBoardLocked } from '../../utils/projectPermissions';
import useProjectsStore from '../../store/projectsStore';
import KanbanColumn from './KanbanColumn';
import KanbanTaskCard from './KanbanTaskCard';

function KanbanBoard({ projectId, projectStatus, tasks, onTaskClick }) {
  const moveTask = useProjectsStore((state) => state.moveTask);
  const setError = useProjectsStore((state) => state.setError);
  const [activeTask, setActiveTask] = useState(null);
  const locked = isBoardLocked(projectStatus);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } })
  );

  const columns = partitionTasksByStatus(tasks);

  function findTask(taskId) {
    return tasks.find((t) => Number(t.id) === Number(taskId));
  }

  function getColumnTaskIds(status) {
    return (columns[status] || []).map((t) => t.id);
  }

  async function handleDragEnd(event) {
    const { active, over } = event;
    setActiveTask(null);

    if (!over || locked) return;

    const task = findTask(active.id);
    if (!task) return;

    const overStatus = over.data?.current?.status || over.id;
    const targetStatus = ['TODO', 'IN_PROGRESS', 'DONE'].includes(overStatus)
      ? overStatus
      : task.status;

    // The card is normally non-draggable when blocked, so this catches the stale
    // case: someone else added a blocker since our last fetch. Refusing here beats
    // an optimistic move that the server 409s a moment later.
    if (targetStatus !== 'TODO' && isTaskBlocked(task)) {
      setError('Task is blocked by unfinished dependencies');
      return;
    }

    const targetColumn = [...(columns[targetStatus] || [])].filter(
      (t) => Number(t.id) !== Number(task.id)
    );

    let afterTaskId = null;
    let beforeTaskId = null;

    if (over.data?.current?.task) {
      const overTask = over.data.current.task;
      const overIndex = targetColumn.findIndex((t) => Number(t.id) === Number(overTask.id));
      if (overIndex >= 0) {
        beforeTaskId = overTask.id;
        if (overIndex > 0) {
          afterTaskId = targetColumn[overIndex - 1]?.id ?? null;
        }
      }
    } else if (targetColumn.length > 0) {
      afterTaskId = targetColumn[targetColumn.length - 1].id;
    }

    if (task.status === targetStatus && !afterTaskId && !beforeTaskId && over.id === task.status) {
      return;
    }

    try {
      await moveTask(projectId, task.id, {
        status: targetStatus,
        afterTaskId,
        beforeTaskId,
      });
    } catch {
      // moveTask rolls back the optimistic splice and sets the store error,
      // which ProjectDetail renders as a banner.
    }
  }

  return (
    <div
      className={`flex min-h-0 flex-1 flex-col p-6 ${
        locked ? 'pointer-events-none opacity-60' : ''
      }`}
    >
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={(e) => setActiveTask(findTask(e.active.id))}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setActiveTask(null)}
      >
        <div className="grid min-h-0 flex-1 grid-cols-3 gap-4">
          {TASK_COLUMNS.map((col) => (
            <KanbanColumn
              key={col.status}
              column={col}
              tasks={columns[col.status] || []}
              onTaskClick={onTaskClick}
              isDragActive={!!activeTask}
            />
          ))}
        </div>

        <DragOverlay>
          {activeTask ? (
            <KanbanTaskCard task={activeTask} isDragOverlay />
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}

export default KanbanBoard;
