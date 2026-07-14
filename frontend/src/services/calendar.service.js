import api from './api';

function normalizeEvent(event) {
  return {
    ...event,
    projectId: event.task?.projectId ?? null,
  };
}

export async function getEvents(start, end, { matchStart = false } = {}) {
  const { data } = await api.get('/api/calendar/events', {
    params: { start, end, ...(matchStart ? { matchStart: true } : {}) },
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

export async function exportCalendarIcs(startIso, endIso) {
  const today = new Date().toISOString().slice(0, 10);
  const filename = `centraspace-calendar-${today}.ics`;

  try {
    const response = await api.get('/api/calendar/export.ics', {
      params: { start: startIso, end: endIso },
      responseType: 'blob',
    });

    const blob = new Blob([response.data], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  } catch (err) {
    const blob = err.response?.data;
    if (blob instanceof Blob) {
      const text = await blob.text();
      let message = 'Export failed';
      try {
        const json = JSON.parse(text);
        message = json.error || message;
      } catch {
        // non-JSON error body — keep default message
      }
      throw new Error(message);
    }
    throw new Error(err.response?.data?.error || err.message || 'Export failed');
  }
}
