function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function spansOverlap(spans, start, end) {
  return spans.some((s) => start < s.end && end > s.start);
}

const CHANNEL_WIDE_MENTION = /@(here|channel)(?=\s|$|[.,!?])/i;

/**
 * Parse @Display Name mentions against channel members.
 * Longest names are matched first to avoid partial steals (e.g. "Ann" vs "Ann Smith").
 *
 * @channel/@here pings everyone active in the channel except the sender — but only
 * outside ANNOUNCEMENT channels, which already broadcast to every recipient via the
 * separate notifyAnnouncement path (messageDispatch.service.js). Expanding it there
 * too would double-notify the same people through two different code paths.
 */
function parseMentionedUserIds(content, members, senderId, channelType) {
  if (!content?.trim() || !Array.isArray(members) || members.length === 0) {
    return [];
  }

  const activeMembers = members.filter(
    (m) => m.user && m.user.isActive !== false && !m.user.deletedAt
  );

  if (channelType !== 'ANNOUNCEMENT' && CHANNEL_WIDE_MENTION.test(content)) {
    return activeMembers
      .map((m) => Number(m.user.id))
      .filter((userId) => userId !== Number(senderId));
  }

  const sorted = [...activeMembers].sort(
    (a, b) => (b.user.name?.length || 0) - (a.user.name?.length || 0)
  );

  const mentionedIds = new Set();
  const matchedSpans = [];

  for (const member of sorted) {
    const name = member.user?.name;
    if (!name) continue;

    const pattern = new RegExp(`@${escapeRegex(name)}(?=\\s|$|[.,!?])`, 'gi');
    let match = pattern.exec(content);

    while (match) {
      const start = match.index;
      const end = start + match[0].length;

      if (!spansOverlap(matchedSpans, start, end)) {
        matchedSpans.push({ start, end });
        const userId = Number(member.user.id);
        if (userId !== Number(senderId)) {
          mentionedIds.add(userId);
        }
      }

      match = pattern.exec(content);
    }
  }

  return Array.from(mentionedIds);
}

module.exports = { parseMentionedUserIds, escapeRegex };
