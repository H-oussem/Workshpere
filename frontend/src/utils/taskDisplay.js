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

// A task is blocked while any of its blockers is unfinished. Mirrors the server's
// rule in tasks.service.js (assertBlockersResolved) — keep the two in step.
export function isTaskBlocked(task) {
  return Boolean(task?.blockedBy?.some((d) => d.blocker?.status !== 'DONE'));
}

export function getUnfinishedBlockers(task) {
  return (task?.blockedBy || []).filter((d) => d.blocker?.status !== 'DONE');
}

export function getSubtaskProgress(task) {
  const subtasks = task?.subtasks || [];
  return {
    completed: subtasks.filter((s) => s.status === 'DONE').length,
    total: subtasks.length,
  };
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

export function isTaskOverdue(deadline, status) {
  if (!deadline || status === 'DONE') return false;
  return new Date(deadline).getTime() < Date.now();
}

export function flattenTasksWithProjectId(tasksByProjectId) {
  const flat = [];
  for (const [projectId, tasks] of Object.entries(tasksByProjectId || {})) {
    for (const task of tasks) {
      flat.push({ ...task, projectId: Number(projectId) });
    }
  }
  return flat;
}

export function getMyAssignedTasks(tasksByProjectId, userId, { limit = 5 } = {}) {
  if (!userId) return [];
  const numericUserId = Number(userId);
  return flattenTasksWithProjectId(tasksByProjectId)
    .filter((t) => Number(t.assigneeId) === numericUserId && t.status !== 'DONE')
    .sort((a, b) => {
      if (!a.deadline && !b.deadline) return 0;
      if (!a.deadline) return 1;
      if (!b.deadline) return -1;
      return new Date(a.deadline) - new Date(b.deadline);
    })
    .slice(0, limit);
}
