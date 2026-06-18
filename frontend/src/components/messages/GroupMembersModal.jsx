import { useEffect, useState } from 'react';
import UserPicker from './UserPicker';
import useAuthStore from '../../store/authStore';
import useMessagesStore from '../../store/messagesStore';

function GroupMembersModal() {
  const isOpen = useMessagesStore((state) => state.isGroupMembersModalOpen);
  const channelId = useMessagesStore((state) => state.groupMembersModalChannelId);
  const closeGroupMembersModal = useMessagesStore((state) => state.closeGroupMembersModal);
  const addGroupMember = useMessagesStore((state) => state.addGroupMember);
  const removeGroupMember = useMessagesStore((state) => state.removeGroupMember);
  const channels = useMessagesStore((state) => state.channels);
  const currentUserId = useAuthStore((state) => state.user?.id);

  const [selectedIds, setSelectedIds] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const channel = channels.find((c) => Number(c.id) === Number(channelId));
  const members = channel?.members || [];
  const memberIds = members.map((m) => Number(m.userId));

  useEffect(() => {
    if (!isOpen) {
      setSelectedIds([]);
      setError(null);
      setIsSubmitting(false);
    }
  }, [isOpen]);

  if (!isOpen || !channel) return null;

  async function handleAdd() {
    const toAdd = selectedIds.filter((id) => !memberIds.includes(Number(id)));
    if (!toAdd.length || isSubmitting) return;

    setIsSubmitting(true);
    setError(null);
    try {
      for (const userId of toAdd) {
        await addGroupMember(channelId, userId);
      }
      setSelectedIds([]);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to add member');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRemove(userId) {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setError(null);
    try {
      await removeGroupMember(channelId, userId);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to remove member');
    } finally {
      setIsSubmitting(false);
    }
  }

  function toggleSelect(userId) {
    const id = Number(userId);
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink-primary/30 p-4"
      onClick={closeGroupMembersModal}
      role="presentation"
    >
      <div
        className="w-full max-w-md animate-scale-in rounded-xl border border-stone-200/60 bg-card-base p-6 shadow-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Group members"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-ink-primary">Members</h2>
          <button
            type="button"
            onClick={closeGroupMembersModal}
            className="text-ink-muted hover:text-ink-primary"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <ul className="mb-4 max-h-40 space-y-2 overflow-y-auto">
          {members.map((m) => {
            const isCreator = Number(channel.createdBy) === Number(m.userId);
            const showRemove =
              Number(m.userId) !== Number(currentUserId) && !isCreator;

            return (
              <li
                key={m.userId}
                className="flex items-center justify-between rounded-lg bg-warm-surface px-3 py-2"
              >
                <span className="text-sm text-ink-primary">
                  {m.user?.name || 'Member'}
                  {isCreator && (
                    <span className="ml-2 text-xs text-ink-muted">(creator)</span>
                  )}
                </span>
                {showRemove && (
                  <button
                    type="button"
                    onClick={() => handleRemove(m.userId)}
                    className="text-xs text-semantic-error hover:underline"
                  >
                    Remove
                  </button>
                )}
              </li>
            );
          })}
        </ul>

        <p className="mb-2 text-xs font-medium text-ink-muted">Add members</p>
        <UserPicker
          selectedIds={selectedIds}
          onToggle={toggleSelect}
          onChangeSelectedIds={setSelectedIds}
          multiSelect
          excludeIds={memberIds}
        />

        {error && <p className="mt-3 text-sm text-semantic-error">{error}</p>}

        <button
          type="button"
          onClick={handleAdd}
          disabled={
            isSubmitting || selectedIds.filter((id) => !memberIds.includes(Number(id))).length === 0
          }
          className="mt-4 w-full rounded-lg bg-accent-warm px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-60"
        >
          Add members
        </button>
      </div>
    </div>
  );
}

export default GroupMembersModal;
