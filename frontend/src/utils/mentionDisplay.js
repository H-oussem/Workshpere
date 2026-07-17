function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function spansOverlap(spans, start, end) {
  return spans.some((s) => start < s.end && end > s.start);
}

/**
 * Split message content into plain/mention segments for display.
 * Mirrors backend longest-name-first matching.
 */
export function splitMentionSegments(content, members = []) {
  if (!content) return [{ text: '', mention: false }];

  const names = (members || [])
    .map((m) => (m?.name ? { name: m.name } : null))
    .filter(Boolean)
    .sort((a, b) => b.name.length - a.name.length);

  const matchedSpans = [];
  const mentionSpans = [];

  // @here/@channel highlights the same way a real @name mention does — mirrors the
  // backend's mentionParser.js order (checked before per-name matching).
  const channelWidePattern = /@(here|channel)(?=\s|$|[.,!?])/gi;
  let channelWideMatch = channelWidePattern.exec(content);
  while (channelWideMatch) {
    const start = channelWideMatch.index;
    const end = start + channelWideMatch[0].length;
    if (!spansOverlap(matchedSpans, start, end)) {
      matchedSpans.push({ start, end });
      mentionSpans.push({ start, end });
    }
    channelWideMatch = channelWidePattern.exec(content);
  }

  for (const { name } of names) {
    const pattern = new RegExp(`@${escapeRegex(name)}(?=\\s|$|[.,!?])`, 'gi');
    let match = pattern.exec(content);

    while (match) {
      const start = match.index;
      const end = start + match[0].length;

      if (!spansOverlap(matchedSpans, start, end)) {
        matchedSpans.push({ start, end });
        mentionSpans.push({ start, end });
      }

      match = pattern.exec(content);
    }
  }

  if (mentionSpans.length === 0) {
    return [{ text: content, mention: false }];
  }

  mentionSpans.sort((a, b) => a.start - b.start);

  const segments = [];
  let cursor = 0;

  for (const span of mentionSpans) {
    if (span.start > cursor) {
      segments.push({ text: content.slice(cursor, span.start), mention: false });
    }
    segments.push({ text: content.slice(span.start, span.end), mention: true });
    cursor = span.end;
  }

  if (cursor < content.length) {
    segments.push({ text: content.slice(cursor), mention: false });
  }

  return segments;
}
