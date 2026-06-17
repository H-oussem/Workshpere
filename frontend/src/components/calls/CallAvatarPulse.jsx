import UserAvatar from '../shared/UserAvatar';

function CallAvatarPulse({ user, size = 'xl', ringClassName = 'border-accent-warm/40' }) {
  return (
    <div className="relative mx-auto flex h-32 w-32 items-center justify-center">
      <span
        className={`pointer-events-none absolute inset-0 rounded-full border-2 ${ringClassName} animate-call-pulse`}
        aria-hidden="true"
      />
      <span
        className={`pointer-events-none absolute inset-0 rounded-full border-2 ${ringClassName} animate-call-pulse`}
        style={{ animationDelay: '0.4s' }}
        aria-hidden="true"
      />
      <UserAvatar user={user} size={size} className="relative z-10" />
    </div>
  );
}

export default CallAvatarPulse;
