import MessageBubble from '../messages/MessageBubble';
import MentionText from '../messages/MentionText';
import MessageAttachments from '../messages/MessageAttachments';
import { isOwnMessage } from '../../utils/messageUtils';

const AVATAR_VARIANTS = [
  'bg-accent-warm/10 text-accent-warm',
  'bg-stone-200 text-ink-primary',
  'bg-stone-300 text-ink-muted',
  'bg-warm-surface text-ink-primary border border-stone-300',
];

function getInitials(name) {
  if (!name) return '?';
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function formatTime(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function normalizeItem(item) {
  const user = item.user || item.sender;
  return {
    id: item.id,
    content: item.content,
    createdAt: item.createdAt,
    attachments: item.attachments,
    user,
    userId: item.userId ?? user?.id,
  };
}

function DmItem({ item, currentUserId, channelMembers }) {
  const message = {
    ...item,
    sender: item.user,
    senderId: item.userId,
  };
  return (
    <MessageBubble
      message={message}
      isOwn={isOwnMessage(message, currentUserId)}
      channelMembers={channelMembers}
    />
  );
}

function GroupItem({ item, channelMembers }) {
  const user = item.user;
  const initials = getInitials(user?.name);
  const variant = AVATAR_VARIANTS[Number(user?.id || 0) % 4];

  return (
    <div className="flex gap-3">
      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${variant}`}
      >
        {user?.avatar ? (
          <img src={user.avatar} alt={user.name} className="h-8 w-8 rounded-full object-cover" />
        ) : (
          initials
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-baseline gap-2">
          <span className="text-xs font-semibold text-ink-primary">{user?.name || 'Unknown'}</span>
          <span className="text-[10px] text-ink-muted">{formatTime(item.createdAt)}</span>
        </div>
        <div className="rounded-2xl rounded-tl-md bg-warm-surface px-4 py-2.5">
          {item.content ? (
            <MentionText
              content={item.content}
              members={channelMembers}
              className="whitespace-pre-wrap break-words text-sm text-ink-primary"
              mentionClassName="font-medium text-accent-warm"
            />
          ) : null}
          <MessageAttachments attachments={item.attachments} />
        </div>
      </div>
    </div>
  );
}

function StandardItem({ item }) {
  const user = item.user;
  const initials = getInitials(user?.name);
  const variant = AVATAR_VARIANTS[Number(user?.id || 0) % 4];

  return (
    <div className="flex gap-3 border-b border-stone-200/40 pb-3 last:border-0">
      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${variant}`}
      >
        {user?.avatar ? (
          <img src={user.avatar} alt={user.name} className="h-8 w-8 rounded-full object-cover" />
        ) : (
          initials
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-baseline gap-2">
          <span className="text-xs font-semibold text-ink-primary">{user?.name || 'Unknown'}</span>
          <span className="text-[10px] text-ink-muted">{formatTime(item.createdAt)}</span>
        </div>
        {item.content ? (
          <p className="whitespace-pre-wrap break-words text-sm text-ink-primary">{item.content}</p>
        ) : null}
        <MessageAttachments attachments={item.attachments} />
      </div>
    </div>
  );
}

function MessageStreamItems({ items, currentUserId, layoutVariant, channelMembers = [] }) {
  return (
    <>
      {items.map((raw) => {
        const item = normalizeItem(raw);
        if (layoutVariant === 'dm') {
          return (
            <DmItem
              key={item.id}
              item={item}
              currentUserId={currentUserId}
              channelMembers={channelMembers}
            />
          );
        }
        if (layoutVariant === 'group') {
          return <GroupItem key={item.id} item={item} channelMembers={channelMembers} />;
        }
        return <StandardItem key={item.id} item={item} />;
      })}
    </>
  );
}

export default MessageStreamItems;
