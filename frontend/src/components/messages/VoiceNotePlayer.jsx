import { useEffect, useRef, useState } from 'react';
import { formatDuration } from '../../utils/fileDisplay';

const SEEK_STEP_SECONDS = 5;

function VoiceNotePlayer({ src, duration, isOwn = false, variant = 'default' }) {
  const audioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalDuration, setTotalDuration] = useState(duration ?? 0);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return undefined;

    const onTimeUpdate = () => setCurrentTime(audio.currentTime);
    const onLoadedMetadata = () => {
      if (!duration && Number.isFinite(audio.duration)) {
        setTotalDuration(audio.duration);
      }
    };
    const onEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('ended', onEnded);
    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('ended', onEnded);
    };
  }, [duration]);

  function togglePlay() {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio.play();
      setIsPlaying(true);
    }
  }

  function seekTo(seconds) {
    const audio = audioRef.current;
    if (!audio || !totalDuration) return;
    const clamped = Math.min(totalDuration, Math.max(0, seconds));
    audio.currentTime = clamped;
    setCurrentTime(clamped);
  }

  function handleSeekClick(e) {
    if (!totalDuration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    seekTo(ratio * totalDuration);
  }

  function handleSeekKeyDown(e) {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      seekTo(currentTime + SEEK_STEP_SECONDS);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      seekTo(currentTime - SEEK_STEP_SECONDS);
    } else if (e.key === 'Home') {
      e.preventDefault();
      seekTo(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      seekTo(totalDuration);
    }
  }

  const progressPct = totalDuration > 0 ? (currentTime / totalDuration) * 100 : 0;
  const isCompact = variant === 'compact';
  const displaySeconds = isPlaying || currentTime > 0 ? currentTime : totalDuration;

  return (
    <div
      className={`flex items-center gap-2 rounded-xl px-3 py-2 ${isCompact ? 'w-48' : 'w-64'} ${
        isOwn
          ? 'border border-white/30 bg-white/10 text-white'
          : 'border border-stone-200/60 bg-card-base text-ink-primary shadow-premium-sm'
      }`}
    >
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <audio ref={audioRef} src={src} preload="metadata" className="hidden" />
      <button
        type="button"
        onClick={togglePlay}
        aria-label={isPlaying ? 'Pause voice message' : 'Play voice message'}
        className={`flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full transition-colors ${
          isOwn ? 'bg-white/20 hover:bg-white/30' : 'bg-accent-warm/10 text-accent-warm hover:bg-accent-warm/20'
        }`}
      >
        {isPlaying ? (
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true">
            <path d="M6.75 5.25a.75.75 0 0 1 .75-.75h1.5a.75.75 0 0 1 .75.75v13.5a.75.75 0 0 1-.75.75h-1.5a.75.75 0 0 1-.75-.75V5.25ZM14.25 5.25a.75.75 0 0 1 .75-.75h1.5a.75.75 0 0 1 .75.75v13.5a.75.75 0 0 1-.75.75h-1.5a.75.75 0 0 1-.75-.75V5.25Z" />
          </svg>
        ) : (
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="ml-0.5 h-4 w-4" aria-hidden="true">
            <path d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.347a1.125 1.125 0 0 1 0 1.972l-11.54 6.347a1.125 1.125 0 0 1-1.667-.986V5.653Z" />
          </svg>
        )}
      </button>
      <div
        role="slider"
        tabIndex={0}
        aria-label="Seek voice message"
        aria-valuemin={0}
        aria-valuemax={Math.round(totalDuration)}
        aria-valuenow={Math.round(currentTime)}
        onClick={handleSeekClick}
        onKeyDown={handleSeekKeyDown}
        className="relative h-1.5 flex-1 cursor-pointer rounded-full bg-current/20 outline-none focus-visible:ring-2 focus-visible:ring-accent-warm"
      >
        <div
          className={`absolute inset-y-0 left-0 rounded-full ${isOwn ? 'bg-white' : 'bg-accent-warm'}`}
          style={{ width: `${progressPct}%` }}
        />
      </div>
      <span className="shrink-0 text-[10px] tabular-nums opacity-80">
        {formatDuration(displaySeconds)}
      </span>
    </div>
  );
}

export default VoiceNotePlayer;
