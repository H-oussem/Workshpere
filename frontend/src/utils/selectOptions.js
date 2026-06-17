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

export function formatPriorityLabel(priority) {
  return formatPriority(priority);
}
