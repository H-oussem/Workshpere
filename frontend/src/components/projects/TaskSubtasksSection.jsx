import { useState } from 'react';
import AvatarWithPresence from '../shared/AvatarWithPresence';
import { getSubtaskProgress } from '../../utils/taskDisplay';
import useProjectsStore from '../../store/projectsStore';

function CheckIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className="h-3 w-3" aria-hidden="true">
      <path
        fillRule="evenodd"
        d="M16.7 5.3a1 1 0 010 1.4l-7.5 7.5a1 1 0 01-1.4 0l-3.5-3.5a1 1 0 111.4-1.4l2.8 2.79 6.8-6.79a1 1 0 011.4 0z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function SubtaskRow({ projectId, subtask, canManage, locked, isSavingTask }) {
  const updateTask = useProjectsStore((state) => state.updateTask);
  const deleteTask = useProjectsStore((state) => state.deleteTask);
  const done = subtask.status === 'DONE';

  // Status alone is the one field employees may change, so the toggle stays
  // available to them — only `locked` takes it away.
  async function handleToggle() {
    if (locked || isSavingTask) return;
    await updateTask(projectId, subtask.id, { status: done ? 'TODO' : 'DONE' });
  }

  return (
    <li className="flex items-center gap-2 py-1.5">
      <button
        type="button"
        onClick={handleToggle}
        disabled={locked || isSavingTask}
        aria-label={done ? `Mark ${subtask.title} as not done` : `Mark ${subtask.title} as done`}
        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors disabled:opacity-60 ${
          done
            ? 'border-status-available bg-status-available text-white'
            : 'border-stone-300 bg-warm-surface text-transparent hover:border-accent-warm'
        }`}
      >
        <CheckIcon />
      </button>

      <span
        className={`flex-1 truncate text-sm ${
          done ? 'text-ink-muted line-through' : 'text-ink-primary'
        }`}
      >
        {subtask.title}
      </span>

      {subtask.assignee && <AvatarWithPresence user={subtask.assignee} size="sm" />}

      {canManage && (
        <button
          type="button"
          onClick={() => !locked && deleteTask(projectId, subtask.id)}
          disabled={locked || isSavingTask}
          aria-label={`Delete subtask ${subtask.title}`}
          className="rounded p-0.5 text-ink-muted transition-colors hover:text-semantic-error disabled:opacity-60"
        >
          ✕
        </button>
      )}
    </li>
  );
}

function TaskSubtasksSection({ projectId, task, canManage, locked, isSavingTask }) {
  const createSubtask = useProjectsStore((state) => state.createSubtask);
  const [draft, setDraft] = useState('');

  const subtasks = task.subtasks || [];
  const { completed, total } = getSubtaskProgress(task);

  // A subtask can't itself have subtasks, so the section has nothing to show there.
  if (task.parentTaskId != null) return null;

  async function handleAdd(e) {
    e.preventDefault();
    const title = draft.trim();
    if (!title || locked) return;
    try {
      await createSubtask(projectId, task.id, { title });
      setDraft('');
    } catch {
      // Store surfaces the error through the banner.
    }
  }

  return (
    <div className="space-y-2 border-b border-stone-200/60 p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Subtasks</p>
        {total > 0 && (
          <span className="text-xs text-ink-muted">
            {completed}/{total}
          </span>
        )}
      </div>

      {subtasks.length > 0 ? (
        <ul className="divide-y divide-stone-200/60">
          {subtasks.map((subtask) => (
            <SubtaskRow
              key={subtask.id}
              projectId={projectId}
              subtask={subtask}
              canManage={canManage}
              locked={locked}
              isSavingTask={isSavingTask}
            />
          ))}
        </ul>
      ) : (
        <p className="text-xs text-ink-muted">No subtasks yet.</p>
      )}

      {canManage && !locked && (
        <form onSubmit={handleAdd} className="flex gap-2 pt-1">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Add a subtask"
            maxLength={200}
            className="w-full rounded-lg border border-stone-200/60 bg-warm-surface px-3 py-1.5 text-sm focus:border-accent-warm focus:outline-none focus:ring-2 focus:ring-accent-warm/20"
          />
          <button
            type="submit"
            disabled={!draft.trim() || isSavingTask}
            className="shrink-0 rounded-lg bg-accent-warm px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
          >
            Add
          </button>
        </form>
      )}
    </div>
  );
}

export default TaskSubtasksSection;
