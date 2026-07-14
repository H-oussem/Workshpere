import { useNavigate } from 'react-router-dom';
import useAuthStore from '../../store/authStore';
import useMessagesStore from '../../store/messagesStore';
import {
  getChannelSubtitle,
  getChannelTitle,
  getUnreadChannels,
} from '../../utils/channelDisplay';
import DashboardEmptyState from './DashboardEmptyState';
import DashboardWidget from './DashboardWidget';

function UnreadMessagesWidget() {
  const navigate = useNavigate();
  const userId = useAuthStore((s) => s.user?.id);
  const channels = useMessagesStore((s) => s.channels);
  const isLoadingChannels = useMessagesStore((s) => s.isLoadingChannels);
  const hasFetchedChannels = useMessagesStore((s) => s.hasFetchedChannels);
  const setActiveChannel = useMessagesStore((s) => s.setActiveChannel);
  const openNewMessageModal = useMessagesStore((s) => s.openNewMessageModal);
  const unread = getUnreadChannels(channels, { limit: 5 });
  const isLoading = (isLoadingChannels || !hasFetchedChannels) && channels.length === 0;

  async function handleRowClick(channelId) {
    await setActiveChannel(channelId);
    navigate('/messages');
  }

  return (
    <DashboardWidget title="Unread Messages" footerLabel="View messages →" footerTo="/messages">
      {isLoading && channels.length === 0 ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="h-10 animate-pulse rounded-lg bg-stone-100" />
          ))}
        </div>
      ) : unread.length === 0 ? (
        <DashboardEmptyState
          icon="messages"
          title="Inbox zero"
          description="No unread conversations."
          actionLabel="+ New Message"
          onAction={openNewMessageModal}
          showAction
        />
      ) : (
        <div className="flex flex-col gap-1">
          {unread.map((channel) => (
            <button
              key={channel.id}
              type="button"
              onClick={() => handleRowClick(channel.id)}
              className="flex w-full items-start justify-between gap-2 rounded-lg px-2 py-2 text-left transition-colors hover:bg-warm-surface"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-accent-warm" aria-hidden="true" />
                  <p className="truncate text-sm font-medium text-ink-primary">
                    {getChannelTitle(channel, userId)}
                  </p>
                </div>
                <p className="truncate pl-4 text-xs text-ink-muted">
                  {getChannelSubtitle(channel, userId)}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-accent-warm px-2 py-0.5 text-xs font-semibold text-white">
                {channel.unreadCount}
              </span>
            </button>
          ))}
        </div>
      )}
    </DashboardWidget>
  );
}

export default UnreadMessagesWidget;
