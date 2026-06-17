import {
  AVATAR_SIZE_CLASSES,
  getAvatarVariantByUserId,
  getInitials,
} from '../../utils/userDisplay';

function UserAvatar({
  user,
  userId,
  name,
  avatarUrl,
  size = 'md',
  className = '',
  onClick,
}) {
  const resolvedId = userId ?? user?.id;
  const resolvedName = name ?? user?.name;
  const resolvedAvatar = avatarUrl ?? user?.avatar;
  const initials = getInitials(resolvedName);
  const variantClass = getAvatarVariantByUserId(resolvedId);
  const sizeClass = AVATAR_SIZE_CLASSES[size] || AVATAR_SIZE_CLASSES.md;

  const sharedClass = `shrink-0 rounded-full object-cover ${sizeClass} ${className}`.trim();
  const isInteractive = typeof onClick === 'function';

  if (resolvedAvatar) {
    if (isInteractive) {
      return (
        <button
          type="button"
          onClick={onClick}
          className={`overflow-hidden p-0 ${sharedClass}`}
          aria-label={resolvedName || 'User avatar'}
        >
          <img src={resolvedAvatar} alt={resolvedName || 'User'} className="h-full w-full object-cover" />
        </button>
      );
    }

    return (
      <img
        src={resolvedAvatar}
        alt={resolvedName || 'User'}
        className={sharedClass}
      />
    );
  }

  const initialsClass = `flex items-center justify-center rounded-full font-semibold ${sizeClass} ${variantClass} ${className}`.trim();

  if (isInteractive) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={initialsClass}
        aria-label={resolvedName || 'User avatar'}
      >
        {initials}
      </button>
    );
  }

  return <div className={initialsClass}>{initials}</div>;
}

export default UserAvatar;
