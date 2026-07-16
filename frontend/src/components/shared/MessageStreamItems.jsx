import { useState } from 'react';
import MessageBubble, { EditTextarea } from '../messages/MessageBubble';
import CallSystemMessage from '../messages/CallSystemMessage';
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
    isPinned: item.isPinned,
    editedAt: item.editedAt,
    attachments: item.attachments,
    reactions: item.reactions,
    replyTo: item.replyTo,
    type: item.type,
    callLogId: item.callLogId,
    callLog: item.callLog,
    user,
    userId: item.userId ?? user?.id,
  };
}

function isCallEvent(item) {
  return item.type === 'CALL_EVENT' || item.callLogId != null;
}

function PinButton({ isPinned, onToggle }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      title={isPinned ? 'Unpin message' : 'Pin message'}
      aria-label={isPinned ? 'Unpin message' : 'Pin message'}
      className={`shrink-0 rounded-md p-1 transition-colors ${
        isPinned
          ? 'text-accent-warm hover:bg-accent-warm/10'
          : 'text-ink-muted hover:bg-warm-surface hover:text-accent-warm'
      }`}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-4 w-4"
        aria-hidden="true"
      >
        <path d="M12 17v5" />
        <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v3.76" />
      </svg>
    </button>
  );
}

function EditButton({ onEdit }) {
  return (
    <button
      type="button"
      onClick={onEdit}
      title="Edit message"
      aria-label="Edit message"
      className="shrink-0 rounded-md p-1 text-ink-muted transition-colors hover:bg-warm-surface hover:text-accent-warm"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-4 w-4"
        aria-hidden="true"
      >
        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
      </svg>
    </button>
  );
}

function ExtractTaskButton({ onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="Extract task"
      aria-label="Extract task from message"
      className="shrink-0 rounded-md p-1 text-ink-muted transition-colors hover:bg-warm-surface hover:text-accent-warm"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-4 w-4"
        aria-hidden="true"
      >
        <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
        <rect x="9" y="3" width="6" height="4" rx="1" />
        <path d="m9 14 2 2 4-4" />
      </svg>
    </button>
  );
}

function DeleteButton({ onDelete }) {
  return (
    <button
      type="button"
      onClick={onDelete}
      title="Delete message"
      aria-label="Delete message"
      className="shrink-0 rounded-md p-1 text-ink-muted transition-colors hover:bg-warm-surface hover:text-semantic-error"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-4 w-4"
        aria-hidden="true"
      >
        <path d="M3 6h18" />
        <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
        <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
      </svg>
    </button>
  );
}

function DmItem({
  item,
  currentUserId,
  channelMembers,
  canPin,
  onPinToggle,
  canDelete,
  onDelete,
  peerLastReadAt,
  onReactionToggle,
  onReply,
  onEditMessage,
  canExtract,
  onExtractTask,
}) {
  const message = {
    ...item,
    sender: item.user,
    senderId: item.userId,
  };
  return (
    <MessageBubble
      message={message}
      isOwn={isOwnMessage(message, currentUserId)}
      currentUserId={currentUserId}
      channelMembers={channelMembers}
      canPin={canPin}
      isPinned={Boolean(item.isPinned)}
      onPinToggle={onPinToggle}
      canDelete={canDelete}
      onDelete={onDelete}
      peerLastReadAt={peerLastReadAt}
      showReadReceipt
      onReactionToggle={onReactionToggle}
      onReply={onReply}
      onEditMessage={onEditMessage}
      onExtractTask={canExtract ? onExtractTask : undefined}
    />
  );
}

function MessageItemActions({
  canPin,
  isPinned,
  onPinToggle,
  canDelete,
  onDelete,
  canEdit,
  onEdit,
  canExtract,
  onExtractTask,
  messageId,
}) {
  const showPin = canPin && onPinToggle;
  const showDelete = canDelete && onDelete;
  const showEdit = canEdit && onEdit;
  const showExtract = canExtract && onExtractTask;
  if (!showPin && !showDelete && !showEdit && !showExtract) return null;

  const alwaysVisible = showPin && isPinned;

  return (
    <div
      className={`ml-auto flex shrink-0 items-center gap-0.5 transition-opacity ${
        alwaysVisible ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
      }`}
    >
      {showEdit && <EditButton onEdit={onEdit} />}
      {showExtract && <ExtractTaskButton onClick={() => onExtractTask(messageId)} />}
      {showPin && (
        <PinButton
          isPinned={isPinned}
          onToggle={() => onPinToggle(messageId, isPinned)}
        />
      )}
      {showDelete && <DeleteButton onDelete={() => onDelete(messageId)} />}
    </div>
  );
}

function GroupItem({
  item,
  channelMembers,
  canPin,
  onPinToggle,
  canDelete,
  onDelete,
  canEdit,
  onEditMessage,
  canExtract,
  onExtractTask,
}) {
  const user = item.user;
  const initials = getInitials(user?.name);
  const variant = AVATAR_VARIANTS[Number(user?.id || 0) % 4];
  const [isEditing, setIsEditing] = useState(false);

  return (
    <div className="group flex gap-3">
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
        <div className="mb-1 flex items-center gap-2">
          <span className="truncate text-xs font-semibold text-ink-primary">
            {user?.name || 'Unknown'}
          </span>
          {item.isPinned && (
            <span className="shrink-0 text-[10px] font-medium text-accent-warm">Pinned</span>
          )}
          <span className="shrink-0 text-[10px] text-ink-muted">{formatTime(item.createdAt)}</span>
          {item.editedAt && (
            <span className="shrink-0 text-[10px] text-ink-muted">(edited)</span>
          )}
          {!isEditing && (
            <MessageItemActions
              canPin={canPin}
              isPinned={item.isPinned}
              onPinToggle={onPinToggle}
              canDelete={canDelete}
              onDelete={onDelete}
              canEdit={canEdit}
              onEdit={() => setIsEditing(true)}
              canExtract={canExtract}
              onExtractTask={onExtractTask}
              messageId={item.id}
            />
          )}
        </div>
        {isEditing ? (
          <EditTextarea
            initialValue={item.content || ''}
            onSave={(content) => onEditMessage(item.id, content).then(() => setIsEditing(false))}
            onCancel={() => setIsEditing(false)}
          />
        ) : (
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
        )}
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

function MessageStreamItems({
  items,
  currentUserId,
  layoutVariant,
  channelMembers = [],
  canPin = false,
  onPinToggle,
  canDeleteMessage,
  onDelete,
  peerLastReadAt = null,
  onReactionToggle,
  onReply,
  canEditMessage,
  onEditMessage,
  canExtractTask,
  onExtractTask,
}) {
  return (
    <>
      {items.map((raw) => {
        const item = normalizeItem(raw);
        if (isCallEvent(item)) {
          return <CallSystemMessage key={item.id} item={item} />;
        }
        const canDelete = canDeleteMessage?.(item) ?? false;
        const canEdit = canEditMessage?.(item) ?? false;
        const canExtract = canExtractTask?.(item) ?? false;
        if (layoutVariant === 'dm') {
          return (
            <DmItem
              key={item.id}
              item={item}
              currentUserId={currentUserId}
              channelMembers={channelMembers}
              canPin={canPin}
              onPinToggle={onPinToggle}
              canDelete={canDelete}
              onDelete={onDelete}
              peerLastReadAt={peerLastReadAt}
              onReactionToggle={onReactionToggle}
              onReply={onReply}
              onEditMessage={onEditMessage}
              canExtract={canExtract}
              onExtractTask={onExtractTask}
            />
          );
        }
        if (layoutVariant === 'group') {
          return (
            <GroupItem
              key={item.id}
              item={item}
              channelMembers={channelMembers}
              canPin={canPin}
              onPinToggle={onPinToggle}
              canDelete={canDelete}
              onDelete={onDelete}
              canEdit={canEdit}
              onEditMessage={onEditMessage}
              canExtract={canExtract}
              onExtractTask={onExtractTask}
            />
          );
        }
        return <StandardItem key={item.id} item={item} />;
      })}
    </>
  );
}

export default MessageStreamItems;
