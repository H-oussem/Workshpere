import { useMemo, useState } from 'react';
import { EMOJI_CATEGORIES } from '../../utils/reactions';

function EmojiPickerPopover({ onSelect }) {
  const [query, setQuery] = useState('');

  const categories = useMemo(() => {
    const q = query.trim();
    if (!q) return EMOJI_CATEGORIES;
    return EMOJI_CATEGORIES.map((cat) => ({
      ...cat,
      emoji: cat.emoji.filter((e) => e.includes(q)),
    })).filter((cat) => cat.emoji.length > 0);
  }, [query]);

  return (
    <div className="flex w-72 flex-col gap-2">
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search emoji..."
        className="w-full rounded-lg border border-stone-200/60 bg-warm-surface px-3 py-2 text-sm focus:border-accent-warm focus:outline-none focus:ring-2 focus:ring-accent-warm/20"
      />
      <div className="max-h-64 overflow-y-auto">
        {categories.length === 0 ? (
          <p className="px-1 py-4 text-center text-xs text-ink-muted">No matching emoji</p>
        ) : (
          categories.map((cat) => (
            <div key={cat.label} className="mb-2">
              <p className="mb-1 px-1 text-xs font-medium text-ink-muted">{cat.label}</p>
              <div className="grid grid-cols-6 gap-1">
                {cat.emoji.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => onSelect(emoji)}
                    aria-label={`React with ${emoji}`}
                    className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-xl transition-colors hover:bg-warm-surface"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export default EmojiPickerPopover;
