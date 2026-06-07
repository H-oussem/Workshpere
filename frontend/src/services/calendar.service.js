import api from './api';

function normalizeEvent(event) {
  return {
    ...event,
    projectId: event.task?.projectId ?? null,
  };
}

export async function getEvents(start, end) {
  const { data } = await api.get('/api/calendar/events', {
    params: { start, end },
  });
  return (data.data.events || []).map(normalizeEvent);
}

export async function getEventById(eventId) {
  const { data } = await api.get(`/api/calendar/events/${eventId}`);
  return normalizeEvent(data.data.event);
}

export async function createEvent(payload) {
  const { data } = await api.post('/api/calendar/events', payload);
  return normalizeEvent(data.data.event);
}

export async function updateEvent(eventId, payload) {
  const { data } = await api.patch(`/api/calendar/events/${eventId}`, payload);
  return normalizeEvent(data.data.event);
}

export async function deleteEvent(eventId) {
  const { data } = await api.delete(`/api/calendar/events/${eventId}`);
  return data.data;
}
