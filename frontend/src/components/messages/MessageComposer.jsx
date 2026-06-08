import { useCallback, useRef, useState } from 'react';
import { uploadFile } from '../../services/uploads.service';
import { formatFileSize, isImageAttachment } from '../../utils/fileDisplay';

const MAX_LENGTH = 5000;
const MAX_FILES = 5;

function createFileEntry(file) {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    file,
    status: 'pending',
    metadata: null,
    error: null,
  };
}

function MessageComposer({ onSend, isSending, isReadOnly }) {
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const [draftText, setDraftText] = useState('');
  const [pendingFiles, setPendingFiles] = useState([]);
  const [isUploading, setIsUploading] = useState(false);
  const [sendError, setSendError] = useState('');

  const updateFileEntry = useCallback((id, patch) => {
    setPendingFiles((prev) => prev.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)));
  }, []);

  const uploadSingleFile = useCallback(
    async (entry) => {
      if (entry.status === 'success' && entry.metadata) {
        return { ok: true, metadata: entry.metadata };
      }

      updateFileEntry(entry.id, { status: 'uploading', error: null });
      try {
        const metadata = await uploadFile(entry.file);
        updateFileEntry(entry.id, { status: 'success', metadata, error: null });
        return { ok: true, metadata };
      } catch (err) {
        const message = err.response?.data?.error || err.message || 'Upload failed';
        updateFileEntry(entry.id, { status: 'error', error: message });
        return { ok: false, error: message };
      }
    },
    [updateFileEntry]
  );

  const handleSend = useCallback(async () => {
    const textarea = textareaRef.current;
    if (!textarea || isReadOnly || isSending || isUploading) return;

    const content = draftText.trim();
    const hasPending = pendingFiles.length > 0;

    if (!content && !hasPending) return;

    setSendError('');

    let attachments = [];
    if (hasPending) {
      setIsUploading(true);
      try {
        const results = await Promise.all(pendingFiles.map((entry) => uploadSingleFile(entry)));
        const failed = results.find((result) => !result.ok);
        if (failed) {
          setSendError(failed.error || 'One or more files failed to upload');
          return;
        }
        attachments = results.map((result) => result.metadata).filter(Boolean);
      } finally {
        setIsUploading(false);
      }
    }

    if (!content && attachments.length === 0) return;

    try {
      textarea.value = '';
      textarea.style.height = 'auto';
      setDraftText('');
      setPendingFiles([]);

      await onSend({ content, attachments });
      requestAnimationFrame(() => {
        textareaRef.current?.focus();
      });
    } catch (err) {
      setSendError(err.response?.data?.error || err.message || 'Failed to send message');
    }
  }, [onSend, isReadOnly, isSending, isUploading, draftText, pendingFiles, uploadSingleFile]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleInput = (e) => {
    const el = e.target;
    setDraftText(el.value);
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  };

  const handleFileSelect = (e) => {
    const selected = Array.from(e.target.files || []);
    e.target.value = '';
    setSendError('');

    setPendingFiles((prev) => {
      const remaining = MAX_FILES - prev.length;
      if (remaining <= 0) return prev;
      return [...prev, ...selected.slice(0, remaining).map(createFileEntry)];
    });
  };

  const handleRemoveFile = (id) => {
    setPendingFiles((prev) => prev.filter((entry) => entry.id !== id));
  };

  const handleRetryFile = async (entry) => {
    setSendError('');
    await uploadSingleFile(entry);
  };

  const trimmedDraft = draftText.trim();
  const hasFileErrors = pendingFiles.some((f) => f.status === 'error');
  const canSend =
    !isSending &&
    !isUploading &&
    !isReadOnly &&
    !hasFileErrors &&
    (trimmedDraft || pendingFiles.length > 0);

  if (isReadOnly) {
    return (
      <div className="border-t border-stone-200/60 bg-warm-surface/50 px-4 py-3">
        <p className="text-center text-sm text-ink-muted">
          This is an announcement channel. Only admins and managers can post here.
        </p>
      </div>
    );
  }

  return (
    <div className="border-t border-stone-200/60 bg-card-base px-4 py-3">
      {sendError && (
        <p className="mb-2 text-xs text-semantic-error">{sendError}</p>
      )}

      {pendingFiles.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-2">
          {pendingFiles.map((entry) => (
            <div
              key={entry.id}
              className={`flex max-w-[200px] items-center gap-2 rounded-lg border px-2 py-1.5 text-xs ${
                entry.status === 'error'
                  ? 'border-semantic-error/40 bg-semantic-error/5'
                  : 'border-stone-200/60 bg-warm-surface'
              }`}
            >
              {entry.status === 'success' && isImageAttachment(entry.metadata?.fileType) ? (
                <img
                  src={entry.metadata.fileUrl}
                  alt=""
                  className="h-8 w-8 shrink-0 rounded object-cover"
                />
              ) : (
                <span className="shrink-0 text-ink-muted">📎</span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-ink-primary">{entry.file.name}</p>
                <p className="text-[10px] text-ink-muted">
                  {entry.status === 'uploading' && 'Uploading…'}
                  {entry.status === 'pending' && 'Ready to upload'}
                  {entry.status === 'success' && formatFileSize(entry.metadata?.fileSize)}
                  {entry.status === 'error' && (entry.error || 'Failed')}
                </p>
              </div>
              {entry.status === 'error' && (
                <button
                  type="button"
                  onClick={() => handleRetryFile(entry)}
                  className="shrink-0 text-accent-warm hover:underline"
                >
                  Retry
                </button>
              )}
              <button
                type="button"
                onClick={() => handleRemoveFile(entry.id)}
                className="shrink-0 text-ink-muted hover:text-ink-primary"
                aria-label={`Remove ${entry.file.name}`}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-end gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,application/pdf"
          multiple
          className="hidden"
          onChange={handleFileSelect}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={pendingFiles.length >= MAX_FILES || isSending || isUploading}
          aria-label="Attach file"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-stone-200/60 text-ink-muted transition-colors hover:bg-warm-surface hover:text-ink-primary disabled:opacity-50"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            className="h-5 w-5"
            aria-hidden
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="m18.375 12.739-7.693 7.693a4.5 4.5 0 0 1-6.364-6.364l10.94-10.94A3 3 0 1 1 19.5 7.372L8.552 18.32m.009-.01-.01.01m5.699-9.941-7.81 7.81a1.5 1.5 0 0 0 2.112 2.13"
            />
          </svg>
        </button>
        <textarea
          ref={textareaRef}
          rows={1}
          maxLength={MAX_LENGTH}
          value={draftText}
          placeholder="Type a message..."
          onKeyDown={handleKeyDown}
          onChange={handleInput}
          className="max-h-[120px] min-h-[40px] flex-1 resize-none rounded-lg border border-stone-200/60 bg-warm-surface px-3 py-2 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent-warm focus:outline-none"
        />
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleSend}
          disabled={!canSend}
          aria-label={isUploading ? 'Uploading files' : 'Send message'}
          className="flex h-10 min-w-[2.5rem] shrink-0 items-center justify-center rounded-lg bg-accent-warm px-3 text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
        >
          {isUploading ? (
            <span className="text-xs font-medium">…</span>
          ) : (
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="currentColor"
              className="h-4 w-4"
              aria-hidden="true"
            >
              <path d="M3.478 2.404a.75.75 0 0 0-.926.941l2.432 7.905H13.5a.75.75 0 0 1 0 1.5H4.984l-2.432 7.905a.75.75 0 0 0 .926.94 60.519 60.519 0 0 0 18.445-8.986.75.75 0 0 0 0-1.218A60.517 60.517 0 0 0 3.478 2.404Z" />
            </svg>
          )}
        </button>
      </div>
    </div>
  );
}

export default MessageComposer;
