import { useNavigate } from 'react-router-dom';
import useNotificationsStore from '../../store/notificationsStore';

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
    default:
      return notification.title || notification.type || 'Notification';
  }
}

function NotificationPanel({ isOpen, onClose }) {
  const navigate = useNavigate();
  const notifications = useNotificationsStore((s) => s.notifications);
  const markRead = useNotificationsStore((s) => s.markRead);

  if (!isOpen) return null;

  function handleNotificationClick(notification) {
    if (notification.type === 'MEETING_INVITE' && notification.eventId) {
      onClose();
      navigate(`/calendar?eventId=${notification.eventId}`);
    }
    if (notification.type === 'CALL_MISSED' && notification.callerId) {
      onClose();
      navigate(`/messages?dmUserId=${notification.callerId}`);
    }
  }

  function handleMarkAllRead() {
    markRead();
  }

  return (
    <div className="absolute right-0 top-full z-50 mt-2 w-80 animate-fade-in rounded-lg border border-stone-200/60 bg-card-base shadow-dropdown">
      <div className="border-b border-stone-200/60 px-4 py-3">
        <h3 className="font-display text-sm font-semibold text-ink-primary">Notifications</h3>
      </div>

      <div className="max-h-72 overflow-y-auto">
        {notifications.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-ink-muted">No notifications yet</p>
        ) : (
          <ul className="py-1">
            {notifications.map((notification, index) => (
              <li key={`${notification.type}-${notification.eventId || notification.taskId || notification.callerId || index}`}>
                <button
                  type="button"
                  onClick={() => handleNotificationClick(notification)}
                  className="flex w-full flex-col gap-0.5 px-4 py-2.5 text-left transition-colors hover:bg-warm-surface"
                >
                  <span className="text-xs font-semibold uppercase tracking-wide text-accent-warm">
                    {notification.type?.replace('_', ' ') || 'Alert'}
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

      <div className="border-t border-stone-200/60 px-4 py-2">
        <button
          type="button"
          onClick={handleMarkAllRead}
          className="w-full py-1.5 text-center text-sm font-medium text-accent-warm transition-colors hover:text-accent-hover"
        >
          Mark all read
        </button>
      </div>
    </div>
  );
}

export default NotificationPanel;
