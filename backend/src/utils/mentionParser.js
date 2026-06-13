function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function spansOverlap(spans, start, end) {
  return spans.some((s) => start < s.end && end > s.start);
}

/**
 * Parse @Display Name mentions against channel members.
 * Longest names are matched first to avoid partial steals (e.g. "Ann" vs "Ann Smith").
 */
function parseMentionedUserIds(content, members, senderId) {
  if (!content?.trim() || !Array.isArray(members) || members.length === 0) {
    return [];
  }

  const activeMembers = members.filter(
    (m) => m.user && m.user.isActive !== false && !m.user.deletedAt
  );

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
