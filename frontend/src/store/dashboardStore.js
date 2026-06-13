import { create } from 'zustand';
import * as calendarService from '../services/calendar.service';
import * as messagesService from '../services/messages.service';
import useAuthStore from './authStore';
import useMessagesStore from './messagesStore';
import useProjectsStore from './projectsStore';
import {
  dedupeDmChannels,
  partitionChannelsByType,
} from '../utils/channelDisplay';
import {
  filterUpcomingEvents,
  getUpcomingEventsRange,
} from '../utils/eventDisplay';

const useDashboardStore = create((set, get) => ({
  upcomingEvents: [],
  pinnedAnnouncements: [],
  announcementChannelId: null,
  isLoadingUpcoming: false,
  isLoadingAnnouncements: false,
  error: null,

  clearError: () => set({ error: null }),

  fetchUpcomingEvents: async () => {
    const { start, end } = getUpcomingEventsRange(7);
    set({ isLoadingUpcoming: true, error: null });
    try {
      const events = await calendarService.getEvents(
        start.toISOString(),
        end.toISOString()
      );
      set({
        upcomingEvents: filterUpcomingEvents(events, { limit: 8 }),
        isLoadingUpcoming: false,
      });
    } catch (err) {
      set({
        error: err.response?.data?.error || 'Failed to load upcoming events',
        isLoadingUpcoming: false,
      });
    }
  },

  fetchPinnedAnnouncements: async () => {
    set({ isLoadingAnnouncements: true, error: null });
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
      });
    } catch (err) {
      set({
        error: err.response?.data?.error || 'Failed to load announcements',
        isLoadingAnnouncements: false,
      });
    }
  },

  handleSocketNotification: (notification) => {
    if (!notification?.type) return;

    if (notification.type === 'MEETING_INVITE') {
      get().fetchUpcomingEvents();
    }

    if (notification.type === 'TASK_ASSIGNED') {
      get().fetchUpcomingEvents();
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
