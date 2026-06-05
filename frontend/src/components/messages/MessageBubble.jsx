function formatMessageTime(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function MessageBubble({ message, isOwn }) {
  return (
    <div className={`flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[75%] rounded-2xl px-4 py-2.5 ${
          isOwn
            ? 'rounded-br-md bg-accent-warm text-white'
            : 'rounded-bl-md bg-warm-surface text-ink-primary'
        }`}
      >
        {!isOwn && message.sender?.name && (
          <p className="mb-1 text-xs font-medium text-ink-muted">{message.sender.name}</p>
        )}
        <p className="whitespace-pre-wrap break-words text-sm">{message.content}</p>
        <p
          className={`mt-1 text-right text-[10px] ${
            isOwn ? 'text-white/70' : 'text-ink-muted'
          }`}
        >
          {formatMessageTime(message.createdAt)}
        </p>
      </div>
    </div>
  );
}

export default MessageBubble;
