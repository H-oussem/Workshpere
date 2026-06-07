import useAuthStore from '../../store/authStore';
import ChannelListItem from './ChannelListItem';

function ChannelListSection({
  title,
  channels,
  activeChannelId,
  onSelect,
  emptyMessage,
  showCreate,
  onCreate,
}) {
  const userRole = useAuthStore((state) => state.user?.role);
  const currentUserId = useAuthStore((state) => state.user?.id);
  const canCreate = showCreate && (userRole === 'ADMIN' || userRole === 'MANAGER');

  return (
    <section className="mb-4">
      <div className="mb-1 flex items-center justify-between px-3">
        <h3 className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
          {title}
        </h3>
        {canCreate && (
          <button
            type="button"
            onClick={onCreate}
            className="text-base leading-none text-ink-muted transition-colors hover:text-ink-primary"
            aria-label={`Create ${title.toLowerCase()}`}
          >
            +
          </button>
        )}
      </div>

      {channels.length === 0 ? (
        <p className="px-3 py-2 text-xs text-ink-muted">{emptyMessage}</p>
      ) : (
        <div className="flex flex-col gap-0.5">
          {channels.map((channel) => {
            const isActive = Number(activeChannelId) === Number(channel.id);
            return (
              <div
                key={channel.id}
                className={
                  isActive
                    ? '[&_button]:bg-warm-surface [&_button]:text-accent-warm'
                    : '[&_button]:text-ink-muted [&_button]:hover:bg-warm-surface/50 [&_button]:hover:text-ink-primary'
                }
              >
                <ChannelListItem
                  channel={channel}
                  currentUserId={currentUserId}
                  isActive={isActive}
                  onSelect={onSelect}
                />
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default ChannelListSection;
