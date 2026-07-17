import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { uploadFile } from '../../services/uploads.service';
import { getLocalAudioStream, MediaPermissionError } from '../../services/webrtc.service';
import {
  ATTACHMENT_MAX_BYTES,
  formatDuration,
  formatFileSize,
  formatMaxAttachmentSize,
  isImageAttachment,
} from '../../utils/fileDisplay';
import {
  MAX_RECORDING_SECONDS,
  RECORDING_WARNING_THRESHOLD_SECONDS,
  SUPPORTED_AUDIO_MIME_TYPE,
  blobToVoiceFile,
  canRecordAudio,
} from '../../utils/audioRecording';
import VoiceNotePlayer from './VoiceNotePlayer';
import useMessagesStore from '../../store/messagesStore';

const MAX_LENGTH = 5000;
const MAX_FILES = 5;
const RECORDING_WAVEFORM_BAR_COUNT = 30;

function getMentionState(text, cursorPos) {
  const before = text.slice(0, cursorPos);
  const atIndex = before.lastIndexOf('@');
  if (atIndex === -1) return null;

  const afterAt = before.slice(atIndex + 1);
  if (afterAt.includes('\n') || /\s/.test(afterAt)) return null;

  return { startIndex: atIndex, query: afterAt };
}

function createFileEntry(file) {
  const oversize = file.size > ATTACHMENT_MAX_BYTES;
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    file,
    status: oversize ? 'error' : 'pending',
    metadata: null,
    error: oversize ? `File exceeds ${formatMaxAttachmentSize()} limit` : null,
  };
}

function MessageComposer({
  onSend,
  isSending,
  isReadOnly,
  channelMembers = [],
  currentUserId,
  channelType,
}) {
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const [draftText, setDraftText] = useState('');
  const [pendingFiles, setPendingFiles] = useState([]);
  const [isUploading, setIsUploading] = useState(false);
  const [sendError, setSendError] = useState('');
  const [mentionPicker, setMentionPicker] = useState(null);
  const [mentionHighlight, setMentionHighlight] = useState(0);
  const [recordingState, setRecordingState] = useState('idle'); // idle | requesting-permission | recording
  const [recordingElapsedSec, setRecordingElapsedSec] = useState(0);
  const [recordingLevels, setRecordingLevels] = useState([]);
  const mediaRecorderRef = useRef(null);
  const recordedChunksRef = useRef([]);
  const mediaStreamRef = useRef(null);
  const recordingStartRef = useRef(0);
  const recordingIntervalRef = useRef(null);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const waveformIntervalRef = useRef(null);
  const sendErrorTimerRef = useRef(null);

  const SEND_ERROR_AUTO_CLEAR_MS = 5000;

  const showSendError = useCallback((message) => {
    if (sendErrorTimerRef.current) {
      clearTimeout(sendErrorTimerRef.current);
      sendErrorTimerRef.current = null;
    }
    setSendError(message);
    if (message) {
      sendErrorTimerRef.current = setTimeout(() => {
        setSendError('');
        sendErrorTimerRef.current = null;
      }, SEND_ERROR_AUTO_CLEAR_MS);
    }
  }, []);

  const sendTypingStart = useMessagesStore((state) => state.sendTypingStart);
  const sendTypingStop = useMessagesStore((state) => state.sendTypingStop);
  const activeChannelId = useMessagesStore((state) => state.activeChannelId);
  const replyTarget = useMessagesStore((state) => state.replyTarget);
  const clearReplyTarget = useMessagesStore((state) => state.clearReplyTarget);
  const isSuggestingReplies = useMessagesStore((state) => state.isSuggestingReplies);
  const replySuggestions = useMessagesStore((state) => state.replySuggestions);
  const suggestReplies = useMessagesStore((state) => state.suggestReplies);
  const clearReplySuggestions = useMessagesStore((state) => state.clearReplySuggestions);
  const typingStopTimerRef = useRef(null);
  const isTypingRef = useRef(false);

  useEffect(() => {
    if (replyTarget?.id != null) {
      textareaRef.current?.focus();
    }
  }, [replyTarget?.id]);

  useEffect(() => {
    return () => {
      clearReplySuggestions();
      if (typingStopTimerRef.current) {
        clearTimeout(typingStopTimerRef.current);
        typingStopTimerRef.current = null;
      }
      if (sendErrorTimerRef.current) {
        clearTimeout(sendErrorTimerRef.current);
        sendErrorTimerRef.current = null;
      }
      isTypingRef.current = false;

      if (mediaRecorderRef.current) {
        mediaRecorderRef.current.onstop = null;
        if (mediaRecorderRef.current.state === 'recording') {
          mediaRecorderRef.current.stop();
        }
      }
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
      if (recordingIntervalRef.current) {
        clearInterval(recordingIntervalRef.current);
        recordingIntervalRef.current = null;
      }
      if (waveformIntervalRef.current) {
        clearInterval(waveformIntervalRef.current);
        waveformIntervalRef.current = null;
      }
      audioContextRef.current?.close?.();
      audioContextRef.current = null;
      analyserRef.current = null;
    };
  }, [activeChannelId]);

  const mentionCandidates = useMemo(() => {
    if (!mentionPicker) return [];
    const q = mentionPicker.query.toLowerCase();

    const channelWideCandidates = [
      { id: 'here', name: 'here' },
      { id: 'channel', name: 'channel' },
    ].filter((c) => !q || c.name.includes(q));

    const memberCandidates = channelMembers
      .filter((m) => m?.id && Number(m.id) !== Number(currentUserId))
      .filter((m) => !q || m.name?.toLowerCase().includes(q));

    return [...channelWideCandidates, ...memberCandidates].slice(0, 8);
  }, [channelMembers, currentUserId, mentionPicker]);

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

  const revokePendingVoiceUrl = useCallback((entry) => {
    if (entry?.kind === 'voice' && entry.previewUrl) {
      URL.revokeObjectURL(entry.previewUrl);
    }
  }, []);

  const stopMediaTracks = useCallback(() => {
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    mediaStreamRef.current = null;
  }, []);

  const clearRecordingInterval = useCallback(() => {
    if (recordingIntervalRef.current) {
      clearInterval(recordingIntervalRef.current);
      recordingIntervalRef.current = null;
    }
  }, []);

  const stopWaveformAnalysis = useCallback(() => {
    if (waveformIntervalRef.current) {
      clearInterval(waveformIntervalRef.current);
      waveformIntervalRef.current = null;
    }
    audioContextRef.current?.close?.();
    audioContextRef.current = null;
    analyserRef.current = null;
    setRecordingLevels([]);
  }, []);

  const startWaveformAnalysis = useCallback((stream) => {
    setRecordingLevels(Array(RECORDING_WAVEFORM_BAR_COUNT).fill(0));
    try {
      const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextCtor) return;
      const audioCtx = new AudioContextCtor();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      audioContextRef.current = audioCtx;
      analyserRef.current = analyser;

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      waveformIntervalRef.current = setInterval(() => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteTimeDomainData(dataArray);
        let max = 0;
        for (let i = 0; i < dataArray.length; i++) {
          const deviation = Math.abs(dataArray[i] - 128);
          if (deviation > max) max = deviation;
        }
        const level = Math.min(1, (max / 128) * 2.5);
        setRecordingLevels((prev) => [...prev.slice(1), level]);
      }, 100);
    } catch {
      // waveform visualization is best-effort; recording still works without it
    }
  }, []);

  const addVoiceEntry = useCallback((blob, durationSec) => {
    const file = blobToVoiceFile(blob);
    const entry = {
      id: `voice-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      file,
      status: 'pending',
      metadata: null,
      error: null,
      kind: 'voice',
      duration: durationSec,
      previewUrl: URL.createObjectURL(blob),
    };
    setPendingFiles((prev) => (prev.length >= MAX_FILES ? prev : [...prev, entry]));
  }, []);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current?.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
  }, []);

  const cancelRecording = useCallback(() => {
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.onstop = null;
      if (mediaRecorderRef.current.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
    }
    stopMediaTracks();
    clearRecordingInterval();
    stopWaveformAnalysis();
    setRecordingState('idle');
    setRecordingElapsedSec(0);
  }, [stopMediaTracks, clearRecordingInterval, stopWaveformAnalysis]);

  const startRecording = useCallback(async () => {
    if (pendingFiles.length >= MAX_FILES || isSending || isUploading) return;
    showSendError('');
    setRecordingState('requesting-permission');
    try {
      const stream = await getLocalAudioStream();
      mediaStreamRef.current = stream;
      recordedChunksRef.current = [];
      const recorder = new MediaRecorder(stream, { mimeType: SUPPORTED_AUDIO_MIME_TYPE });
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: SUPPORTED_AUDIO_MIME_TYPE });
        const durationSec = Math.max(1, Math.round((Date.now() - recordingStartRef.current) / 1000));
        stopMediaTracks();
        clearRecordingInterval();
        stopWaveformAnalysis();
        setRecordingState('idle');
        setRecordingElapsedSec(0);
        addVoiceEntry(blob, durationSec);
      };
      mediaRecorderRef.current = recorder;
      recordingStartRef.current = Date.now();
      recorder.start();
      startWaveformAnalysis(stream);
      setRecordingState('recording');
      recordingIntervalRef.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - recordingStartRef.current) / 1000);
        setRecordingElapsedSec(elapsed);
        if (elapsed >= MAX_RECORDING_SECONDS) {
          stopRecording();
        }
      }, 250);
    } catch (err) {
      setRecordingState('idle');
      showSendError(err instanceof MediaPermissionError ? err.message : 'Could not start recording');
      stopMediaTracks();
    }
  }, [
    pendingFiles.length,
    isSending,
    isUploading,
    stopMediaTracks,
    clearRecordingInterval,
    stopWaveformAnalysis,
    startWaveformAnalysis,
    addVoiceEntry,
    stopRecording,
  ]);

  const handleSend = useCallback(async () => {
    const textarea = textareaRef.current;
    if (!textarea || isReadOnly || isSending || isUploading || recordingState !== 'idle') return;

    const content = draftText.trim();
    const hasPending = pendingFiles.length > 0;

    if (!content && !hasPending) return;

    showSendError('');

    let attachments = [];
    if (hasPending) {
      setIsUploading(true);
      try {
        const results = await Promise.all(pendingFiles.map((entry) => uploadSingleFile(entry)));
        const failed = results.find((result) => !result.ok);
        if (failed) {
          showSendError(failed.error || 'One or more files failed to upload');
          return;
        }
        attachments = results
          .map((result, idx) => {
            if (!result.metadata) return null;
            const entry = pendingFiles[idx];
            return entry?.kind === 'voice' ? { ...result.metadata, duration: entry.duration } : result.metadata;
          })
          .filter(Boolean);
      } finally {
        setIsUploading(false);
      }
    }

    if (!content && attachments.length === 0) return;

    try {
      textarea.value = '';
      textarea.style.height = 'auto';
      setDraftText('');
      pendingFiles.forEach(revokePendingVoiceUrl);
      setPendingFiles([]);
      clearReplySuggestions();

      if (typingStopTimerRef.current) {
        clearTimeout(typingStopTimerRef.current);
        typingStopTimerRef.current = null;
      }
      if (isTypingRef.current) {
        isTypingRef.current = false;
        sendTypingStop();
      }

      await onSend({ content, attachments });
      requestAnimationFrame(() => {
        textareaRef.current?.focus();
      });
    } catch (err) {
      showSendError(err.response?.data?.error || err.message || 'Failed to send message');
    }
  }, [onSend, isReadOnly, isSending, isUploading, recordingState, draftText, pendingFiles, uploadSingleFile, sendTypingStop, revokePendingVoiceUrl, clearReplySuggestions]);

  const handleSuggestReplies = useCallback(async () => {
    if (isSuggestingReplies || !activeChannelId) return;
    showSendError('');
    try {
      await suggestReplies(activeChannelId);
    } catch (err) {
      showSendError(err.response?.data?.error || 'Failed to suggest replies');
    }
  }, [isSuggestingReplies, activeChannelId, suggestReplies]);

  const handleSelectSuggestion = useCallback(
    (text) => {
      setDraftText(text);
      clearReplySuggestions();
      requestAnimationFrame(() => {
        const textarea = textareaRef.current;
        if (!textarea) return;
        textarea.style.height = 'auto';
        textarea.style.height = `${Math.min(textarea.scrollHeight, 120)}px`;
        textarea.focus();
      });
    },
    [clearReplySuggestions]
  );

  const insertMention = useCallback(
    (member) => {
      const textarea = textareaRef.current;
      if (!textarea || !mentionPicker || !member?.name) return;

      const before = draftText.slice(0, mentionPicker.startIndex);
      const after = draftText.slice(textarea.selectionStart);
      const mentionText = `@${member.name} `;
      const next = `${before}${mentionText}${after}`;

      setDraftText(next);
      setMentionPicker(null);
      setMentionHighlight(0);

      requestAnimationFrame(() => {
        const pos = before.length + mentionText.length;
        textarea.focus();
        textarea.setSelectionRange(pos, pos);
      });
    },
    [draftText, mentionPicker]
  );

  const handleKeyDown = (e) => {
    if (mentionPicker && mentionCandidates.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setMentionHighlight((i) => (i + 1) % mentionCandidates.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setMentionHighlight((i) => (i - 1 + mentionCandidates.length) % mentionCandidates.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        insertMention(mentionCandidates[mentionHighlight]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setMentionPicker(null);
        return;
      }
    }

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

    const mentionState = getMentionState(el.value, el.selectionStart);
    if (mentionState && channelMembers.length > 0) {
      setMentionPicker(mentionState);
      setMentionHighlight(0);
    } else {
      setMentionPicker(null);
    }

    if (el.value.trim()) {
      if (!isTypingRef.current) {
        isTypingRef.current = true;
        sendTypingStart();
      }
      if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = setTimeout(() => {
        isTypingRef.current = false;
        sendTypingStop();
      }, 2750);
    } else if (isTypingRef.current) {
      if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
      isTypingRef.current = false;
      sendTypingStop();
    }
  };

  const handleFileSelect = (e) => {
    const selected = Array.from(e.target.files || []);
    e.target.value = '';
    showSendError('');

    setPendingFiles((prev) => {
      const remaining = MAX_FILES - prev.length;
      if (remaining <= 0) return prev;
      return [...prev, ...selected.slice(0, remaining).map(createFileEntry)];
    });
  };

  const handleRemoveFile = (id) => {
    setPendingFiles((prev) => {
      const removed = prev.find((entry) => entry.id === id);
      revokePendingVoiceUrl(removed);
      return prev.filter((entry) => entry.id !== id);
    });
  };

  const handleRetryFile = async (entry) => {
    showSendError('');
    await uploadSingleFile(entry);
  };

  const trimmedDraft = draftText.trim();
  const hasFileErrors = pendingFiles.some((f) => f.status === 'error');
  const canSend =
    !isSending &&
    !isUploading &&
    !isReadOnly &&
    !hasFileErrors &&
    recordingState === 'idle' &&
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
          {pendingFiles.map((entry) => {
            if (entry.kind === 'voice') {
              return (
                <div key={entry.id} className="flex items-center gap-1.5">
                  <VoiceNotePlayer src={entry.previewUrl} duration={entry.duration} variant="compact" />
                  <div className="flex flex-col items-center gap-1">
                    {entry.status === 'uploading' && (
                      <span className="text-[10px] text-ink-muted">Uploading…</span>
                    )}
                    {entry.status === 'error' && (
                      <button
                        type="button"
                        onClick={() => handleRetryFile(entry)}
                        className="text-[10px] text-accent-warm hover:underline"
                      >
                        Retry
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveFile(entry.id)}
                      className="shrink-0 text-ink-muted hover:text-ink-primary"
                      aria-label="Remove voice message"
                    >
                      ×
                    </button>
                  </div>
                </div>
              );
            }

            return (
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
            );
          })}
        </div>
      )}

      {replyTarget && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border-l-2 border-accent-warm/50 bg-warm-surface px-3 py-1.5">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-accent-warm">Replying to {replyTarget.senderName}</p>
            <p className="truncate text-xs text-ink-muted">{replyTarget.preview}</p>
          </div>
          <button
            type="button"
            onClick={clearReplyTarget}
            aria-label="Cancel reply"
            className="shrink-0 rounded-md p-1 text-ink-muted transition-colors hover:bg-stone-200/60 hover:text-ink-primary"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
      )}

      {replySuggestions.length > 0 && (
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          {replySuggestions.map((suggestion, i) => (
            <button
              key={i}
              type="button"
              onClick={() => handleSelectSuggestion(suggestion)}
              className="rounded-full border border-stone-200/60 bg-warm-surface px-3 py-1.5 text-xs font-medium text-ink-primary transition-colors hover:bg-accent-warm/10 hover:text-accent-warm"
            >
              {suggestion}
            </button>
          ))}
          <button
            type="button"
            onClick={clearReplySuggestions}
            aria-label="Dismiss suggestions"
            className="shrink-0 rounded-md p-1 text-ink-muted transition-colors hover:bg-stone-200/60 hover:text-ink-primary"
          >
            ×
          </button>
        </div>
      )}

      {recordingState === 'recording' && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-semantic-error/30 bg-semantic-error/5 px-3 py-1.5">
          <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-semantic-error" aria-hidden="true" />
          <div className="flex h-6 flex-1 items-center gap-[2px]" role="img" aria-label="Recording audio level">
            {recordingLevels.map((level, i) => (
              <span
                key={i}
                className="min-w-[2px] flex-1 rounded-full bg-semantic-error"
                style={{ height: `${Math.max(15, level * 100)}%` }}
              />
            ))}
          </div>
          <span
            className={`shrink-0 text-xs font-medium tabular-nums ${
              recordingElapsedSec >= RECORDING_WARNING_THRESHOLD_SECONDS ? 'text-semantic-error' : 'text-ink-primary'
            }`}
          >
            {formatDuration(recordingElapsedSec)}
          </span>
          <button
            type="button"
            onClick={cancelRecording}
            aria-label="Cancel recording"
            className="shrink-0 rounded-md p-1 text-ink-muted transition-colors hover:bg-stone-200/60 hover:text-ink-primary"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
      )}

      <div className="relative flex items-end gap-2">
        {mentionPicker && mentionCandidates.length > 0 && (
          <ul
            className="absolute bottom-full left-12 z-50 mb-2 max-h-48 w-64 overflow-y-auto rounded-lg border border-stone-200/60 bg-card-base py-1 shadow-dropdown"
            role="listbox"
          >
            {mentionCandidates.map((member, index) => (
              <li key={member.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={index === mentionHighlight}
                  onMouseDown={(ev) => ev.preventDefault()}
                  onClick={() => insertMention(member)}
                  className={`flex w-full px-3 py-2 text-left text-sm ${
                    index === mentionHighlight
                      ? 'bg-warm-surface text-ink-primary'
                      : 'text-ink-primary hover:bg-warm-surface'
                  }`}
                >
                  @{member.name}
                </button>
              </li>
            ))}
          </ul>
        )}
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
          disabled={pendingFiles.length >= MAX_FILES || isSending || isUploading || recordingState !== 'idle'}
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
        {channelType === 'DM' && (
          <button
            type="button"
            onClick={handleSuggestReplies}
            disabled={isSuggestingReplies || isSending || isUploading || recordingState !== 'idle'}
            aria-label="Suggest replies"
            title="Suggest replies"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-stone-200/60 text-ink-muted transition-colors hover:bg-warm-surface hover:text-ink-primary disabled:opacity-50"
          >
            {isSuggestingReplies ? (
              <span className="text-xs font-medium">…</span>
            ) : (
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
                  d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 0 0-2.456 2.456Z"
                />
              </svg>
            )}
          </button>
        )}
        {canRecordAudio && (
          <button
            type="button"
            onClick={recordingState === 'recording' ? stopRecording : startRecording}
            disabled={
              recordingState === 'requesting-permission' ||
              (recordingState === 'idle' && (pendingFiles.length >= MAX_FILES || isSending || isUploading))
            }
            aria-label={recordingState === 'recording' ? 'Stop recording' : 'Record voice message'}
            className={`flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border transition-colors disabled:opacity-50 ${
              recordingState === 'recording'
                ? 'border-semantic-error bg-semantic-error text-white hover:bg-semantic-error/90'
                : 'border-stone-200/60 text-ink-muted hover:bg-warm-surface hover:text-ink-primary'
            }`}
          >
            {recordingState === 'recording' ? (
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true">
                <rect x="6" y="6" width="12" height="12" rx="1.5" />
              </svg>
            ) : (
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
                  d="M12 18.75a6 6 0 0 0 6-6v-1.5m-6 7.5a6 6 0 0 1-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 0 1-3-3V4.5a3 3 0 1 1 6 0v8.25a3 3 0 0 1-3 3Z"
                />
              </svg>
            )}
          </button>
        )}
        <textarea
          ref={textareaRef}
          rows={1}
          maxLength={MAX_LENGTH}
          value={draftText}
          placeholder="Type a message..."
          disabled={recordingState !== 'idle'}
          onKeyDown={handleKeyDown}
          onChange={handleInput}
          className="max-h-[120px] min-h-[40px] flex-1 resize-none rounded-lg border border-stone-200/60 bg-warm-surface px-3 py-2 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent-warm focus:outline-none disabled:opacity-50"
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
