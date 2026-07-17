import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { searchMessages } from '../../services/messages.service';
import { parseSearchQuery } from '../../services/ai.service';
import useAuthStore from '../../store/authStore';
import useMessagesStore from '../../store/messagesStore';
import useProjectsStore from '../../store/projectsStore';
import useDirectoryStore from '../../store/directoryStore';
import { getChannelTitle } from '../../utils/channelDisplay';

function describeParsedFilters(filters) {
  if (!filters) return '';
  const parts = [];
  parts.push(filters.senderName ? `from ${filters.senderName}` : null);
  parts.push(filters.dateFrom || filters.dateTo ? `between ${filters.dateFrom || '…'} and ${filters.dateTo || '…'}` : null);
  parts.push(filters.keywords ? `about "${filters.keywords}"` : null);
  const joined = parts.filter(Boolean).join(', ');
  return joined ? `Searching messages ${joined}` : 'Searching all messages';
}

function formatRelativeTime(isoString) {
  if (!isoString) return '';
  const diff = Date.now() - new Date(isoString).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(isoString).toLocaleDateString();
}

function SearchSkeleton() {
  return (
    <div className="space-y-2 p-2">
      {[1, 2, 3].map((i) => (
        <div key={i} className="animate-pulse rounded-lg bg-warm-surface px-3 py-3">
          <div className="mb-2 h-3 w-1/3 rounded bg-stone-200/60" />
          <div className="mb-1 h-3 w-full rounded bg-stone-200/60" />
          <div className="h-3 w-2/3 rounded bg-stone-200/60" />
        </div>
      ))}
    </div>
  );
}

function SearchModal({ isOpen, onClose }) {
  const navigate = useNavigate();
  const inputRef = useRef(null);

  const currentUserId = useAuthStore((s) => s.user?.id);
  const channels = useMessagesStore((s) => s.channels);
  const setActiveChannel = useMessagesStore((s) => s.setActiveChannel);
  const openDm = useMessagesStore((s) => s.openDm);
  const projects = useProjectsStore((s) => s.projects);
  const hasFetchedProjects = useProjectsStore((s) => s.hasFetchedProjects);
  const fetchProjects = useProjectsStore((s) => s.fetchProjects);
  const directoryUsers = useDirectoryStore((s) => s.users);
  const fetchDirectoryUsers = useDirectoryStore((s) => s.fetchUsers);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [highlightIndex, setHighlightIndex] = useState(-1);
  const [isNlMode, setIsNlMode] = useState(false);
  const [parsedFilters, setParsedFilters] = useState(null);
  const [isParsingQuery, setIsParsingQuery] = useState(false);
  const [hasSearchedNl, setHasSearchedNl] = useState(false);
  const debounceRef = useRef(null);

  const resetState = useCallback(() => {
    setQuery('');
    setResults([]);
    setIsLoading(false);
    setError(null);
    setHighlightIndex(-1);
    setIsNlMode(false);
    setParsedFilters(null);
    setIsParsingQuery(false);
    setHasSearchedNl(false);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      resetState();
      return undefined;
    }

    const timer = setTimeout(() => inputRef.current?.focus(), 50);
    return () => clearTimeout(timer);
  }, [isOpen, resetState]);

  useEffect(() => {
    if (!isOpen) return;
    // channels are already fetched globally on login — only projects/directory need a
    // lazy fetch here, and only once (each store's own state guards a duplicate call).
    if (!hasFetchedProjects) fetchProjects().catch(() => {});
    if (directoryUsers.length === 0) fetchDirectoryUsers().catch(() => {});
  }, [isOpen, hasFetchedProjects, fetchProjects, directoryUsers.length, fetchDirectoryUsers]);

  useEffect(() => {
    if (!isOpen) return undefined;

    function handleEscape(event) {
      if (event.key === 'Escape') {
        onClose();
      }
    }

    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || isNlMode) return undefined;

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    const trimmed = query.trim();
    if (trimmed.length < 1) {
      setResults([]);
      setIsLoading(false);
      setError(null);
      setHighlightIndex(-1);
      return undefined;
    }

    setIsLoading(true);
    setError(null);

    debounceRef.current = setTimeout(async () => {
      try {
        const data = await searchMessages(trimmed);
        setResults(data.results || []);
        setHighlightIndex(data.results?.length > 0 ? 0 : -1);
      } catch (err) {
        setResults([]);
        setError(err.response?.data?.error || err.message || 'Search failed');
      } finally {
        setIsLoading(false);
      }
    }, 300);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, isOpen, isNlMode]);

  const runNaturalLanguageSearch = useCallback(async (rawQuery) => {
    const trimmedQuery = rawQuery.trim();
    if (!trimmedQuery) return;

    setIsLoading(true);
    setIsParsingQuery(true);
    setError(null);
    setParsedFilters(null);
    setHasSearchedNl(true);

    try {
      const filters = await parseSearchQuery(trimmedQuery);
      setParsedFilters(filters);
      setIsParsingQuery(false);

      const data = await searchMessages(filters.keywords || trimmedQuery, {
        senderName: filters.senderName || undefined,
        dateFrom: filters.dateFrom || undefined,
        dateTo: filters.dateTo || undefined,
      });
      setResults(data.results || []);
      setHighlightIndex(data.results?.length > 0 ? 0 : -1);
    } catch (err) {
      setIsParsingQuery(false);
      setResults([]);
      setError(err.response?.data?.error || err.message || 'Search failed');
    } finally {
      setIsLoading(false);
    }
  }, []);

  const trimmedForJump = query.trim();
  const jumpResults = useMemo(() => {
    if (isNlMode || trimmedForJump.length < 1) return [];
    const q = trimmedForJump.toLowerCase();

    const channelMatches = channels
      .filter((c) => getChannelTitle(c, currentUserId).toLowerCase().includes(q))
      .slice(0, 5)
      .map((c) => ({
        kind: 'channel',
        key: `channel-${c.id}`,
        id: c.id,
        title: getChannelTitle(c, currentUserId),
        subtitle: c.type === 'DM' ? 'Direct message' : c.type === 'ANNOUNCEMENT' ? 'Announcements' : 'Group channel',
      }));

    const projectMatches = projects
      .filter((p) => p.name?.toLowerCase().includes(q))
      .slice(0, 5)
      .map((p) => ({ kind: 'project', key: `project-${p.id}`, id: p.id, title: p.name, subtitle: 'Project' }));

    const peopleMatches = directoryUsers
      .filter((u) => Number(u.id) !== Number(currentUserId) && u.name?.toLowerCase().includes(q))
      .slice(0, 5)
      .map((u) => ({ kind: 'person', key: `person-${u.id}`, id: u.id, title: u.name, subtitle: u.department || 'Team member' }));

    return [...channelMatches, ...projectMatches, ...peopleMatches];
  }, [isNlMode, trimmedForJump, channels, projects, directoryUsers, currentUserId]);

  async function handleSelectJumpResult(item) {
    onClose();
    if (item.kind === 'channel') {
      await setActiveChannel(item.id);
      navigate('/messages');
    } else if (item.kind === 'project') {
      navigate(`/projects/${item.id}`);
    } else if (item.kind === 'person') {
      const channel = await openDm(item.id);
      if (channel) navigate('/messages');
    }
  }

  function handleToggleNlMode() {
    setIsNlMode((prev) => !prev);
    setResults([]);
    setError(null);
    setParsedFilters(null);
    setHighlightIndex(-1);
    setHasSearchedNl(false);
  }

  function handleSelectResult(result) {
    onClose();
    navigate(`/messages?channelId=${result.channelId}`);
  }

  function handleKeyDown(event) {
    const combinedLength = results.length + jumpResults.length;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setHighlightIndex((prev) => Math.min(prev + 1, combinedLength - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setHighlightIndex((prev) => Math.max(prev - 1, 0));
    } else if (event.key === 'Enter' && highlightIndex >= 0 && highlightIndex < results.length) {
      event.preventDefault();
      handleSelectResult(results[highlightIndex]);
    } else if (event.key === 'Enter' && highlightIndex >= results.length && jumpResults[highlightIndex - results.length]) {
      event.preventDefault();
      handleSelectJumpResult(jumpResults[highlightIndex - results.length]);
    } else if (event.key === 'Enter' && isNlMode && results.length === 0 && !isLoading) {
      event.preventDefault();
      runNaturalLanguageSearch(query);
    }
  }

  if (!isOpen) return null;

  const trimmed = query.trim();
  const showEmpty = isNlMode
    ? !isLoading && hasSearchedNl && results.length === 0 && !error
    : !isLoading && trimmed.length >= 1 && results.length === 0 && !error;
  const showIdle = isNlMode
    ? !isLoading && !hasSearchedNl
    : trimmed.length < 1 && !isLoading;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-stone-900/40 pt-[12vh] backdrop-blur-sm"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="w-full max-w-xl rounded-xl bg-card-base shadow-modal animate-scale-in"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="search-modal-title"
      >
        <div className="flex items-center gap-3 border-b border-stone-200/60 px-4 py-3">
          <svg
            className="h-5 w-5 shrink-0 text-ink-muted"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
            aria-hidden
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"
            />
          </svg>
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={isNlMode ? 'Ask in plain English, then press Enter…' : 'Search messages...'}
            className="flex-1 bg-transparent text-sm text-ink-primary outline-none placeholder:text-ink-muted"
            aria-label="Search messages"
          />
          <button
            type="button"
            onClick={handleToggleNlMode}
            aria-pressed={isNlMode}
            className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
              isNlMode
                ? 'border-accent-warm bg-accent-warm/10 text-accent-warm'
                : 'border-stone-200/60 text-ink-muted hover:bg-warm-surface hover:text-ink-primary'
            }`}
            title="Ask in plain English"
          >
            ✨ Ask
          </button>
          <kbd className="hidden rounded border border-stone-200/60 bg-warm-surface px-1.5 py-0.5 text-xs text-ink-muted sm:inline">
            Esc
          </kbd>
        </div>

        {isNlMode && parsedFilters && !isLoading && (
          <p className="border-b border-stone-200/60 px-4 py-2 text-xs text-ink-muted">
            {describeParsedFilters(parsedFilters)}
          </p>
        )}

        <div className="max-h-[min(60vh,24rem)] overflow-y-auto">
          {error && (
            <p className="px-4 py-6 text-center text-sm text-semantic-error">{error}</p>
          )}

          {showIdle && (
            <p className="px-4 py-8 text-center text-sm text-ink-muted">
              {isNlMode
                ? 'Ask a question like "what did bob say about the budget last week" and press Enter'
                : 'Search across your messages by keyword, sender, or channel name'}
            </p>
          )}

          {isLoading && (isParsingQuery ? (
            <p className="px-4 py-8 text-center text-sm text-ink-muted">Interpreting your question…</p>
          ) : (
            <SearchSkeleton />
          ))}

          {showEmpty && (
            <p className="px-4 py-8 text-center text-sm text-ink-muted">
              No messages found for &ldquo;{trimmed}&rdquo;
            </p>
          )}

          {!isLoading && results.length > 0 && (
            <ul className="p-2" role="listbox" aria-label="Search results">
              {results.map((result, index) => (
                <li key={result.id} role="option" aria-selected={index === highlightIndex}>
                  <button
                    type="button"
                    onClick={() => handleSelectResult(result)}
                    onMouseEnter={() => setHighlightIndex(index)}
                    className={`w-full rounded-lg px-3 py-2.5 text-left transition-colors ${
                      index === highlightIndex ? 'bg-warm-surface' : 'hover:bg-warm-surface/60'
                    }`}
                  >
                    <div className="mb-0.5 flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium text-ink-primary">
                        {result.channelName || 'Conversation'}
                      </span>
                      <span className="shrink-0 text-xs text-ink-muted">
                        {formatRelativeTime(result.createdAt)}
                      </span>
                    </div>
                    <p className="mb-0.5 text-xs text-ink-muted">{result.sender?.name}</p>
                    <p
                      className="line-clamp-2 text-sm text-ink-primary"
                      dangerouslySetInnerHTML={{ __html: result.snippet || result.content }}
                    />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {!isNlMode && jumpResults.length > 0 && (
            <ul className="border-t border-stone-200/60 p-2" role="listbox" aria-label="Jump to">
              <li className="px-3 pb-1 pt-2 text-xs font-medium uppercase tracking-wide text-ink-muted" role="presentation">
                Jump to
              </li>
              {jumpResults.map((item, index) => {
                const combinedIndex = results.length + index;
                return (
                  <li key={item.key} role="option" aria-selected={combinedIndex === highlightIndex}>
                    <button
                      type="button"
                      onClick={() => handleSelectJumpResult(item)}
                      onMouseEnter={() => setHighlightIndex(combinedIndex)}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left transition-colors ${
                        combinedIndex === highlightIndex ? 'bg-warm-surface' : 'hover:bg-warm-surface/60'
                      }`}
                    >
                      <span className="truncate text-sm font-medium text-ink-primary">{item.title}</span>
                      <span className="shrink-0 text-xs text-ink-muted">{item.subtitle}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

export default SearchModal;
