import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import useNotificationsStore from '../../store/notificationsStore';
import EmptyState from '../shared/EmptyState';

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

function getNotificationLabel(notification) {
  switch (notification.type) {
    case 'MEETING_INVITE':
      return notification.title || 'Meeting invite';
    case 'TASK_ASSIGNED':
      return notification.title || 'Task assigned';
    case 'CALL_MISSED':
      return notification.callerName
        ? `Missed call from ${notification.callerName}`
        : 'Missed voice call';
    case 'CALL_DECLINED':
      return notification.calleeName
        ? `${notification.calleeName} declined your call`
        : 'Your call was declined';
    case 'ANNOUNCEMENT':
      return notification.title || 'Company announcement';
    case 'CHAT_MENTION':
      return notification.channelName
        ? `Mentioned in ${notification.channelName}`
        : notification.preview || 'You were mentioned';
    case 'DIRECT_MESSAGE':
      return notification.actorName
        ? `Message from ${notification.actorName}`
        : notification.preview || 'New message';
    default:
      return notification.title || notification.type || 'Notification';
  }
}

function NotificationPanel({ isOpen, onClose }) {
  const navigate = useNavigate();
  const notifications = useNotificationsStore((s) => s.notifications);
  const unreadCount = useNotificationsStore((s) => s.unreadCount);
  const markAllRead = useNotificationsStore((s) => s.markAllRead);
  const markRead = useNotificationsStore((s) => s.markRead);
  const hasMore = useNotificationsStore((s) => s.hasMore);
  const isLoadingMore = useNotificationsStore((s) => s.isLoadingMore);
  const loadMoreNotifications = useNotificationsStore((s) => s.loadMoreNotifications);
  const [isMarkingAll, setIsMarkingAll] = useState(false);

  if (!isOpen) return null;

  function handleNotificationClick(notification) {
    if (!notification.readAt && notification.id) {
      markRead(notification.id);
    }
    if (notification.type === 'MEETING_INVITE' && notification.eventId) {
      onClose();
      navigate(`/calendar?eventId=${notification.eventId}`);
      return;
    }
    if (notification.type === 'CALL_MISSED' && notification.callerId) {
      onClose();
      navigate(`/messages?dmUserId=${notification.callerId}`);
      return;
    }
    if (notification.type === 'CALL_DECLINED' && notification.calleeId) {
      onClose();
      navigate(`/messages?dmUserId=${notification.calleeId}`);
      return;
    }
    if (
      (notification.type === 'ANNOUNCEMENT' ||
        notification.type === 'CHAT_MENTION' ||
        notification.type === 'DIRECT_MESSAGE') &&
      notification.channelId
    ) {
      onClose();
      navigate(`/messages?channelId=${notification.channelId}`);
      return;
    }
    if (notification.type === 'TASK_ASSIGNED' && notification.projectId) {
      onClose();
      navigate(`/projects/${notification.projectId}`);
    }
  }

  async function handleMarkAllRead() {
    if (unreadCount === 0 || isMarkingAll) return;
    setIsMarkingAll(true);
    try {
      await markAllRead();
    } finally {
      setIsMarkingAll(false);
    }
  }

  const allRead = unreadCount === 0;
  const markAllLabel = isMarkingAll
    ? 'Marking all read…'
    : allRead
      ? 'All caught up'
      : 'Mark all read';

  return (
    <div className="absolute right-0 top-full z-50 mt-2 w-80 animate-fade-in rounded-lg border border-stone-200/60 bg-card-base shadow-dropdown">
      <div className="border-b border-stone-200/60 px-4 py-3">
        <h3 className="font-display text-sm font-semibold text-ink-primary">Notifications</h3>
      </div>

      <div className="max-h-72 overflow-y-auto">
        {notifications.length === 0 ? (
          <EmptyState
            icon="bell"
            title="No notifications yet"
            description="Updates about mentions, tasks, and meetings will show up here."
          />
        ) : (
          <ul className="py-1">
            {notifications.map((notification) => (
              <li key={notification.id}>
                <button
                  type="button"
                  onClick={() => handleNotificationClick(notification)}
                  className={`flex w-full flex-col gap-0.5 px-4 py-2.5 text-left transition-colors hover:bg-warm-surface ${
                    !notification.readAt ? 'bg-warm-surface/50' : ''
                  }`}
                >
                  <span className="flex items-center gap-2">
                    {!notification.readAt && (
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent-warm" />
                    )}
                    <span className="text-xs font-semibold uppercase tracking-wide text-accent-warm">
                      {notification.type?.replace('_', ' ') || 'Alert'}
                    </span>
                  </span>
                  <span className="text-sm text-ink-primary">
                    {getNotificationLabel(notification)}
                  </span>
                  {notification.actorName && (
                    <span className="text-xs text-ink-muted">from {notification.actorName}</span>
                  )}
                  <span className="text-xs text-ink-muted">
                    {formatRelativeTime(notification.createdAt)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="border-t border-stone-200/60 px-3 py-2.5">
        {hasMore && (
          <button
            type="button"
            onClick={() => loadMoreNotifications()}
            disabled={isLoadingMore}
            className="mb-2 w-full rounded-lg border border-stone-200/60 py-2 text-center text-sm font-medium text-ink-muted transition-colors hover:bg-warm-surface hover:text-ink-primary disabled:cursor-wait disabled:opacity-60"
          >
            {isLoadingMore ? 'Loading older…' : 'Load older'}
          </button>
        )}
        <button
          type="button"
          onClick={handleMarkAllRead}
          disabled={allRead || isMarkingAll}
          aria-busy={isMarkingAll}
          className={`w-full rounded-lg py-2 text-center text-sm font-medium transition-all ${
            allRead
              ? 'cursor-default text-ink-muted'
              : isMarkingAll
                ? 'cursor-wait bg-warm-surface text-accent-warm opacity-80'
                : 'bg-warm-surface/60 text-accent-warm hover:bg-warm-surface hover:text-accent-hover active:scale-[0.98] active:bg-stone-200/50'
          } disabled:pointer-events-none`}
        >
          {markAllLabel}
        </button>
      </div>
    </div>
  );
}

export default NotificationPanel;
