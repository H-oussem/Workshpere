import { useEffect, useState } from 'react';
import CallAvatarPulse from './CallAvatarPulse';
import CallCardShell from './CallCardShell';
import CallControlButton from './CallControlButton';
import CallOverlayBackdrop from './CallOverlayBackdrop';
import useCallsStore from '../../store/callsStore';
import { shouldShowSpeakerToggle } from '../../utils/callAudioOutput';
import { formatCallDuration, isTrackMuted } from '../../utils/callDisplay';

function MicIcon({ muted }) {
  if (muted) {
    return (
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5" aria-hidden="true">
        <line x1="1" y1="1" x2="23" y2="23" />
        <path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6" />
        <path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23" />
        <line x1="12" y1="19" x2="12" y2="23" />
        <line x1="8" y1="23" x2="16" y2="23" />
      </svg>
    );
  }
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5" aria-hidden="true">
      <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1="12" y1="19" x2="12" y2="23" />
      <line x1="8" y1="23" x2="16" y2="23" />
    </svg>
  );
}

function SpeakerIcon({ off }) {
  if (off) {
    return (
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5" aria-hidden="true">
        <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
        <line x1="23" y1="9" x2="17" y2="15" />
        <line x1="17" y1="9" x2="23" y2="15" />
      </svg>
    );
  }
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5" aria-hidden="true">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" />
    </svg>
  );
}

function PhoneDownIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-6 w-6 rotate-[135deg]" aria-hidden="true">
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  );
}

function ActiveCallOverlay() {
  const callState = useCallsStore((s) => s.callState);
  const isMinimized = useCallsStore((s) => s.isMinimized);
  const peer = useCallsStore((s) => s.peer);
  const startedAt = useCallsStore((s) => s.startedAt);
  const localStream = useCallsStore((s) => s.localStream);
  const speakerOn = useCallsStore((s) => s.speakerOn);
  const toggleSpeaker = useCallsStore((s) => s.toggleSpeaker);
  const endCall = useCallsStore((s) => s.endCall);
  const toggleMute = useCallsStore((s) => s.toggleMute);
  const setMinimized = useCallsStore((s) => s.setMinimized);
  const remoteStream = useCallsStore((s) => s.remoteStream);
  const remoteAudioAttached = useCallsStore((s) => s.remoteAudioAttached);
  const bindRemoteAudio = useCallsStore((s) => s.bindRemoteAudio);

  const [elapsed, setElapsed] = useState('00:00');
  const [trackMuted, setTrackMuted] = useState(false);
  const [showSpeakerControl, setShowSpeakerControl] = useState(false);

  const isCallAudioActive = callState === 'connecting' || callState === 'active';
  const isVisible = !isMinimized && isCallAudioActive;

  useEffect(() => {
    if (!isCallAudioActive) {
      setShowSpeakerControl(false);
      return undefined;
    }

    let cancelled = false;
    shouldShowSpeakerToggle().then((supported) => {
      if (!cancelled) setShowSpeakerControl(supported);
    });

    return () => {
      cancelled = true;
    };
  }, [isCallAudioActive]);

  useEffect(() => {
    if (!localStream) {
      setTrackMuted(false);
      return undefined;
    }

    const sync = () => setTrackMuted(isTrackMuted(localStream));
    sync();
    const track = localStream.getAudioTracks()[0];
    track?.addEventListener('mute', sync);
    track?.addEventListener('unmute', sync);

    return () => {
      track?.removeEventListener('mute', sync);
      track?.removeEventListener('unmute', sync);
    };
  }, [localStream]);

  useEffect(() => {
    if (callState !== 'active' || !startedAt) return undefined;

    const tick = () => setElapsed(formatCallDuration(Date.now() - startedAt));
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [callState, startedAt]);

  if (!isCallAudioActive) return null;

  const statusLabel = callState === 'connecting' ? 'Connecting…' : elapsed;
  const controlsDisabled = callState === 'connecting';

  return (
    <>
      {!isVisible ? null : (
      <CallOverlayBackdrop>
        <CallCardShell shadow="premium-md" className="relative max-w-sm">
          <div className="mb-4 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setMinimized(true)}
              className="rounded-lg p-2 text-ink-muted transition-colors hover:bg-warm-surface hover:text-ink-primary"
              aria-label="Minimize call"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5" aria-hidden="true">
                <path d="M15 18l-6-6 6-6" />
              </svg>
            </button>
            <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">
              Active Call
            </p>
            <span className="w-9" aria-hidden="true" />
          </div>

          <CallAvatarPulse user={peer} size="2xl" ringClassName="border-semantic-success/40" />

          <div className="mt-4 text-center">
            <p className="font-display text-xl font-semibold text-ink-primary">
              {peer?.name || 'Call'}
            </p>
            <p className="mt-1 font-mono text-sm text-ink-muted">{statusLabel}</p>
            {callState === 'active' && remoteStream && !remoteAudioAttached && (
              <button
                type="button"
                onClick={() => bindRemoteAudio()}
                className="mt-2 text-xs font-medium text-accent-warm underline-offset-2 hover:underline"
              >
                Tap to enable audio
              </button>
            )}
          </div>

          <div className="mt-4 flex justify-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-semantic-success/30 bg-semantic-success/10 px-3 py-1 text-xs font-medium text-semantic-success">
              <span className="h-1.5 w-1.5 rounded-full bg-semantic-success" />
              Peer-to-Peer Encrypted
            </span>
          </div>

          <div className={`mt-8 flex items-end justify-center ${showSpeakerControl ? 'gap-6' : 'gap-8'}`}>
            <CallControlButton
              label={trackMuted ? 'Unmute' : 'Mute'}
              variant={trackMuted ? 'active' : 'neutral'}
              disabled={controlsDisabled}
              onClick={toggleMute}
              icon={<MicIcon muted={trackMuted} />}
              ariaLabel={trackMuted ? 'Unmute microphone' : 'Mute microphone'}
            />
            {showSpeakerControl && (
              <CallControlButton
                label={speakerOn ? 'Speaker' : 'Earpiece'}
                variant={speakerOn ? 'neutral' : 'active'}
                disabled={controlsDisabled}
                onClick={toggleSpeaker}
                icon={<SpeakerIcon off={!speakerOn} />}
                ariaLabel={speakerOn ? 'Switch to earpiece' : 'Switch to speaker'}
              />
            )}
            <CallControlButton
              label="End Call"
              variant="danger"
              size="lg"
              onClick={endCall}
              icon={<PhoneDownIcon />}
              ariaLabel="End call"
            />
          </div>
        </CallCardShell>
      </CallOverlayBackdrop>
      )}
    </>
  );
}

export default ActiveCallOverlay;
