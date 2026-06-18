import { useEffect, useState } from 'react';
import useAuthStore from '../../store/authStore';
import useMessagesStore from '../../store/messagesStore';
import UserPicker from './UserPicker';

function NewMessageModal() {
  const isOpen = useMessagesStore((state) => state.isNewMessageModalOpen);
  const closeNewMessageModal = useMessagesStore((state) => state.closeNewMessageModal);
  const openDm = useMessagesStore((state) => state.openDm);
  const createGroup = useMessagesStore((state) => state.createGroup);
  const currentUserId = useAuthStore((state) => state.user?.id);

  const [activeTab, setActiveTab] = useState('dm');
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [groupName, setGroupName] = useState('');
  const [selectedMemberIds, setSelectedMemberIds] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  useEffect(() => {
    if (!isOpen) return undefined;

    function handleEscape(event) {
      if (event.key === 'Escape') {
        closeNewMessageModal();
      }
    }

    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, closeNewMessageModal]);

  useEffect(() => {
    if (!isOpen) {
      setActiveTab('dm');
      setSelectedUserId(null);
      setGroupName('');
      setSelectedMemberIds([]);
      setIsSubmitting(false);
      setSubmitError(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  function toggleMember(userId) {
    const id = Number(userId);
    setSelectedMemberIds((prev) =>
      prev.includes(id) ? prev.filter((memberId) => memberId !== id) : [...prev, id]
    );
  }

  function handleDmUserToggle(userId) {
    setSelectedUserId(Number(userId));
  }

  async function handleStartConversation() {
    if (!selectedUserId || isSubmitting) return;

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const channel = await openDm(selectedUserId);
      if (channel) {
        closeNewMessageModal();
      }
    } catch (err) {
      setSubmitError(err.response?.data?.error || err.message || 'Failed to open conversation');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleCreateGroup() {
    if (!groupName.trim() || selectedMemberIds.length === 0 || isSubmitting) return;

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      await createGroup(groupName.trim(), selectedMemberIds);
    } catch (err) {
      setSubmitError(err.response?.data?.error || err.message || 'Failed to create group');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-stone-900/40 pt-[10vh] backdrop-blur-sm"
      onClick={closeNewMessageModal}
      role="presentation"
    >
      <div
        className="w-full max-w-lg rounded-xl bg-card-base p-6 shadow-modal animate-scale-in"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-message-title"
      >
        <div className="mb-5 flex items-start justify-between">
          <h2
            id="new-message-title"
            className="font-display text-lg font-semibold text-ink-primary"
          >
            New Message
          </h2>
          <button
            type="button"
            onClick={closeNewMessageModal}
            className="rounded-lg p-1 text-ink-muted transition-colors hover:bg-warm-surface hover:text-ink-primary"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <div className="mb-4 flex gap-1 rounded-lg bg-card-base p-1">
          <button
            type="button"
            onClick={() => setActiveTab('dm')}
            className={`flex-1 rounded-lg px-3 py-2 text-sm transition-colors ${
              activeTab === 'dm'
                ? 'bg-warm-surface font-medium text-ink-primary'
                : 'text-ink-muted hover:text-ink-primary'
            }`}
          >
            Direct Message
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('group')}
            className={`flex-1 rounded-lg px-3 py-2 text-sm transition-colors ${
              activeTab === 'group'
                ? 'bg-warm-surface font-medium text-ink-primary'
                : 'text-ink-muted hover:text-ink-primary'
            }`}
          >
            Create Group
          </button>
        </div>

        {activeTab === 'dm' ? (
          <>
            <UserPicker
              multiSelect={false}
              selectedIds={selectedUserId != null ? [selectedUserId] : []}
              onToggle={handleDmUserToggle}
              excludeIds={currentUserId != null ? [currentUserId] : []}
            />
            <button
              type="button"
              onClick={handleStartConversation}
              disabled={!selectedUserId || isSubmitting}
              className="mt-4 w-full rounded-lg bg-accent-warm px-4 py-2 text-sm text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              Start conversation
            </button>
          </>
        ) : (
          <>
            <label className="mb-1 block text-sm font-medium text-ink-primary" htmlFor="group-name">
              Group name
            </label>
            <input
              id="group-name"
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              maxLength={100}
              className="mb-4 w-full rounded-lg border border-stone-200/60 bg-warm-surface px-3 py-2 text-sm text-ink-primary"
            />
            <UserPicker
              multiSelect
              selectedIds={selectedMemberIds}
              onToggle={toggleMember}
              onChangeSelectedIds={setSelectedMemberIds}
              excludeIds={currentUserId != null ? [currentUserId] : []}
            />
            <button
              type="button"
              onClick={handleCreateGroup}
              disabled={!groupName.trim() || selectedMemberIds.length === 0 || isSubmitting}
              className="mt-4 w-full rounded-lg bg-accent-warm px-4 py-2 text-sm text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              Create group
            </button>
          </>
        )}

        {submitError && (
          <p className="mt-3 text-center text-sm text-semantic-error">{submitError}</p>
        )}
      </div>
    </div>
  );
}

export default NewMessageModal;
