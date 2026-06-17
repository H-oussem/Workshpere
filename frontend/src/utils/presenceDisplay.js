export const PRESENCE_STATUS_COLORS = {
  AVAILABLE: 'bg-status-available',
  BUSY: 'bg-status-busy',
  MEETING: 'bg-status-meeting',
  REMOTE: 'bg-status-remote',
  OFFLINE: 'bg-status-offline',
};

export const ALL_STATUS_LABELS = {
  AVAILABLE: 'Available',
  BUSY: 'Busy',
  MEETING: 'In a Meeting',
  REMOTE: 'Remote',
  OFFLINE: 'Offline',
};

export const OVERRIDE_STATUS_OPTIONS = [
  { value: 'BUSY', label: ALL_STATUS_LABELS.BUSY, dotClass: PRESENCE_STATUS_COLORS.BUSY },
  { value: 'MEETING', label: ALL_STATUS_LABELS.MEETING, dotClass: PRESENCE_STATUS_COLORS.MEETING },
  { value: 'REMOTE', label: ALL_STATUS_LABELS.REMOTE, dotClass: PRESENCE_STATUS_COLORS.REMOTE },
];

export function formatPresenceLabel(status) {
  return ALL_STATUS_LABELS[status] ?? ALL_STATUS_LABELS.OFFLINE;
}

export function isOverrideStatus(status) {
  return ['BUSY', 'MEETING', 'REMOTE'].includes(status);
}
