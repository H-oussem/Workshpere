import { TASK_COLUMNS, formatPriority } from './taskDisplay';

export const PROJECT_STATUS_OPTIONS = [
  { value: 'ACTIVE', label: 'Active', dotClass: 'bg-status-available' },
  { value: 'ON_HOLD', label: 'On Hold', dotClass: 'bg-status-busy' },
  { value: 'COMPLETED', label: 'Completed', dotClass: 'bg-stone-400' },
];

export const PRIORITY_OPTIONS = [
  { value: 'LOW', label: 'Low', dotClass: 'bg-stone-300' },
  { value: 'MEDIUM', label: 'Medium', dotClass: 'bg-accent-warm' },
  { value: 'HIGH', label: 'High', dotClass: 'bg-semantic-error' },
];

export const TASK_STATUS_OPTIONS = TASK_COLUMNS.map((col) => {
  const dotClass =
    col.status === 'DONE'
      ? 'bg-status-available'
      : col.status === 'IN_PROGRESS'
        ? 'bg-accent-warm'
        : 'bg-stone-300';
  return { value: col.status, label: col.label, dotClass };
});

export function buildAssigneeOptions(members, includeUnassigned = true) {
  const options = [];

  if (includeUnassigned) {
    options.push({ value: '', label: 'No assignee', avatar: null });
  }

  members.forEach((m) => {
    options.push({
      value: m.userId,
      label: m.user?.name || 'Unknown',
      avatar: m.user?.avatar || null,
    });
  });

  return options;
}

// Candidate blockers for `task`, drawn from the project's top-level tasks.
// Excludes the task itself, blockers it already has, and anything the task already
// blocks (which would cycle). The server re-checks all of this — this only keeps
// the picker from offering choices it would reject.
export function buildBlockerOptions(tasks, task) {
  const taskId = Number(task?.id);
  const existing = new Set((task?.blockedBy || []).map((d) => Number(d.blockerId)));
  const dependents = new Set((task?.blocking || []).map((d) => Number(d.taskId)));

  const options = [{ value: '', label: 'Add a blocking task…' }];

  tasks.forEach((t) => {
    const id = Number(t.id);
    if (id === taskId || existing.has(id) || dependents.has(id)) return;
    options.push({
      value: id,
      label: t.title,
      dotClass: t.status === 'DONE' ? 'bg-status-available' : 'bg-semantic-warning',
    });
  });

  return options;
}

export function formatPriorityLabel(priority) {
  return formatPriority(priority);
}
