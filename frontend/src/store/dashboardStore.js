import { create } from 'zustand';
import * as calendarService from '../services/calendar.service';
import * as messagesService from '../services/messages.service';
import * as aiService from '../services/ai.service';
import useAuthStore from './authStore';
import useMessagesStore from './messagesStore';
import useProjectsStore from './projectsStore';
import {
  dedupeDmChannels,
  partitionChannelsByType,
} from '../utils/channelDisplay';
import {
  filterTodayEvents,
  getTodayEventsRange,
} from '../utils/eventDisplay';

const useDashboardStore = create((set, get) => ({
  upcomingEvents: [],
  pinnedAnnouncements: [],
  announcementChannelId: null,
  isLoadingUpcoming: false,
  isLoadingAnnouncements: false,
  hasFetchedUpcoming: false,
  hasFetchedAnnouncements: false,
  error: null,
  catchUpDigest: null,
  isGeneratingDigest: false,

  clearError: () => set({ error: null }),

  generateCatchUpDigest: async () => {
    set({ isGeneratingDigest: true, error: null });
    try {
      const { digest } = await aiService.getCatchUpDigest();
      set({ isGeneratingDigest: false, catchUpDigest: digest });
      return digest;
    } catch (err) {
      set({
        isGeneratingDigest: false,
        error: err.response?.data?.error || 'Failed to generate digest',
      });
      throw err;
    }
  },

  fetchUpcomingEvents: async () => {
    const { start, end } = getTodayEventsRange();
    if (!get().hasFetchedUpcoming) set({ isLoadingUpcoming: true });
    set({ error: null });
    try {
      const events = await calendarService.getEvents(
        start.toISOString(),
        end.toISOString(),
        { matchStart: true }
      );
      set({
        upcomingEvents: filterTodayEvents(events, { limit: 8 }),
        isLoadingUpcoming: false,
        hasFetchedUpcoming: true,
      });
    } catch (err) {
      set({
        error: err.response?.data?.error || 'Failed to load upcoming events',
        isLoadingUpcoming: false,
        hasFetchedUpcoming: true,
      });
    }
  },

  fetchPinnedAnnouncements: async () => {
    if (!get().hasFetchedAnnouncements) set({ isLoadingAnnouncements: true });
    set({ error: null });
    try {
      const userId = useAuthStore.getState().user?.id;
      const rawChannels = await messagesService.getChannels();
      const channels =
        userId != null ? dedupeDmChannels(rawChannels, userId) : rawChannels;

      const { announcements } = partitionChannelsByType(channels);
      const channel = announcements[0];
      if (!channel) {
        set({
          pinnedAnnouncements: [],
          announcementChannelId: null,
          isLoadingAnnouncements: false,
          hasFetchedAnnouncements: true,
        });
        return;
      }

      const messages = await messagesService.getMessages(channel.id, { limit: 50 });
      const pinned = messages
        .filter((m) => m.isPinned)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 3);

      set({
        pinnedAnnouncements: pinned,
        announcementChannelId: channel.id,
        isLoadingAnnouncements: false,
        hasFetchedAnnouncements: true,
      });
    } catch (err) {
      set({
        error: err.response?.data?.error || 'Failed to load announcements',
        isLoadingAnnouncements: false,
        hasFetchedAnnouncements: true,
      });
    }
  },

  handleSocketNotification: (notification) => {
    if (!notification?.type) return;

    if (notification.type === 'MEETING_INVITE') {
      get().fetchUpcomingEvents();
    }

    if (notification.type === 'TASK_ASSIGNED') {
      const { projectId } = notification;
      if (projectId) {
        useProjectsStore.getState().fetchTasks(projectId);
      } else {
        useProjectsStore.getState().refreshAllProjectTasks();
      }
    }

    if (notification.type === 'ANNOUNCEMENT') {
      get().fetchPinnedAnnouncements();
    }

    if (notification.type === 'CHAT_MENTION') {
      useMessagesStore.getState().fetchChannels();
    }
  },
}));

export default useDashboardStore;
