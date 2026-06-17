import { create } from 'zustand';
import * as calendarService from '../services/calendar.service';
import { anchorCalendarToEvent, getVisibleRange, getWeekRange } from '../utils/eventDisplay';
import useDashboardStore from './dashboardStore';

const now = new Date();

const useCalendarStore = create((set, get) => ({
  viewMode: 'month',
  visibleYear: now.getFullYear(),
  visibleMonth: now.getMonth(),
  visibleWeekStart: getWeekRange(now).weekStart,
  events: [],
  isLoadingEvents: false,
  error: null,
  isNewEventModalOpen: false,
  selectedEventId: null,
  isSaving: false,
  isExporting: false,
  exportError: null,

  clearError: () => set({ error: null }),
  clearExportError: () => set({ exportError: null }),

  openNewEventModal: () => set({ isNewEventModalOpen: true }),
  closeNewEventModal: () => set({ isNewEventModalOpen: false }),

  selectEvent: (eventId) => set({ selectedEventId: Number(eventId) }),
  clearSelectedEvent: () => set({ selectedEventId: null }),

  openEventDetail: async (eventId) => {
    const id = Number(eventId);
    if (Number.isNaN(id)) return null;

    let event = get().events.find((e) => Number(e.id) === id) || null;
    if (!event) {
      try {
        event = await calendarService.getEventById(id);
      } catch {
        return null;
      }
    }
    if (!event?.startTime) return null;

    const anchor = anchorCalendarToEvent(event.startTime);
    set((state) => ({
      ...anchor,
      events: state.events.some((e) => Number(e.id) === id)
        ? state.events
        : [...state.events.filter((e) => Number(e.id) !== id), event],
      selectedEventId: id,
    }));

    get().fetchEventsForVisibleRange();
    return event;
  },

  setViewMode: (viewMode) => {
    set({ viewMode });
    get().fetchEventsForVisibleRange();
  },

  setVisibleMonth: (year, month) => {
    set({ visibleYear: year, visibleMonth: month });
    get().fetchEventsForVisibleRange();
  },

  shiftVisibleMonth: (delta) => {
    const { visibleYear, visibleMonth } = get();
    const d = new Date(visibleYear, visibleMonth + delta, 1);
    set({ visibleYear: d.getFullYear(), visibleMonth: d.getMonth() });
    get().fetchEventsForVisibleRange();
  },

  shiftVisibleWeek: (delta) => {
    const { visibleWeekStart } = get();
    const d = new Date(visibleWeekStart);
    d.setDate(d.getDate() + delta * 7);
    set({ visibleWeekStart: getWeekRange(d).weekStart });
    get().fetchEventsForVisibleRange();
  },

  goToToday: () => {
    const today = new Date();
    set({
      visibleYear: today.getFullYear(),
      visibleMonth: today.getMonth(),
      visibleWeekStart: getWeekRange(today).weekStart,
    });
    get().fetchEventsForVisibleRange();
  },

  fetchEventsForVisibleRange: async () => {
    const { rangeStart, rangeEnd } = getVisibleRange(get());

    set({ isLoadingEvents: true, error: null });
    try {
      const events = await calendarService.getEvents(
        rangeStart.toISOString(),
        rangeEnd.toISOString()
      );
      set({ events, isLoadingEvents: false });
    } catch (err) {
      set({
        error: err.response?.data?.error || 'Failed to load calendar events',
        isLoadingEvents: false,
      });
    }
  },

  createEvent: async (payload) => {
    set({ isSaving: true, error: null });
    try {
      const event = await calendarService.createEvent(payload);
      set((state) => ({
        events: [...state.events.filter((e) => e.id !== event.id), event],
        isNewEventModalOpen: false,
        isSaving: false,
      }));
      useDashboardStore.getState().fetchUpcomingEvents();
      return event;
    } catch (err) {
      set({
        isSaving: false,
        error: err.response?.data?.error || 'Failed to create event',
      });
      throw err;
    }
  },

  updateEvent: async (eventId, patch) => {
    set({ isSaving: true, error: null });
    try {
      const event = await calendarService.updateEvent(eventId, patch);
      set((state) => ({
        events: state.events.map((e) => (Number(e.id) === Number(eventId) ? event : e)),
        isSaving: false,
      }));
      useDashboardStore.getState().fetchUpcomingEvents();
      return event;
    } catch (err) {
      set({
        isSaving: false,
        error: err.response?.data?.error || 'Failed to update event',
      });
      throw err;
    }
  },

  exportVisibleRange: async () => {
    const { rangeStart, rangeEnd } = getVisibleRange(get());
    set({ isExporting: true, exportError: null });
    try {
      await calendarService.exportCalendarIcs(
        rangeStart.toISOString(),
        rangeEnd.toISOString()
      );
      set({ isExporting: false });
    } catch (err) {
      set({
        isExporting: false,
        exportError: err.message || 'Failed to export calendar',
      });
    }
  },

  deleteEvent: async (eventId) => {
    set({ isSaving: true, error: null });
    try {
      await calendarService.deleteEvent(eventId);
      set((state) => ({
        events: state.events.filter((e) => Number(e.id) !== Number(eventId)),
        selectedEventId: null,
        isSaving: false,
      }));
      useDashboardStore.getState().fetchUpcomingEvents();
    } catch (err) {
      set({
        isSaving: false,
        error: err.response?.data?.error || 'Failed to delete event',
      });
      throw err;
    }
  },
}));

export default useCalendarStore;
