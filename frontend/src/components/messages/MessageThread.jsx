import { useEffect, useState } from 'react';
import useAuthStore from '../../store/authStore';
import useMessagesStore from '../../store/messagesStore';
import {
  canLeaveGroup,
  canManageGroupMembers,
  formatStatusLabel,
  getChannelTitle,
  getDmPeer,
  getDmPeerLastReadAt,
} from '../../utils/channelDisplay';
import CallButton from '../calls/CallButton';
import ConfirmDialog from '../shared/ConfirmDialog';
import MessageStream from '../shared/MessageStream';
import ChannelSummaryModal from './ChannelSummaryModal';
import ExtractedTaskModal from './ExtractedTaskModal';
import { isAudioAttachment } from '../../utils/fileDisplay';

const STATUS_COLORS = {
  AVAILABLE: 'bg-status-available',
  BUSY: 'bg-status-busy',
  MEETING: 'bg-status-meeting',
  REMOTE: 'bg-status-remote',
  OFFLINE: 'bg-status-offline',
};

const EMPTY_MESSAGES = [];

function MessageThread({ channelId, showMobileBack = false }) {
  const user = useAuthStore((state) => state.user);
  const channels = useMessagesStore((state) => state.channels);
  const messages = useMessagesStore(
    (state) => state.messagesByChannelId[channelId] ?? EMPTY_MESSAGES
  );
  const isSending = useMessagesStore((state) => state.isSending);
  const isLoadingMessages = useMessagesStore((state) => state.isLoadingMessages);
  const sendMessage = useMessagesStore((state) => state.sendMessage);
  const fetchMessages = useMessagesStore((state) => state.fetchMessages);
  const hasMore = useMessagesStore(
    (state) => state.hasMoreByChannelId[channelId] ?? false
  );
  const error = useMessagesStore((state) => state.error);

  const channel = channels.find((c) => Number(c.id) === Number(channelId));
  const title = getChannelTitle(channel, user?.id);
  const peer = channel?.type === 'DM' ? getDmPeer(channel, user?.id) : null;
  const isPeerSuspended = peer?.membershipStatus === 'SUSPENDED';
  const statusColor = isPeerSuspended
    ? 'bg-semantic-warning'
    : STATUS_COLORS[peer?.status] || STATUS_COLORS.OFFLINE;
  const isAnnouncement = channel?.type === 'ANNOUNCEMENT';
  const canPostAnnouncement = user?.role === 'ADMIN' || user?.role === 'MANAGER';
  const canPin =
    (isAnnouncement && canPostAnnouncement) ||
    channel?.type === 'DM' ||
    (channel?.type === 'GROUP' &&
      (user?.role === 'ADMIN' ||
        user?.role === 'MANAGER' ||
        Number(channel.createdBy) === Number(user?.id)));
  const isReadOnly = isAnnouncement && !canPostAnnouncement;
  const layoutVariant = channel?.type === 'DM' ? 'dm' : 'group';
  const peerLastReadAt =
    channel?.type === 'DM' ? getDmPeerLastReadAt(channel, user?.id) : null;
  const channelMembers = (channel?.members || [])
    .map((m) => m.user)
    .filter(Boolean);
  const pinMessage = useMessagesStore((state) => state.pinMessage);
  const deleteMessage = useMessagesStore((state) => state.deleteMessage);
  const editMessage = useMessagesStore((state) => state.editMessage);
  const toggleReaction = useMessagesStore((state) => state.toggleReaction);
  const setReplyTarget = useMessagesStore((state) => state.setReplyTarget);
  const openGroupMembersModal = useMessagesStore((state) => state.openGroupMembersModal);
  const removeGroupMember = useMessagesStore((state) => state.removeGroupMember);
  const deactivateChannel = useMessagesStore((state) => state.deactivateChannel);
  const summarizeChannel = useMessagesStore((state) => state.summarizeChannel);
  const clearChannelSummary = useMessagesStore((state) => state.clearChannelSummary);
  const extractTaskFromMessage = useMessagesStore((state) => state.extractTaskFromMessage);
  const clearExtractedTask = useMessagesStore((state) => state.clearExtractedTask);

  const [pendingDeleteId, setPendingDeleteId] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [pendingLeave, setPendingLeave] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [isSummaryModalOpen, setIsSummaryModalOpen] = useState(false);
  const [isExtractedTaskModalOpen, setIsExtractedTaskModalOpen] = useState(false);

  // Reset any AI results left over from the previous channel — otherwise
  // reopening either modal here could briefly show stale content.
  useEffect(() => {
    clearChannelSummary();
    clearExtractedTask();
    setIsSummaryModalOpen(false);
    setIsExtractedTaskModalOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelId]);

  const canDeleteMessage = (msg) =>
    msg.type !== 'CALL_EVENT' &&
    msg.callLogId == null &&
    (Number(msg.senderId ?? msg.userId) === Number(user?.id) || user?.role === 'ADMIN');

  const canEditMessage = (msg) =>
    msg.type !== 'CALL_EVENT' &&
    msg.callLogId == null &&
    Number(msg.senderId ?? msg.userId) === Number(user?.id);

  const canExtractTask = (msg) =>
    msg.type !== 'CALL_EVENT' &&
    Boolean(msg.content?.trim()) &&
    (user?.role === 'ADMIN' || user?.role === 'MANAGER');

  const handleSend = async (payload) => {
    await sendMessage(payload);
  };

  const handleEditMessage = (messageId, content) => editMessage(messageId, content);

  const handleLoadMore = async () => {
    await fetchMessages(channelId, { loadMore: true });
  };

  const handlePinToggle = async (messageId, isPinned) => {
    await pinMessage(messageId, !isPinned);
  };

  const handleDeleteRequest = (messageId) => {
    setPendingDeleteId(messageId);
  };

  const handleReactionToggle = (messageId, emoji) => {
    toggleReaction(messageId, emoji);
  };

  const handleReply = (message) => {
    const preview =
      message.content?.trim() ||
      (message.type === 'CALL_EVENT'
        ? 'Call'
        : message.attachments?.length > 0
          ? message.attachments.every((a) => isAudioAttachment(a.fileType))
            ? '🎤 Voice message'
            : '📎 Attachment'
          : '');
    setReplyTarget({
      id: message.id,
      senderName: message.sender?.name || 'Unknown',
      preview,
    });
  };

  const handleSummarizeChannel = () => {
    setIsSummaryModalOpen(true);
    summarizeChannel(channelId).catch(() => {
      // Error surfaced via store; modal shows it
    });
  };

  const handleCloseSummaryModal = () => {
    setIsSummaryModalOpen(false);
    clearChannelSummary();
  };

  const handleExtractTask = (messageId) => {
    setIsExtractedTaskModalOpen(true);
    extractTaskFromMessage(messageId).catch(() => {
      // Error surfaced via store; modal shows it
    });
  };

  const handleCloseExtractedTaskModal = () => {
    setIsExtractedTaskModalOpen(false);
  };

  const handleCancelDelete = () => {
    if (!isDeleting) setPendingDeleteId(null);
  };

  const handleConfirmDelete = async () => {
    if (!pendingDeleteId || isDeleting) return;
    setIsDeleting(true);
    try {
      await deleteMessage(pendingDeleteId);
      setPendingDeleteId(null);
    } catch {
      // Error surfaced via store
    } finally {
      setIsDeleting(false);
    }
  };

  const handleConfirmLeave = async () => {
    if (!user?.id || isLeaving) return;
    setIsLeaving(true);
    try {
      await removeGroupMember(channelId, user.id);
      setPendingLeave(false);
    } catch {
      // Error surfaced via store
    } finally {
      setIsLeaving(false);
    }
  };

  const showManageMembers = canManageGroupMembers(channel, user);
  const showLeaveGroup = channel?.type === 'GROUP' && canLeaveGroup(channel);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-center gap-3 border-b border-stone-200/60 bg-card-base px-4 py-3">
        {showMobileBack && (
          <button
            type="button"
            onClick={() => deactivateChannel()}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-warm-surface hover:text-ink-primary lg:hidden"
            aria-label="Back to channel list"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5" aria-hidden="true">
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
          </button>
        )}
        <div className="relative shrink-0">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-warm-surface text-sm font-semibold text-ink-primary">
            {title.slice(0, 2).toUpperCase()}
          </div>
          {peer && (
            <span
              title={isPeerSuspended ? 'Suspended' : undefined}
              className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-card-base ${statusColor}`}
            />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-base font-semibold text-ink-primary">
            {title}
          </h1>
          {isPeerSuspended ? (
            <p className="text-xs font-medium text-semantic-warning">Suspended</p>
          ) : (
            peer?.status && (
              <p className="text-xs text-ink-muted">{formatStatusLabel(peer.status)}</p>
            )
          )}
          {channel?.type === 'GROUP' && (
            <p className="text-xs text-ink-muted">Group channel</p>
          )}
          {channel?.type === 'ANNOUNCEMENT' && (
            <p className="text-xs text-ink-muted">Announcements</p>
          )}
        </div>
        {peer && (
          <CallButton peerId={peer.id} peerName={peer.name} />
        )}
        {messages.length > 0 && (
          <button
            type="button"
            onClick={handleSummarizeChannel}
            className="shrink-0 rounded-lg border border-stone-200/60 px-3 py-1.5 text-xs font-medium text-ink-primary hover:bg-warm-surface"
          >
            Summarize
          </button>
        )}
        {showManageMembers && (
          <button
            type="button"
            onClick={() => openGroupMembersModal(channelId)}
            className="shrink-0 rounded-lg border border-stone-200/60 px-3 py-1.5 text-xs font-medium text-ink-primary hover:bg-warm-surface"
          >
            Members
          </button>
        )}
        {showLeaveGroup && (
          <button
            type="button"
            onClick={() => setPendingLeave(true)}
            className="shrink-0 rounded-lg border border-stone-200/60 px-3 py-1.5 text-xs font-medium text-semantic-error hover:bg-semantic-error/5"
          >
            Leave group
          </button>
        )}
      </header>

      {isPeerSuspended && (
        <p className="border-b border-stone-200/60 bg-semantic-warning/10 px-4 py-2 text-sm text-semantic-warning">
          {peer?.name || 'This member'} has been suspended from this workspace and won't see new messages until reinstated.
        </p>
      )}

      {error && (
        <p className="border-b border-stone-200/60 bg-semantic-error/5 px-4 py-2 text-sm text-semantic-error">
          {error}
        </p>
      )}

      <MessageStream
        items={messages}
        currentUserId={user?.id}
        onSend={handleSend}
        isLoading={isLoadingMessages}
        isSending={isSending}
        isReadOnly={isReadOnly}
        layoutVariant={layoutVariant}
        channelType={channel?.type}
        showAttachments
        peerLastReadAt={peerLastReadAt}
        hasMore={hasMore}
        onLoadMore={handleLoadMore}
        isLoadingMore={isLoadingMessages}
        emptyMessage="No messages yet. Start the conversation."
        channelMembers={channelMembers}
        canPin={canPin}
        onPinToggle={handlePinToggle}
        canDeleteMessage={canDeleteMessage}
        onDelete={handleDeleteRequest}
        onReactionToggle={handleReactionToggle}
        onReply={handleReply}
        canEditMessage={canEditMessage}
        onEditMessage={handleEditMessage}
        canExtractTask={canExtractTask}
        onExtractTask={handleExtractTask}
      />

      <ChannelSummaryModal isOpen={isSummaryModalOpen} onClose={handleCloseSummaryModal} />
      <ExtractedTaskModal
        isOpen={isExtractedTaskModalOpen}
        onClose={handleCloseExtractedTaskModal}
      />

      <ConfirmDialog
        isOpen={pendingLeave}
        title="Leave group?"
        message="You will no longer receive messages from this group."
        confirmLabel="Leave group"
        cancelLabel="Stay"
        isDestructive
        isLoading={isLeaving}
        onConfirm={handleConfirmLeave}
        onCancel={() => !isLeaving && setPendingLeave(false)}
      />

      <ConfirmDialog
        isOpen={pendingDeleteId != null}
        title="Delete message?"
        message="This message will be permanently removed for everyone in this channel. This action cannot be undone."
        confirmLabel="Delete message"
        cancelLabel="Keep message"
        isDestructive
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={handleCancelDelete}
      />
    </div>
  );
}

export default MessageThread;
