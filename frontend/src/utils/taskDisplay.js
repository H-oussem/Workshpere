export const TASK_COLUMNS = [
  { status: 'TODO', label: 'To Do' },
  { status: 'IN_PROGRESS', label: 'In Progress' },
  { status: 'DONE', label: 'Done' },
];

export function formatTaskStatus(status) {
  const col = TASK_COLUMNS.find((c) => c.status === status);
  return col?.label || status;
}

export function formatPriority(priority) {
  if (!priority) return 'Medium';
  return priority.charAt(0) + priority.slice(1).toLowerCase();
}

export function getPriorityBadgeClass(priority) {
  switch (priority) {
    case 'HIGH':
      return 'bg-semantic-error/10 text-semantic-error';
    case 'LOW':
      return 'bg-stone-200 text-ink-muted';
    default:
      return 'bg-accent-warm/10 text-accent-warm';
  }
}

export function partitionTasksByStatus(tasks) {
  return TASK_COLUMNS.reduce((acc, col) => {
    acc[col.status] = tasks
      .filter((t) => t.status === col.status)
      .sort((a, b) => a.position - b.position);
    return acc;
  }, {});
}

export function computeProgress(taskProgress) {
  const total = taskProgress?.total ?? 0;
  const completed = taskProgress?.completed ?? 0;
  if (total === 0) return 0;
  return Math.round((completed / total) * 100);
}

export function formatDeadline(isoString) {
  if (!isoString) return null;
  const date = new Date(isoString);
  return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}
