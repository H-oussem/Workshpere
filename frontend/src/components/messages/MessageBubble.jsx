import MessageAttachments from './MessageAttachments';
import MentionText from './MentionText';

function formatMessageTime(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function ReadReceiptTicks({ isRead }) {
  return (
    <span
      className="inline-flex shrink-0 items-center text-ink-muted"
      aria-label={isRead ? 'Read' : 'Sent'}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-3 w-3"
        aria-hidden="true"
      >
        <path d="M20 6 9 17l-5-5" />
      </svg>
      {isRead && (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="-ml-1.5 h-3 w-3"
          aria-hidden="true"
        >
          <path d="M20 6 9 17l-5-5" />
        </svg>
      )}
    </span>
  );
}

function MessageBubble({
  message,
  isOwn,
  channelMembers = [],
  canDelete = false,
  onDelete,
  peerLastReadAt = null,
  showReadReceipt = false,
}) {
  const hasText = Boolean(message.content?.trim());
  const hasAttachments = message.attachments?.length > 0;
  const isRead =
    showReadReceipt &&
    isOwn &&
    peerLastReadAt &&
    new Date(peerLastReadAt) >= new Date(message.createdAt);

  return (
    <div className={`group flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
      <div className={`relative flex max-w-[75%] flex-col ${isOwn ? 'items-end' : 'items-start'}`}>
        {!isOwn && message.sender?.name && (
          <p className="mb-1 px-0.5 text-xs font-medium text-ink-muted">{message.sender.name}</p>
        )}

        {canDelete && onDelete && (
          <button
            type="button"
            onClick={() => onDelete(message.id)}
            title="Delete message"
            aria-label="Delete message"
            className={`absolute -top-1 ${isOwn ? '-left-7' : '-right-7'} rounded-md p-1 text-ink-muted opacity-0 transition-colors group-hover:opacity-100 hover:bg-warm-surface hover:text-semantic-error`}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-3.5 w-3.5"
              aria-hidden="true"
            >
              <path d="M3 6h18" />
              <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
              <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
            </svg>
          </button>
        )}

        {hasText && (
          <div
            className={`rounded-2xl px-4 py-2.5 ${
              isOwn
                ? 'rounded-br-md bg-accent-warm text-white'
                : 'rounded-bl-md bg-warm-surface text-ink-primary'
            }`}
          >
            <MentionText
              content={message.content}
              members={channelMembers}
              className="whitespace-pre-wrap break-words text-sm"
              mentionClassName={isOwn ? 'font-semibold underline decoration-white/40' : 'font-medium text-accent-warm'}
            />
          </div>
        )}

        {hasAttachments && (
          <div className={hasText ? 'mt-1.5' : ''}>
            <MessageAttachments
              attachments={message.attachments}
              variant="natural"
            />
          </div>
        )}

        <div className="mt-1 flex items-center gap-1 px-0.5">
          {showReadReceipt && isOwn && (
            <ReadReceiptTicks isRead={Boolean(isRead)} />
          )}
          <p className="text-[10px] text-ink-muted">
            {formatMessageTime(message.createdAt)}
          </p>
        </div>
      </div>
    </div>
  );
}

export default MessageBubble;
