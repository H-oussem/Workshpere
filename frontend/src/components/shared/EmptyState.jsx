import { Link } from 'react-router-dom';
import NavIcon from '../layout/NavIcon';

const SIZE_STYLES = {
  compact: {
    wrapper: 'flex flex-col items-center px-2 py-6 text-center',
    iconWrapper:
      'mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-warm-surface text-ink-muted',
    iconClass: 'h-5 w-5',
    titleClass: 'text-sm font-medium text-ink-primary',
    descriptionClass: 'mt-1 max-w-xs text-xs text-ink-muted',
  },
  page: {
    wrapper: 'flex flex-1 flex-col items-center justify-center px-6 py-16 text-center',
    iconWrapper:
      'mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-warm-surface text-ink-muted',
    iconClass: 'h-7 w-7',
    titleClass: 'font-display text-base font-semibold text-ink-primary',
    descriptionClass: 'mt-1 max-w-sm text-sm text-ink-muted',
  },
};

const ACTION_CLASS =
  'mt-4 rounded-lg bg-accent-warm px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover';

function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  actionTo,
  onAction,
  showAction = false,
  size = 'compact',
}) {
  const styles = SIZE_STYLES[size] || SIZE_STYLES.compact;
  const hasAction = showAction && actionLabel && (actionTo || onAction);
  const Title = size === 'page' ? 'h3' : 'p';

  return (
    <div className={styles.wrapper}>
      {icon && (
        <div className={styles.iconWrapper}>
          <NavIcon name={icon} className={styles.iconClass} />
        </div>
      )}
      <Title className={styles.titleClass}>{title}</Title>
      {description && <p className={styles.descriptionClass}>{description}</p>}
      {hasAction && actionTo && (
        <Link to={actionTo} className={ACTION_CLASS}>
          {actionLabel}
        </Link>
      )}
      {hasAction && !actionTo && onAction && (
        <button type="button" onClick={onAction} className={ACTION_CLASS}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export default EmptyState;
