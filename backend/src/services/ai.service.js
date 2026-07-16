const { GoogleGenAI, Type } = require('@google/genai');
const prisma = require('../utils/prisma');

const MAX_SUMMARY_MESSAGES = 40;
const MAX_MESSAGE_CHARS = 500;
const MAX_TRANSCRIPT_CHARS = 8000;
const GEMINI_OVERLOADED_STATUS = 503;
const GEMINI_RETRY_DELAY_MS = 1500;

const TASK_EXTRACTION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: {
      type: Type.STRING,
      description:
        'A short, actionable task title (max ~80 chars). Empty string if the message contains no actionable task or request.',
    },
    description: {
      type: Type.STRING,
      nullable: true,
      description: 'Optional extra detail from the message, or null if none.',
    },
    assigneeName: {
      type: Type.STRING,
      nullable: true,
      description: 'The name of whoever the message says should do the task, or null if unnamed.',
    },
    dueDate: {
      type: Type.STRING,
      nullable: true,
      description: 'ISO 8601 date (YYYY-MM-DD) if a deadline is mentioned, or null.',
    },
  },
  required: ['title'],
};

let client = null;

function getClient() {
  if (client) return client;

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  client = new GoogleGenAI({ apiKey });
  return client;
}

function getModel() {
  return process.env.GEMINI_MODEL || 'gemini-flash-latest';
}

function requireClient() {
  const ai = getClient();
  if (!ai) {
    const error = new Error('AI features are not configured');
    error.status = 503;
    throw error;
  }
  return ai;
}

async function checkChannelAccess(channelId, userId, workspaceId) {
  const channel = await prisma.channel.findFirst({
    where: { id: channelId, deletedAt: null },
    select: { workspaceId: true },
  });

  if (!channel || Number(channel.workspaceId) !== Number(workspaceId)) {
    const error = new Error('Channel not found');
    error.status = 404;
    throw error;
  }

  const membership = await prisma.channelMember.findUnique({
    where: { channelId_userId: { channelId, userId } },
  });

  if (!membership) {
    const error = new Error('Forbidden: not a member of this channel');
    error.status = 403;
    throw error;
  }
}

function buildTranscript(messages) {
  // messages arrives newest-first from the DB; the transcript should read oldest-first.
  const chronological = [...messages].reverse();

  const lines = chronological.map((m) => {
    const content = (m.content || '').trim().slice(0, MAX_MESSAGE_CHARS);
    return `${m.sender?.name || 'Someone'}: ${content || '(no text)'}`;
  });

  // Keep the most recent lines if the transcript is still over budget after per-message
  // truncation (e.g. many messages near the per-message cap).
  let transcript = lines.join('\n');
  while (transcript.length > MAX_TRANSCRIPT_CHARS && lines.length > 1) {
    lines.shift();
    transcript = lines.join('\n');
  }

  return transcript;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callGemini(request) {
  const ai = requireClient();
  try {
    return await ai.models.generateContent(request);
  } catch (err) {
    // Gemini's "model overloaded" 503 is explicitly described by Google as a
    // short-lived spike ("usually temporary") — worth one retry rather than
    // surfacing it to the user immediately. Any other status fails as before.
    if (err?.status === GEMINI_OVERLOADED_STATUS) {
      console.warn('[ai] Gemini request overloaded (503), retrying once', err.message);
      await sleep(GEMINI_RETRY_DELAY_MS);
      try {
        return await ai.models.generateContent(request);
      } catch (retryErr) {
        console.error('[ai] Gemini request failed after retry', retryErr.message);
        const error = new Error('AI request failed, please try again');
        error.status = 502;
        error.cause = retryErr;
        throw error;
      }
    }

    console.error('[ai] Gemini request failed', err.message);
    const error = new Error('AI request failed, please try again');
    error.status = 502;
    error.cause = err;
    throw error;
  }
}

async function summarizeChannel(channelId, userId, workspaceId) {
  await checkChannelAccess(channelId, userId, workspaceId);

  const messages = await prisma.message.findMany({
    where: { channelId, deletedAt: null, type: 'TEXT' },
    select: { content: true, createdAt: true, sender: { select: { name: true } } },
    orderBy: { createdAt: 'desc' },
    take: MAX_SUMMARY_MESSAGES,
  });

  if (messages.length === 0) {
    const error = new Error('No messages to summarize in this channel');
    error.status = 400;
    throw error;
  }

  const transcript = buildTranscript(messages);

  const response = await callGemini({
    model: getModel(),
    contents: `You are summarizing a team chat conversation for someone catching up. Read the transcript below and give a concise summary as 3-6 short bullet points covering the key topics discussed, any decisions made, and any action items or follow-ups mentioned. Do not invent information that isn't in the transcript.

Transcript:
${transcript}`,
  });

  const summary = (response.text || '').trim();
  if (!summary) {
    const error = new Error('AI request failed, please try again');
    error.status = 502;
    throw error;
  }

  return { summary };
}

async function extractTaskFromMessage(messageId, userId, workspaceId) {
  const message = await prisma.message.findFirst({
    where: { id: messageId, deletedAt: null },
    select: {
      id: true,
      content: true,
      type: true,
      channelId: true,
      channel: { select: { deletedAt: true, workspaceId: true } },
      sender: { select: { name: true } },
    },
  });

  if (
    !message ||
    message.channel.deletedAt ||
    Number(message.channel.workspaceId) !== Number(workspaceId)
  ) {
    const error = new Error('The target message entity does not exist or has been modified');
    error.status = 404;
    throw error;
  }

  const membership = await prisma.channelMember.findUnique({
    where: { channelId_userId: { channelId: message.channelId, userId } },
  });

  if (!membership) {
    const error = new Error('Forbidden: not a member of this channel');
    error.status = 403;
    throw error;
  }

  if (message.type === 'CALL_EVENT') {
    const error = new Error('Cannot extract a task from a call event message');
    error.status = 400;
    throw error;
  }

  const content = (message.content || '').trim();
  if (!content) {
    const error = new Error('Message has no text content to extract a task from');
    error.status = 400;
    throw error;
  }

  const response = await callGemini({
    model: getModel(),
    contents: `Extract an actionable task from this single chat message, if there is one. Give a short imperative task title, optional extra description, the name of whoever the message says should do it (only if a name is actually mentioned), and a due date (ISO 8601 YYYY-MM-DD) only if a deadline is clearly mentioned. If the message doesn't describe an actionable task or request, return an empty string for "title" and null for everything else — do not invent a task that isn't there.

Message from ${message.sender?.name || 'Someone'}: "${content}"`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: TASK_EXTRACTION_SCHEMA,
    },
  });

  let parsed;
  try {
    parsed = JSON.parse(response.text || '');
  } catch {
    const error = new Error("Couldn't extract a task from this message");
    error.status = 400;
    throw error;
  }

  if (!parsed || typeof parsed.title !== 'string' || !parsed.title.trim()) {
    const error = new Error('No actionable task found in this message');
    error.status = 400;
    throw error;
  }

  return {
    title: parsed.title.trim().slice(0, 200),
    description: parsed.description ? String(parsed.description).trim().slice(0, 5000) : null,
    assigneeName: parsed.assigneeName ? String(parsed.assigneeName).trim() : null,
    dueDate: parsed.dueDate || null,
  };
}

module.exports = {
  summarizeChannel,
  extractTaskFromMessage,
};
