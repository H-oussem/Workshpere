/** RCA logging — enable with VITE_CALL_AUDIO_DEBUG=true when debugging call audio. */
export const CALL_AUDIO_DEBUG = import.meta.env.VITE_CALL_AUDIO_DEBUG === 'true';

export const PLAY_ATTEMPT_TIMEOUT_MS = 1_000;

function describeTrack(track) {
  if (!track) return null;
  return {
    id: track.id,
    kind: track.kind,
    label: track.label,
    readyState: track.readyState,
    enabled: track.enabled,
    muted: track.muted,
  };
}

function describeStream(stream) {
  if (!stream) return null;
  return {
    id: stream.id,
    active: stream.active,
    audioTracks: stream.getAudioTracks().map(describeTrack),
    videoTracks: stream.getVideoTracks().map(describeTrack),
  };
}

function describeAudioEl(audioEl) {
  if (!audioEl) return null;
  const rect = audioEl.getBoundingClientRect?.();
  return {
    paused: audioEl.paused,
    muted: audioEl.muted,
    volume: audioEl.volume,
    readyState: audioEl.readyState,
    networkState: audioEl.networkState,
    currentTime: audioEl.currentTime,
    sinkId: audioEl.sinkId ?? null,
    hasSrcObject: Boolean(audioEl.srcObject),
    srcObjectId: audioEl.srcObject?.id ?? null,
    srcObjectTracks: audioEl.srcObject?.getAudioTracks?.().map(describeTrack) ?? [],
    rect: rect
      ? { width: rect.width, height: rect.height, top: rect.top, left: rect.left }
      : null,
  };
}

function describePeerConnection(pc) {
  if (!pc) return null;
  return {
    connectionState: pc.connectionState,
    iceConnectionState: pc.iceConnectionState,
    iceGatheringState: pc.iceGatheringState,
    signalingState: pc.signalingState,
    senderCount: pc.getSenders?.().length ?? 0,
    receiverCount: pc.getReceivers?.().length ?? 0,
    audioReceivers: pc.getReceivers?.()
      .filter((r) => r.track?.kind === 'audio')
      .map((r) => describeTrack(r.track)) ?? [],
    audioSenders: pc.getSenders?.()
      .filter((s) => s.track?.kind === 'audio')
      .map((s) => describeTrack(s.track)) ?? [],
  };
}

export function logCallAudio(stage, details = {}) {
  if (!CALL_AUDIO_DEBUG) return;

  const payload = { stage, ...details };
  if (details.track) payload.track = describeTrack(details.track);
  if (details.stream) payload.stream = describeStream(details.stream);
  if (details.remoteStream) payload.remoteStream = describeStream(details.remoteStream);
  if (details.audioEl) payload.audioEl = describeAudioEl(details.audioEl);
  if (details.peerConnection) payload.peerConnection = describePeerConnection(details.peerConnection);

  delete payload.track;
  delete payload.stream;
  delete payload.remoteStream;
  delete payload.audioEl;
  delete payload.peerConnection;

  console.log('[CallAudio]', payload);
}

function playWithTimeout(audioEl, timeoutMs = PLAY_ATTEMPT_TIMEOUT_MS) {
  let timerId;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      const err = new Error(`play() timed out after ${timeoutMs}ms`);
      err.name = 'TimeoutError';
      reject(err);
    }, timeoutMs);
  });

  return Promise.race([audioEl.play(), timeoutPromise]).finally(() => {
    clearTimeout(timerId);
  });
}

export async function logPlayAttempt(audioEl, label) {
  if (!audioEl) {
    logCallAudio(`${label}:no-element`);
    return { ok: false, error: 'no audio element' };
  }

  logCallAudio(`${label}:play-attempt`, { audioEl });

  try {
    await playWithTimeout(audioEl);
    logCallAudio(`${label}:play-resolved`, { audioEl });
    return { ok: true };
  } catch (err) {
    logCallAudio(`${label}:play-rejected`, {
      audioEl,
      errorName: err?.name,
      errorMessage: err?.message,
      timedOut: err?.name === 'TimeoutError',
    });
    return { ok: false, error: err?.message, errorName: err?.name };
  }
}
