import { Link } from 'react-router-dom';

function ChatEmptyState() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
      <p className="font-display text-xl text-ink-primary">Select a conversation</p>
      <p className="max-w-sm text-sm text-ink-muted">
        Choose a channel from the sidebar or start a direct message from the employee
        directory.
      </p>
      <Link
        to="/directory"
        className="mt-2 rounded-lg bg-accent-warm px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
      >
        Browse directory
      </Link>
    </div>
  );
}

export default ChatEmptyState;
