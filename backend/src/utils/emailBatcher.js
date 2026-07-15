const {
  sendBatchedAnnouncementEmail,
  sendBatchedChatMentionEmail,
  sendBatchedDirectMessageEmail,
} = require('../services/email.service');

const BATCH_WINDOW_MS = 15 * 60 * 1000;

/** @type {Map<string, { events: object[], timer: NodeJS.Timeout, to: string, name: string, eventType: string }>} */
const batches = new Map();

async function flushBatch(key) {
  const batch = batches.get(key);
  if (!batch) return;

  batches.delete(key);
  if (batch.timer) {
    clearTimeout(batch.timer);
  }

  const { eventType, to, name, events } = batch;
  if (!events.length) return;

  try {
    if (eventType === 'ANNOUNCEMENT') {
      await sendBatchedAnnouncementEmail({ to, name, events });
    } else if (eventType === 'CHAT_MENTION') {
      await sendBatchedChatMentionEmail({ to, name, events });
    } else if (eventType === 'DIRECT_MESSAGE') {
      await sendBatchedDirectMessageEmail({ to, name, events });
    }
  } catch (err) {
    console.error('[emailBatcher] Failed to send batched email', { key, err: err.message });
  }
}

/**
 * Queue an offline notification email. One consolidated email per user per event type per 15-min window (FR-NOTIF-01).
 * In-memory only — batches reset on server restart.
 */
function queueBatchedEmail({ userId, eventType, to, name, eventPayload }) {
  if (!userId || !eventType || !to) return;

  const key = `${userId}:${eventType}`;
  let batch = batches.get(key);

  if (!batch) {
    batch = {
      events: [],
      timer: null,
      to,
      name,
      eventType,
    };
    batches.set(key, batch);
    batch.timer = setTimeout(() => {
      flushBatch(key).catch((err) => {
        console.error('[emailBatcher] flush error', err.message);
      });
    }, BATCH_WINDOW_MS);
  }

  batch.events.push(eventPayload);
  if (name) batch.name = name;
  if (to) batch.to = to;
}

/** Test helper — flush immediately without waiting for window */
async function flushBatchedEmailForTest(userId, eventType) {
  const key = `${userId}:${eventType}`;
  await flushBatch(key);
}

/** Test helper — reset all batches */
function clearAllBatchesForTest() {
  for (const [key, batch] of batches.entries()) {
    if (batch.timer) clearTimeout(batch.timer);
    batches.delete(key);
  }
}

function getBatchEventsForTest(userId, eventType) {
  const batch = batches.get(`${userId}:${eventType}`);
  return batch ? [...batch.events] : [];
}

module.exports = {
  queueBatchedEmail,
  flushBatchedEmailForTest,
  clearAllBatchesForTest,
  getBatchEventsForTest,
  BATCH_WINDOW_MS,
};
