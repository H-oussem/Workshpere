import { Link } from 'react-router-dom';
import NavIcon from '../layout/NavIcon';

function DashboardEmptyState({
  icon,
  title,
  description,
  actionLabel,
  actionTo,
  onAction,
  showAction = false,
}) {
  const hasAction = showAction && actionLabel && (actionTo || onAction);

  return (
    <div className="flex flex-col items-center px-2 py-6 text-center">
      {icon && (
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-warm-surface text-ink-muted">
          <NavIcon name={icon} className="h-5 w-5" />
        </div>
      )}
      <p className="text-sm font-medium text-ink-primary">{title}</p>
      {description && (
        <p className="mt-1 max-w-xs text-xs text-ink-muted">{description}</p>
      )}
      {hasAction && actionTo && (
        <Link
          to={actionTo}
          className="mt-4 rounded-lg bg-accent-warm px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
        >
          {actionLabel}
        </Link>
      )}
      {hasAction && !actionTo && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 rounded-lg bg-accent-warm px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export default DashboardEmptyState;
