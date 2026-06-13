import MessageAttachments from './MessageAttachments';
import MentionText from './MentionText';

function formatMessageTime(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function MessageBubble({ message, isOwn, channelMembers = [] }) {
  const hasText = Boolean(message.content?.trim());
  const hasAttachments = message.attachments?.length > 0;

  return (
    <div className={`flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
      <div className={`flex max-w-[75%] flex-col ${isOwn ? 'items-end' : 'items-start'}`}>
        {!isOwn && message.sender?.name && (
          <p className="mb-1 px-0.5 text-xs font-medium text-ink-muted">{message.sender.name}</p>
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

        <p className="mt-1 px-0.5 text-[10px] text-ink-muted">
          {formatMessageTime(message.createdAt)}
        </p>
      </div>
    </div>
  );
}

export default MessageBubble;
