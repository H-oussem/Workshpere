const { Prisma } = require('@prisma/client');
const prisma = require('../utils/prisma');

function parseValidDate(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

async function searchMessages(
  userId,
  workspaceId,
  { q, limit = 20, beforeId, senderName, dateFrom, dateTo }
) {
  const uid = Number(userId);
  const wsId = Number(workspaceId);
  const take = Math.min(Math.max(Number(limit) || 20, 1), 50);
  const trimmed = String(q || '').trim();

  if (!trimmed) {
    return { results: [], query: trimmed };
  }

  const emptyCheck = await prisma.$queryRaw`
    SELECT websearch_to_tsquery('english', ${trimmed})::text AS tsq
  `;
  const tsqText = emptyCheck[0]?.tsq;
  if (!tsqText || tsqText === '') {
    return { results: [], query: trimmed };
  }

  const beforeClause =
    beforeId != null ? Prisma.sql`AND m.id < ${Number(beforeId)}` : Prisma.empty;

  const senderClause = senderName
    ? Prisma.sql`AND u.name ILIKE ${`%${String(senderName).trim()}%`}`
    : Prisma.empty;

  const dateFromValue = parseValidDate(dateFrom);
  const dateToValue = parseValidDate(dateTo);

  const dateFromClause = dateFromValue
    ? Prisma.sql`AND m."createdAt" >= ${dateFromValue}`
    : Prisma.empty;

  const dateToClause = dateToValue
    ? Prisma.sql`AND m."createdAt" < ${new Date(dateToValue.getTime() + 24 * 60 * 60 * 1000)}`
    : Prisma.empty;

  const rows = await prisma.$queryRaw`
    SELECT
      m.id,
      m.content,
      ts_headline('english', m.content, query, 'MaxWords=20, MinWords=8') AS snippet,
      m."channelId",
      m."createdAt",
      c.type AS "channelType",
      CASE
        WHEN c.type = 'DM' THEN (
          SELECT u.name
          FROM "User" u
          JOIN "ChannelMember" cm2 ON cm2."userId" = u.id
          WHERE cm2."channelId" = c.id AND cm2."userId" != ${uid}
          LIMIT 1
        )
        ELSE c.name
      END AS "channelName",
      u.id AS "senderId",
      u.name AS "senderName",
      u.avatar AS "senderAvatar"
    FROM websearch_to_tsquery('english', ${trimmed}) AS query,
      "Message" m
    INNER JOIN "Channel" c ON c.id = m."channelId"
    INNER JOIN "ChannelMember" cm ON cm."channelId" = m."channelId" AND cm."userId" = ${uid}
    INNER JOIN "User" u ON u.id = m."senderId"
    WHERE m."search_vector" @@ query
      AND ts_rank(m."search_vector", query) > 0.01
      AND m."deletedAt" IS NULL
      AND c."deletedAt" IS NULL
      AND c."workspaceId" = ${wsId}
      AND m.type = 'TEXT'
      ${beforeClause}
      ${senderClause}
      ${dateFromClause}
      ${dateToClause}
    ORDER BY m."createdAt" DESC
    LIMIT ${take}
  `;

  const results = rows.map((row) => ({
    id: Number(row.id),
    content: row.content,
    snippet: row.snippet,
    channelId: Number(row.channelId),
    channelName: row.channelName,
    channelType: row.channelType,
    sender: {
      id: Number(row.senderId),
      name: row.senderName,
      avatar: row.senderAvatar,
    },
    createdAt: row.createdAt,
  }));

  return { results, query: trimmed };
}

module.exports = {
  searchMessages,
};
