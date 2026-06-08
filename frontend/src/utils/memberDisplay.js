export function formatRoleLabel(role) {
  if (!role) return '';
  return role.charAt(0) + role.slice(1).toLowerCase();
}

export function formatLastLogin(isoString) {
  if (!isoString) return 'Never';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Never';

  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (24 * 60 * 60 * 1000));

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays} days ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export const ROLE_BADGE_CLASS = {
  ADMIN: 'bg-accent-warm/10 text-accent-warm',
  MANAGER: 'bg-status-remote/10 text-status-remote',
  EMPLOYEE: 'bg-stone-100 text-ink-muted',
};
