import { create } from 'zustand';
import * as messagesService from '../services/messages.service';
import * as aiService from '../services/ai.service';
import {
  connectSocket,
  disconnectSocket,
  emitChannelJoin,
  emitChannelLeave,
  emitTypingStart,
  emitTypingStop,
  rejoinActiveChannel as socketRejoinActiveChannel,
  waitForSocketConnected,
} from '../services/socket.service';
import { normalizeMessage } from '../utils/messageUtils';
import { getCallEventPreview } from '../components/messages/CallSystemMessage';
import { dedupeDmChannels } from '../utils/channelDisplay';
import { isAudioAttachment } from '../utils/fileDisplay';
import useAuthStore from './authStore';
import useNotificationsStore from './notificationsStore';
import useDashboardStore from './dashboardStore';
import useSocketStore from './socketStore';

const MESSAGE_LIMIT = 50;
const CLIENT_TYPING_EXPIRY_MS = 5000; // slightly under the server's 6s safety-net timeout

function getLastMessagePreview(message) {
  if (message?.type === 'CALL_EVENT' || message?.callLogId != null) {
    return getCallEventPreview(message);
  }
  if (message?.content?.trim()) return message.content;
  if (message?.attachments?.some((a) => isAudioAttachment(a.fileType))) return '🎤 Voice message';
  if (message?.attachments?.length) return 'Attachment';
  return '';
}

function buildLastMessage(message) {
  return {
    id: message.id,
    content: getLastMessagePreview(message),
    senderId: message.senderId ?? message.userId,
    createdAt: message.createdAt,
    type: message.type,
    callLogId: message.callLogId,
    callLog: message.callLog,
  };
}

function dedupeMessages(messages) {
  const seen = new Set();
  return messages.filter((msg) => {
    if (seen.has(msg.id)) return false;
    seen.add(msg.id);
    return true;
  });
}

function sortChannelsByUpdatedAt(channels) {
  return [...channels].sort(
    (a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)
  );
}

function sortPinnedFirstMessages(messages) {
  const pinned = messages
    .filter((m) => m.isPinned)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const unpinned = messages
    .filter((m) => !m.isPinned)
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  return [...pinned, ...unpinned];
}

function usesPinnedFirstSort(channel) {
  return (
    channel?.type === 'ANNOUNCEMENT' ||
    channel?.type === 'GROUP' ||
    channel?.type === 'DM'
  );
}

function upsertChannel(channels, channel) {
  const idx = channels.findIndex((c) => Number(c.id) === Number(channel.id));
  if (idx === -1) {
    return sortChannelsByUpdatedAt([channel, ...channels]);
  }
  const next = [...channels];
  next[idx] = { ...next[idx], ...channel };
  return sortChannelsByUpdatedAt(next);
}

function applyMessageDeleted(state, { id, channelId }, fetchChannelsFallback) {
  const cId = Number(channelId);
  const messageId = Number(id);
  const cached = state.messagesByChannelId[cId];
  const filtered = cached ? cached.filter((m) => Number(m.id) !== messageId) : null;

  let channels = state.channels;
  const channel = channels.find((c) => Number(c.id) === cId);

  if (channel?.lastMessage?.id === messageId) {
    if (filtered?.length) {
      const last = filtered[filtered.length - 1];
      channels = channels.map((c) =>
        Number(c.id) === cId
          ? {
              ...c,
              lastMessage: buildLastMessage(last),
            }
          : c
      );
    } else {
      channels = channels.map((c) =>
        Number(c.id) === cId ? { ...c, lastMessage: null } : c
      );
      if (fetchChannelsFallback) {
        queueMicrotask(fetchChannelsFallback);
      }
    }
  }

  return {
    messagesByChannelId: filtered
      ? { ...state.messagesByChannelId, [cId]: filtered }
      : state.messagesByChannelId,
    channels,
  };
}

const useMessagesStore = create((set, get) => ({
  channels: [],
  activeChannelId: null,
  messagesByChannelId: {},
  hasMoreByChannelId: {},
  isLoadingChannels: false,
  isLoadingMessages: false,
  hasFetchedChannels: false,
  isSending: false,
  error: null,
  isSocketInitialized: false,
  isNewMessageModalOpen: false,
  isGroupMembersModalOpen: false,
  groupMembersModalChannelId: null,
  typingByChannelId: {},
  replyTarget: null,
  isSummarizing: false,
  channelSummary: null,
  isExtractingTask: false,
  extractedTask: null,
  isSuggestingReplies: false,
  replySuggestions: [],

  clearError: () => set({ error: null }),

  clearChannelSummary: () => set({ channelSummary: null, isSummarizing: false }),
  clearExtractedTask: () => set({ extractedTask: null, isExtractingTask: false }),
  clearReplySuggestions: () => set({ replySuggestions: [], isSuggestingReplies: false }),

  summarizeChannel: async (channelId) => {
    set({ isSummarizing: true, channelSummary: null });
    try {
      const { summary } = await aiService.summarizeChannel(channelId);
      set({ isSummarizing: false, channelSummary: summary });
      return summary;
    } catch (err) {
      set({
        isSummarizing: false,
        error: err.response?.data?.error || 'Failed to summarize channel',
      });
      throw err;
    }
  },

  extractTaskFromMessage: async (messageId) => {
    // Errors deliberately aren't written to the shared `error` field here —
    // ExtractedTaskModal.jsx doesn't read it (it shows its own generic message),
    // so doing so only duplicated this into MessageThread.jsx's persistent,
    // non-dismissing banner for no reason. Re-thrown so the caller can still react.
    set({ isExtractingTask: true, extractedTask: null });
    try {
      const task = await aiService.extractTaskFromMessage(messageId);
      set({ isExtractingTask: false, extractedTask: task });
      return task;
    } catch (err) {
      set({ isExtractingTask: false });
      throw err;
    }
  },

  suggestReplies: async (channelId) => {
    // Same reasoning as extractTaskFromMessage above — MessageComposer.jsx already
    // shows this error locally (sendError), so it shouldn't also duplicate into
    // MessageThread.jsx's shared, persistent error banner.
    set({ isSuggestingReplies: true, replySuggestions: [] });
    try {
      const { suggestions } = await aiService.suggestReplies(channelId);
      set({ isSuggestingReplies: false, replySuggestions: suggestions });
      return suggestions;
    } catch (err) {
      set({ isSuggestingReplies: false });
      throw err;
    }
  },

  setReplyTarget: (target) => set({ replyTarget: target }),
  clearReplyTarget: () => set({ replyTarget: null }),

  updateMemberStatus: (userId, status) => {
    const uid = Number(userId);
    set((state) => ({
      channels: state.channels.map((channel) => {
        if (!channel.members?.length) return channel;
        return {
          ...channel,
          members: channel.members.map((member) => {
            const memberUserId = Number(member.userId ?? member.user?.id);
            if (memberUserId !== uid || !member.user) return member;
            return { ...member, user: { ...member.user, status } };
          }),
        };
      }),
    }));
  },

  openNewMessageModal: () => set({ isNewMessageModalOpen: true }),
  closeNewMessageModal: () => set({ isNewMessageModalOpen: false }),

  openGroupMembersModal: (channelId) =>
    set({
      isGroupMembersModalOpen: true,
      groupMembersModalChannelId: Number(channelId),
    }),
  closeGroupMembersModal: () =>
    set({ isGroupMembersModalOpen: false, groupMembersModalChannelId: null }),

  addGroupMember: async (channelId, userId) => {
    const cId = Number(channelId);
    const uid = Number(userId);
    const snapshot = get().channels.find((c) => Number(c.id) === cId);

    try {
      const member = await messagesService.addChannelMember(cId, uid);
      set((state) => ({
        channels: state.channels.map((c) => {
          if (Number(c.id) !== cId) return c;
          const exists = (c.members || []).some((m) => Number(m.userId) === uid);
          if (exists) return c;
          return {
            ...c,
            members: [...(c.members || []), member],
          };
        }),
      }));
      return member;
    } catch (err) {
      if (snapshot) {
        try {
          const channel = await messagesService.getChannelById(cId);
          set((state) => ({ channels: upsertChannel(state.channels, channel) }));
        } catch {
          // Keep optimistic state cleared on next fetch
        }
      }
      throw err;
    }
  },

  removeGroupMember: async (channelId, userId) => {
    const cId = Number(channelId);
    const uid = Number(userId);
    const authUserId = useAuthStore.getState().user?.id;
    const snapshot = get().channels;

    set((state) => ({
      channels: state.channels
        .map((c) => {
          if (Number(c.id) !== cId) return c;
          return {
            ...c,
            members: (c.members || []).filter((m) => Number(m.userId) !== uid),
          };
        })
        .filter((c) => !(Number(c.id) === cId && Number(uid) === Number(authUserId))),
    }));

    if (Number(uid) === Number(authUserId) && Number(get().activeChannelId) === cId) {
      emitChannelLeave(cId);
      set({ activeChannelId: null });
      get().closeGroupMembersModal();
    }

    try {
      const result = await messagesService.removeChannelMember(cId, uid);
      return result;
    } catch (err) {
      set({ channels: snapshot });
      throw err;
    }
  },

  handleMemberRemovedFromChannel: (channelId, userId) => {
    const cId = Number(channelId);
    const uid = Number(userId);
    const authUserId = useAuthStore.getState().user?.id;

    if (Number(uid) === Number(authUserId)) {
      emitChannelLeave(cId);
    }

    if (Number(uid) === Number(authUserId)) {
      set((state) => {
        const nextMessages = { ...state.messagesByChannelId };
        delete nextMessages[cId];

        return {
          channels: state.channels.filter((c) => Number(c.id) !== cId),
          messagesByChannelId: nextMessages,
          activeChannelId:
            Number(state.activeChannelId) === cId ? null : state.activeChannelId,
          isGroupMembersModalOpen:
            Number(state.groupMembersModalChannelId) === cId
              ? false
              : state.isGroupMembersModalOpen,
          groupMembersModalChannelId:
            Number(state.groupMembersModalChannelId) === cId
              ? null
              : state.groupMembersModalChannelId,
          error:
            Number(state.activeChannelId) === cId
              ? 'You were removed from this group'
              : state.error,
        };
      });
      return;
    }

    set((state) => ({
      channels: state.channels.map((c) => {
        if (Number(c.id) !== cId) return c;
        return {
          ...c,
          members: (c.members || []).filter((m) => Number(m.userId) !== uid),
        };
      }),
    }));
  },

  createGroup: async (name, memberIds) => {
    const { createGroupChannel } = await import('../services/messages.service');
    const channel = await createGroupChannel(name, memberIds);
    set((state) => ({
      channels: upsertChannel(state.channels, { ...channel, unreadCount: 0 }),
    }));
    await get().setActiveChannel(channel.id);
    set({ isNewMessageModalOpen: false });
    return channel;
  },

  rejoinActiveChannel: () => {
    const { activeChannelId } = get();
    socketRejoinActiveChannel(activeChannelId);
  },

  resetSession: () => {
    const { activeChannelId } = get();
    if (activeChannelId) {
      emitChannelLeave(activeChannelId);
    }
    disconnectSocket();
    set({
      channels: [],
      activeChannelId: null,
      messagesByChannelId: {},
      hasMoreByChannelId: {},
      isLoadingChannels: false,
      isLoadingMessages: false,
      isSending: false,
      error: null,
      isSocketInitialized: false,
      typingByChannelId: {},
      replyTarget: null,
    });
  },

  deactivateChannel: () => {
    const { activeChannelId } = get();
    if (!activeChannelId) return;
    emitChannelLeave(activeChannelId);
    emitTypingStop(activeChannelId);
    set({ activeChannelId: null, replyTarget: null });
  },

  fetchChannels: async () => {
    if (!get().hasFetchedChannels) set({ isLoadingChannels: true });
    set({ error: null });
    try {
      const channels = await messagesService.getChannels();
      const userId = useAuthStore.getState().user?.id;
      const deduped = userId != null ? dedupeDmChannels(channels, userId) : channels;
      set({
        channels: sortChannelsByUpdatedAt(deduped),
        isLoadingChannels: false,
        hasFetchedChannels: true,
      });
    } catch {
      set({ isLoadingChannels: false, hasFetchedChannels: true, error: 'Failed to load conversations' });
    }
  },

  openDm: async (userId) => {
    try {
      const { channel } = await messagesService.openDm(userId);
      set((state) => ({
        channels: upsertChannel(state.channels, channel),
      }));
      await get().setActiveChannel(channel.id);
      return channel;
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to open conversation';
      set({ error: msg });
      return null;
    }
  },

  setActiveChannel: async (channelId) => {
    const id = Number(channelId);
    const { activeChannelId, messagesByChannelId } = get();

    if (activeChannelId === id) return;

    if (activeChannelId) {
      emitChannelLeave(activeChannelId);
      emitTypingStop(activeChannelId);
    }

    set((state) => ({
      activeChannelId: id,
      replyTarget: null,
      channels: state.channels.map((c) =>
        Number(c.id) === id ? { ...c, unreadCount: 0 } : c
      ),
    }));

    emitChannelJoin(id);

    const activeChannel = get().channels.find((c) => Number(c.id) === id);
    if (activeChannel?.type === 'DM') {
      try {
        const fresh = await messagesService.getChannelById(id);
        set((state) => ({
          channels: state.channels.map((c) =>
            Number(c.id) === id ? { ...c, ...fresh, unreadCount: 0 } : c
          ),
        }));
      } catch {
        // Non-blocking — stale peer lastReadAt until next fetch
      }
    }

    try {
      await messagesService.markChannelRead(id);
    } catch {
      // Non-blocking — optimistic clear already applied
    }

    if (!messagesByChannelId[id]?.length) {
      await get().fetchMessages(id, { loadMore: false });
    }
  },

  fetchMessages: async (channelId, { loadMore = false } = {}) => {
    const id = Number(channelId);
    set({ isLoadingMessages: true, error: null });

    try {
      const { messagesByChannelId } = get();
      const existing = messagesByChannelId[id] || [];

      const params = { limit: MESSAGE_LIMIT };
      if (loadMore && existing.length > 0) {
        params.beforeMessageId = existing[0].id;
      }

      const fetched = await messagesService.getMessages(id, params);
      const channel = get().channels.find((c) => Number(c.id) === id);
      const chronological = usesPinnedFirstSort(channel)
          ? sortPinnedFirstMessages(fetched)
          : [...fetched].reverse();

      set((state) => {
        let merged = loadMore
          ? dedupeMessages([...chronological, ...existing])
          : dedupeMessages(chronological);

        if (usesPinnedFirstSort(channel) && loadMore) {
          merged = sortPinnedFirstMessages(merged);
        }

        return {
          messagesByChannelId: {
            ...state.messagesByChannelId,
            [id]: merged,
          },
          hasMoreByChannelId: {
            ...state.hasMoreByChannelId,
            [id]: fetched.length === MESSAGE_LIMIT,
          },
          isLoadingMessages: false,
        };
      });
    } catch {
      set({ isLoadingMessages: false, error: 'Failed to load messages' });
    }
  },

  sendMessage: async ({ content = '', attachments = [] } = {}) => {
    const { activeChannelId, replyTarget } = get();
    if (!activeChannelId) return null;

    const trimmed = content.trim();
    const hasAttachments = Array.isArray(attachments) && attachments.length > 0;
    if (!trimmed && !hasAttachments) return null;

    set({ isSending: true, error: null });
    try {
      const authUserId = useAuthStore.getState().user?.id;
      const rawMessage = await messagesService.sendMessage(activeChannelId, {
        content: trimmed,
        attachments,
        replyToId: replyTarget?.id,
      });
      const message = normalizeMessage(rawMessage);
      set({ replyTarget: null });

      if (
        authUserId != null &&
        message.senderId != null &&
        Number(message.senderId) !== Number(authUserId)
      ) {
        await useAuthStore.getState().checkAuth();
      }

      set((state) => {
        const existing = state.messagesByChannelId[activeChannelId] || [];
        const messages = existing.some((m) => m.id === message.id)
          ? existing.map((m) => (m.id === message.id ? message : m))
          : [...existing, message];

        const currentChannel = state.channels.find(
          (c) => Number(c.id) === Number(activeChannelId)
        );

        return {
          messagesByChannelId: {
            ...state.messagesByChannelId,
            [activeChannelId]: messages,
          },
          channels: upsertChannel(state.channels, {
            ...currentChannel,
            lastMessage: buildLastMessage(message),
            updatedAt: message.createdAt,
            unreadCount: 0,
          }),
          isSending: false,
        };
      });

      return message;
    } catch (err) {
      const message = err.response?.data?.error || err.message || 'Failed to send message';
      set({ isSending: false, error: message });
      throw err;
    }
  },

  pinMessage: async (messageId, pinned) => {
    const id = Number(messageId);
    const { activeChannelId, messagesByChannelId, channels } = get();
    if (!activeChannelId) return null;

    const channelId = Number(activeChannelId);
    const existing = messagesByChannelId[channelId] || [];
    const previous = existing.find((m) => Number(m.id) === id);
    if (!previous) return null;

    const channel = channels.find((c) => Number(c.id) === channelId);
    const pinSorted = usesPinnedFirstSort(channel);

    const optimistic = existing.map((m) =>
      Number(m.id) === id ? { ...m, isPinned: pinned } : m
    );
    const nextMessages = pinSorted
      ? sortPinnedFirstMessages(optimistic)
      : optimistic;

    set((state) => ({
      messagesByChannelId: {
        ...state.messagesByChannelId,
        [channelId]: nextMessages,
      },
    }));

    try {
      const updated = await messagesService.setMessagePinned(id, pinned);
      const normalized = normalizeMessage(updated);

      set((state) => {
        const current = state.messagesByChannelId[channelId] || [];
        const merged = current.map((m) =>
          Number(m.id) === id ? { ...m, ...normalized, isPinned: pinned } : m
        );
        return {
          messagesByChannelId: {
            ...state.messagesByChannelId,
            [channelId]: pinSorted ? sortPinnedFirstMessages(merged) : merged,
          },
        };
      });

      if (channel?.type === 'ANNOUNCEMENT') {
        useDashboardStore.getState().fetchPinnedAnnouncements();
      }
      return normalized;
    } catch (err) {
      set((state) => ({
        messagesByChannelId: {
          ...state.messagesByChannelId,
          [channelId]: existing,
        },
        error: err.response?.data?.error || 'Failed to update pin',
      }));
      throw err;
    }
  },

  editMessage: async (messageId, content) => {
    const id = Number(messageId);
    const { activeChannelId, messagesByChannelId, channels } = get();
    if (!activeChannelId) return null;

    const channelId = Number(activeChannelId);
    const existing = messagesByChannelId[channelId] || [];
    const previous = existing.find((m) => Number(m.id) === id);
    if (!previous) return null;

    const currentChannel = channels.find((c) => Number(c.id) === channelId);
    const isLastMessage = currentChannel?.lastMessage?.id === id;

    const optimistic = existing.map((m) =>
      Number(m.id) === id ? { ...m, content, editedAt: new Date().toISOString() } : m
    );

    set((state) => ({
      messagesByChannelId: {
        ...state.messagesByChannelId,
        [channelId]: optimistic,
      },
      channels: isLastMessage
        ? upsertChannel(state.channels, {
            ...currentChannel,
            lastMessage: { ...currentChannel.lastMessage, content },
          })
        : state.channels,
    }));

    try {
      const updated = await messagesService.editMessage(id, content);
      const normalized = normalizeMessage(updated);

      set((state) => {
        const current = state.messagesByChannelId[channelId] || [];
        const merged = current.map((m) =>
          Number(m.id) === id ? { ...m, ...normalized } : m
        );
        const chan = state.channels.find((c) => Number(c.id) === channelId);
        const stillLast = chan?.lastMessage?.id === id;

        return {
          messagesByChannelId: {
            ...state.messagesByChannelId,
            [channelId]: merged,
          },
          channels: stillLast
            ? upsertChannel(state.channels, {
                ...chan,
                lastMessage: buildLastMessage(normalized),
              })
            : state.channels,
        };
      });

      return normalized;
    } catch (err) {
      set((state) => ({
        messagesByChannelId: {
          ...state.messagesByChannelId,
          [channelId]: existing,
        },
        channels: isLastMessage
          ? upsertChannel(state.channels, currentChannel)
          : state.channels,
        error: err.response?.data?.error || 'Failed to edit message',
      }));
      throw err;
    }
  },

  toggleReaction: async (messageId, emoji) => {
    const id = Number(messageId);
    const { activeChannelId, messagesByChannelId } = get();
    if (!activeChannelId) return null;

    const channelId = Number(activeChannelId);
    const existing = messagesByChannelId[channelId] || [];
    const previous = existing.find((m) => Number(m.id) === id);
    if (!previous) return null;

    const authUserId = useAuthStore.getState().user?.id;
    const prevReactions = previous.reactions || [];
    const mine = prevReactions.find((r) => Number(r.userId) === Number(authUserId));

    let optimisticReactions;
    if (mine && mine.emoji === emoji) {
      optimisticReactions = prevReactions.filter((r) => Number(r.userId) !== Number(authUserId));
    } else if (mine) {
      optimisticReactions = prevReactions.map((r) =>
        Number(r.userId) === Number(authUserId) ? { ...r, emoji } : r
      );
    } else {
      optimisticReactions = [
        ...prevReactions,
        { id: `temp-${id}-${authUserId}`, emoji, userId: authUserId },
      ];
    }

    const optimistic = existing.map((m) =>
      Number(m.id) === id ? { ...m, reactions: optimisticReactions } : m
    );
    set((state) => ({
      messagesByChannelId: { ...state.messagesByChannelId, [channelId]: optimistic },
    }));

    try {
      const result = await messagesService.setMessageReaction(id, emoji);
      set((state) => {
        const current = state.messagesByChannelId[channelId] || [];
        const merged = current.map((m) =>
          Number(m.id) === id ? { ...m, reactions: result.reactions } : m
        );
        return { messagesByChannelId: { ...state.messagesByChannelId, [channelId]: merged } };
      });
      return result;
    } catch (err) {
      set((state) => ({
        messagesByChannelId: { ...state.messagesByChannelId, [channelId]: existing },
        error: err.response?.data?.error || 'Failed to update reaction',
      }));
      throw err;
    }
  },

  deleteMessage: async (messageId) => {
    const id = Number(messageId);
    const { activeChannelId, messagesByChannelId } = get();
    if (!activeChannelId) return null;

    const channelId = Number(activeChannelId);
    const existing = messagesByChannelId[channelId] || [];
    const previous = existing.find((m) => Number(m.id) === id);
    if (!previous) return null;

    const filtered = existing.filter((m) => Number(m.id) !== id);
    set((state) => ({
      ...state,
      ...applyMessageDeleted(
        { ...state, messagesByChannelId: { ...state.messagesByChannelId, [channelId]: filtered } },
        { id, channelId },
        null
      ),
    }));

    try {
      const result = await messagesService.deleteMessage(id);
      return result;
    } catch (err) {
      set((state) => ({
        messagesByChannelId: {
          ...state.messagesByChannelId,
          [channelId]: existing,
        },
        error: err.response?.data?.error || 'Failed to delete message',
      }));
      throw err;
    }
  },

  sendTypingStart: () => {
    const { activeChannelId } = get();
    if (activeChannelId != null) emitTypingStart(activeChannelId);
  },

  sendTypingStop: () => {
    const { activeChannelId } = get();
    if (activeChannelId != null) emitTypingStop(activeChannelId);
  },

  initGlobalSocket: () => {
    if (get().isSocketInitialized) {
      if (useSocketStore.getState().status !== 'connected') {
        get().retryGlobalSocket();
      }
      return;
    }
    get().connectGlobalSocket();
  },

  connectGlobalSocket: async () => {
    try {
      const sock = await connectSocket({
      getActiveChannelId: () => get().activeChannelId,

      onChannelNew: (channel) => {
        set((state) => {
          const exists = state.channels.some(
            (c) => Number(c.id) === Number(channel.id)
          );
          if (exists) return state;
          return {
            channels: sortChannelsByUpdatedAt([channel, ...state.channels]),
          };
        });
      },

      onChannelMemberAdded: ({ channelId, member }) => {
        const cId = Number(channelId);
        const uid = Number(member?.userId);
        if (Number.isNaN(cId) || Number.isNaN(uid)) return;

        set((state) => ({
          channels: state.channels.map((c) => {
            if (Number(c.id) !== cId) return c;
            const exists = (c.members || []).some((m) => Number(m.userId) === uid);
            if (exists) return c;
            return {
              ...c,
              members: [...(c.members || []), member],
            };
          }),
        }));
      },

      onChannelMemberRemoved: ({ channelId, userId }) => {
        get().handleMemberRemovedFromChannel(channelId, userId);
      },

      onMessageNew: (message) => {
        const authUserId = useAuthStore.getState().user?.id;
        const normalized = normalizeMessage(message);
        if (normalized.senderId == null) return;

        const channelId = Number(normalized.channelId);
        const { activeChannelId } = get();
        const isActive = Number(activeChannelId) === channelId;
        const isOwn = Number(normalized.senderId) === Number(authUserId);

        set((state) => {
          const existing = state.messagesByChannelId[channelId] || [];
          const messages = existing.some((m) => m.id === normalized.id)
            ? existing
            : [...existing, normalized];

          const channelIndex = state.channels.findIndex(
            (c) => Number(c.id) === channelId
          );
          let channels = [...state.channels];

          if (channelIndex >= 0) {
            const ch = channels[channelIndex];
            channels[channelIndex] = {
              ...ch,
              lastMessage: buildLastMessage(normalized),
              updatedAt: normalized.createdAt,
              unreadCount: isActive || isOwn ? 0 : (ch.unreadCount || 0) + 1,
            };
            channels = sortChannelsByUpdatedAt(channels);
          } else {
            channels = sortChannelsByUpdatedAt([
              {
                id: channelId,
                type: 'DM',
                name: null,
                updatedAt: normalized.createdAt,
                lastMessage: buildLastMessage(normalized),
                unreadCount: isActive || isOwn ? 0 : 1,
              },
              ...channels,
            ]);
            queueMicrotask(() => {
              get().fetchChannels();
            });
          }

          return {
            messagesByChannelId: {
              ...state.messagesByChannelId,
              [channelId]: messages,
            },
            channels,
          };
        });
      },

      onChannelReadUpdate: ({ channelId, userId: readUserId, lastReadAt }) => {
        const authUserId = useAuthStore.getState().user?.id;
        const channelIdNum = Number(channelId);
        const readerId = Number(readUserId);

        set((state) => ({
          channels: state.channels.map((c) => {
            if (Number(c.id) !== channelIdNum) return c;

            if (readerId === Number(authUserId)) {
              return {
                ...c,
                unreadCount: 0,
                members: (c.members || []).map((m) =>
                  Number(m.userId) === readerId ? { ...m, lastReadAt } : m
                ),
              };
            }

            if (c.type === 'DM') {
              return {
                ...c,
                members: (c.members || []).map((m) =>
                  Number(m.userId) === readerId ? { ...m, lastReadAt } : m
                ),
              };
            }

            return c;
          }),
        }));
      },

      onSessionError: (err) => {
        set({ error: err?.error || 'Connection error' });
        setTimeout(() => {
          if (get().error) {
            get().clearError();
          }
        }, 4000);
      },

      onNotificationReceive: (notification) => {
        useNotificationsStore.getState().pushNotification(notification);
        useDashboardStore.getState().handleSocketNotification(notification);
      },

      onMessagePinned: ({ id, channelId, isPinned }) => {
        const cId = Number(channelId);
        const messageId = Number(id);
        if (Number.isNaN(cId) || Number.isNaN(messageId)) return;

        const { channels } = get();
        const channel = channels.find((c) => Number(c.id) === cId);
        const pinSorted = usesPinnedFirstSort(channel);

        set((state) => {
          const cached = state.messagesByChannelId[cId];
          if (!cached) return state;

          const updated = cached.map((m) =>
            Number(m.id) === messageId ? { ...m, isPinned: Boolean(isPinned) } : m
          );

          return {
            messagesByChannelId: {
              ...state.messagesByChannelId,
              [cId]: pinSorted ? sortPinnedFirstMessages(updated) : updated,
            },
          };
        });

        if (channel?.type === 'ANNOUNCEMENT') {
          useDashboardStore.getState().fetchPinnedAnnouncements();
        }
      },

      onMessageEdited: ({ id, channelId, content, editedAt }) => {
        const cId = Number(channelId);
        const messageId = Number(id);
        if (Number.isNaN(cId) || Number.isNaN(messageId)) return;

        set((state) => {
          const cached = state.messagesByChannelId[cId];
          const chan = state.channels.find((c) => Number(c.id) === cId);
          const stillLast = chan?.lastMessage?.id === messageId;

          return {
            messagesByChannelId: cached
              ? {
                  ...state.messagesByChannelId,
                  [cId]: cached.map((m) =>
                    Number(m.id) === messageId ? { ...m, content, editedAt } : m
                  ),
                }
              : state.messagesByChannelId,
            channels: stillLast
              ? upsertChannel(state.channels, {
                  ...chan,
                  lastMessage: { ...chan.lastMessage, content },
                })
              : state.channels,
          };
        });
      },

      onTypingUpdate: ({ channelId, userId, isTyping }) => {
        const cId = Number(channelId);
        const uid = Number(userId);
        if (Number.isNaN(cId) || Number.isNaN(uid)) return;

        set((state) => {
          const channelTyping = { ...(state.typingByChannelId[cId] || {}) };
          if (isTyping) {
            channelTyping[uid] = Date.now() + CLIENT_TYPING_EXPIRY_MS;
          } else {
            delete channelTyping[uid];
          }
          return { typingByChannelId: { ...state.typingByChannelId, [cId]: channelTyping } };
        });
      },

      onMessageReactionUpdated: ({ messageId, channelId, reactions }) => {
        const cId = Number(channelId);
        const mId = Number(messageId);
        if (Number.isNaN(cId) || Number.isNaN(mId)) return;

        set((state) => {
          const cached = state.messagesByChannelId[cId];
          if (!cached) return state;

          return {
            messagesByChannelId: {
              ...state.messagesByChannelId,
              [cId]: cached.map((m) => (Number(m.id) === mId ? { ...m, reactions } : m)),
            },
          };
        });
      },

      onMessageDeleted: ({ id, channelId }) => {
        const cId = Number(channelId);
        const messageId = Number(id);
        if (Number.isNaN(cId) || Number.isNaN(messageId)) return;

        set((state) => ({
          ...state,
          ...applyMessageDeleted(state, { id: messageId, channelId: cId }, () => {
            get().fetchChannels();
          }),
        }));
      },
    });
      await waitForSocketConnected(sock);
      set({ isSocketInitialized: true });
    } catch {
      set({ isSocketInitialized: false });
    }
  },

  retryGlobalSocket: async () => {
    set({ isSocketInitialized: false });
    disconnectSocket();
    await get().connectGlobalSocket();
  },
}));

export function selectTypingUserIds(state, channelId, currentUserId) {
  const cId = Number(channelId);
  const channelTyping = state.typingByChannelId[cId] || {};
  const now = Date.now();
  return Object.entries(channelTyping)
    .filter(([uid, expiresAt]) => expiresAt > now && Number(uid) !== Number(currentUserId))
    .map(([uid]) => Number(uid));
}

export default useMessagesStore;
