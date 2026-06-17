import { getChannelTitle } from './channelDisplay';
import { getCallEventPreview } from '../components/messages/CallSystemMessage';

function toTimestamp(value) {
  if (!value) return 0;
  return new Date(value).getTime();
}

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

export function buildRecentActivity({
  channels = [],
  tasksByProjectId = {},
  projects = [],
  upcomingEvents = [],
  notifications = [],
  pinnedAnnouncements = [],
  userId,
  limit = 12,
}) {
  const items = [];
  const projectNameById = new Map(
    projects.map((project) => [Number(project.id), project.name])
  );

  channels.forEach((channel) => {
    const lastMessage = channel.lastMessage;
    const timestamp = lastMessage?.createdAt || channel.updatedAt;
    if (!timestamp) return;

    const subtitle = (() => {
      if (!lastMessage) return 'New activity';
      if (lastMessage.type === 'CALL_EVENT' || lastMessage.callLogId != null) {
        return getCallEventPreview(lastMessage);
      }
      return lastMessage.content ? lastMessage.content.slice(0, 80) : 'New activity';
    })();

    items.push({
      id: `channel-${channel.id}-${timestamp}`,
      type: 'MESSAGE',
      title: getChannelTitle(channel, userId),
      subtitle,
      timestamp,
      channelId: channel.id,
    });
  });

  Object.entries(tasksByProjectId).forEach(([projectId, tasks]) => {
    (tasks || []).forEach((task) => {
      if (!task.updatedAt) return;
      items.push({
        id: `task-${task.id}-${task.updatedAt}`,
        type: 'TASK_UPDATED',
        title: task.title,
        subtitle: projectNameById.get(Number(projectId)) || 'Project',
        timestamp: task.updatedAt,
        taskId: task.id,
        projectId: Number(projectId),
      });
    });
  });

  upcomingEvents.forEach((event) => {
    if (!event.startTime) return;
    items.push({
      id: `event-${event.id}-${event.startTime}`,
      type: 'EVENT_UPCOMING',
      title: event.title,
      subtitle: event.type?.replace(/_/g, ' ') || 'Event',
      timestamp: event.startTime,
      eventId: event.id,
    });
  });

  notifications.forEach((notification) => {
    if (!notification.createdAt) return;
    let title = notification.title || notification.message || 'Notification';
    let subtitle = notification.body || notification.type?.replace(/_/g, ' ') || '';

    if (notification.type === 'CHAT_MENTION') {
      title = notification.channelName
        ? `Mentioned in ${notification.channelName}`
        : 'Chat mention';
      subtitle = notification.preview || subtitle;
    }

    items.push({
      id: `notification-${notification.id || notification.createdAt}`,
      type: notification.type || 'NOTIFICATION',
      title,
      subtitle,
      timestamp: notification.createdAt,
      channelId: notification.channelId,
      notification,
    });
  });

  pinnedAnnouncements.forEach((message) => {
    if (!message.createdAt) return;
    items.push({
      id: `announcement-${message.id}`,
      type: 'ANNOUNCEMENT',
      title: 'Pinned announcement',
      subtitle: message.content?.slice(0, 80) || 'Company update',
      timestamp: message.createdAt,
      announcementId: message.id,
    });
  });

  return items
    .sort((a, b) => toTimestamp(b.timestamp) - toTimestamp(a.timestamp))
    .slice(0, limit)
    .map((item) => ({
      ...item,
      relativeTime: formatRelativeTime(item.timestamp),
    }));
}

export const ACTIVITY_TYPE_META = {
  MESSAGE: { icon: 'messages', dotClass: 'bg-accent-warm' },
  TASK_UPDATED: { icon: 'projects', dotClass: 'bg-status-remote' },
  EVENT_UPCOMING: { icon: 'calendar', dotClass: 'bg-status-meeting' },
  MEETING_INVITE: { icon: 'calendar', dotClass: 'bg-status-meeting' },
  TASK_ASSIGNED: { icon: 'projects', dotClass: 'bg-status-available' },
  ANNOUNCEMENT: { icon: 'bell', dotClass: 'bg-accent-warm' },
  CHAT_MENTION: { icon: 'messages', dotClass: 'bg-accent-warm' },
  NOTIFICATION: { icon: 'bell', dotClass: 'bg-stone-400' },
};
