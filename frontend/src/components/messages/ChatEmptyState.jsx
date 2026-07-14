import EmptyState from '../shared/EmptyState';

function ChatEmptyState() {
  return (
    <EmptyState
      size="page"
      icon="messages"
      title="Select a conversation"
      description="Choose a channel from the sidebar or start a direct message from the employee directory."
      showAction
      actionLabel="Browse directory"
      actionTo="/directory"
    />
  );
}

export default ChatEmptyState;
