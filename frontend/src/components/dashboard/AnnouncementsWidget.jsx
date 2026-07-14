import { useNavigate } from 'react-router-dom';
import useDashboardStore from '../../store/dashboardStore';
import useMessagesStore from '../../store/messagesStore';
import DashboardEmptyState from './DashboardEmptyState';
import DashboardWidget from './DashboardWidget';

function formatRelativeTime(isoString) {
  if (!isoString) return '';
  const diff = Date.now() - new Date(isoString).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function AnnouncementsWidget() {
  const navigate = useNavigate();
  const pinnedAnnouncements = useDashboardStore((s) => s.pinnedAnnouncements);
  const announcementChannelId = useDashboardStore((s) => s.announcementChannelId);
  const isLoadingAnnouncements = useDashboardStore((s) => s.isLoadingAnnouncements);
  const hasFetchedAnnouncements = useDashboardStore((s) => s.hasFetchedAnnouncements);
  const isLoading = isLoadingAnnouncements || !hasFetchedAnnouncements;
  const setActiveChannel = useMessagesStore((s) => s.setActiveChannel);

  async function handleRowClick() {
    if (announcementChannelId) {
      await setActiveChannel(announcementChannelId);
    }
    navigate('/messages');
  }

  return (
    <DashboardWidget title="Announcements" footerLabel="View messages →" footerTo="/messages">
      {isLoading ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="h-10 animate-pulse rounded-lg bg-stone-100" />
          ))}
        </div>
      ) : pinnedAnnouncements.length === 0 ? (
        <DashboardEmptyState
          icon="bell"
          title="No pinned updates"
          description="Check back for company announcements."
        />
      ) : (
        <div className="flex flex-col gap-1">
          {pinnedAnnouncements.map((message) => (
            <button
              key={message.id}
              type="button"
              onClick={handleRowClick}
              className="flex w-full flex-col gap-0.5 rounded-lg px-2 py-2 text-left transition-colors hover:bg-warm-surface"
            >
              <p className="line-clamp-2 text-sm text-ink-primary">{message.content}</p>
              <span className="text-xs text-ink-muted">
                {message.sender?.name || 'Team'} · {formatRelativeTime(message.createdAt)}
              </span>
            </button>
          ))}
        </div>
      )}
    </DashboardWidget>
  );
}

export default AnnouncementsWidget;
