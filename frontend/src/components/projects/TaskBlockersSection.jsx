import { useMemo } from 'react';
import SelectMenu from '../shared/SelectMenu';
import { buildBlockerOptions } from '../../utils/selectOptions';
import useProjectsStore from '../../store/projectsStore';

function BlockerChip({ blocker, onOpen, onRemove, canManage, locked, isSavingTask }) {
  const done = blocker.status === 'DONE';

  return (
    <li
      className={`flex items-center gap-1.5 rounded-full border px-2 py-1 text-xs ${
        done
          ? 'border-stone-200/60 bg-warm-surface text-ink-muted'
          : 'border-semantic-warning/40 bg-semantic-warning/10 text-semantic-warning'
      }`}
    >
      <button
        type="button"
        onClick={() => onOpen(blocker.id)}
        className={`max-w-[10rem] truncate hover:underline ${done ? 'line-through' : ''}`}
        title={blocker.title}
      >
        {blocker.title}
      </button>

      {canManage && !locked && (
        <button
          type="button"
          onClick={() => onRemove(blocker.id)}
          disabled={isSavingTask}
          aria-label={`Remove blocker ${blocker.title}`}
          className="text-ink-muted transition-colors hover:text-semantic-error disabled:opacity-60"
        >
          ✕
        </button>
      )}
    </li>
  );
}

function TaskBlockersSection({ projectId, task, tasks, canManage, locked, isSavingTask }) {
  const addDependency = useProjectsStore((state) => state.addDependency);
  const removeDependency = useProjectsStore((state) => state.removeDependency);
  const openTaskDrawer = useProjectsStore((state) => state.openTaskDrawer);

  const blockers = task.blockedBy || [];
  const options = useMemo(() => buildBlockerOptions(tasks, task), [tasks, task]);

  // Dependencies are between top-level tasks only, matching the server's rule.
  if (task.parentTaskId != null) return null;

  async function handleAdd(value) {
    if (!value || locked) return;
    try {
      await addDependency(projectId, task.id, Number(value));
    } catch {
      // Store surfaces the error through the banner.
    }
  }

  async function handleRemove(blockerId) {
    try {
      await removeDependency(projectId, task.id, blockerId);
    } catch {
      // Store surfaces the error through the banner.
    }
  }

  return (
    <div className="space-y-2 border-b border-stone-200/60 p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Blocked by</p>

      {blockers.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5">
          {blockers.map((d) => (
            <BlockerChip
              key={d.blockerId}
              blocker={d.blocker}
              onOpen={(id) => openTaskDrawer(id, projectId)}
              onRemove={handleRemove}
              canManage={canManage}
              locked={locked}
              isSavingTask={isSavingTask}
            />
          ))}
        </ul>
      ) : (
        <p className="text-xs text-ink-muted">Nothing blocking this task.</p>
      )}

      {canManage && !locked && options.length > 1 && (
        <SelectMenu
          value=""
          onChange={handleAdd}
          options={options}
          disabled={isSavingTask}
          size="sm"
          className="w-full"
          ariaLabel="Add a blocking task"
        />
      )}
    </div>
  );
}

export default TaskBlockersSection;
