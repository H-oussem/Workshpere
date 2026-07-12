import { getIceConfig } from './calls.service';
import { logCallAudio } from '../utils/callAudioDebug';

let iceConfigPromise = null;
let iceConfigFetchedAt = 0;
// This attempt timeout is the real deadline owner (see calls.service.js comment) — it drives
// both the retry decision and aborts the underlying request via AbortController, so the two
// timeouts can't silently race each other or leave a stale request running in the background.
const ICE_CONFIG_ATTEMPT_TIMEOUT_MS = 3_500;
const ICE_CONFIG_RETRY_DELAY_MS = 400;
const ICE_CONFIG_MAX_ATTEMPTS = 2;
// TURN providers (e.g. Metered.ca) issue time-limited credentials (commonly ~24h) — refresh
// the cache before they expire so a long-lived tab doesn't silently degrade to STUN-only.
const ICE_CONFIG_TTL_MS = 20 * 60 * 60 * 1000;
const ICE_GATHER_TIMEOUT_MS = 8_000;

export class MediaPermissionError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
    this.name = 'MediaPermissionError';
  }
}

async function fetchIceServersOnce() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ICE_CONFIG_ATTEMPT_TIMEOUT_MS);

  try {
    const data = await getIceConfig({ signal: controller.signal });
    const iceServers = data.iceServers;
    const hasTurn = Array.isArray(iceServers)
      && iceServers.some((server) => server.username && server.credential);
    logCallAudio('loadIceConfig:loaded', {
      serverCount: iceServers?.length ?? 0,
      hasTurn,
    });
    if (!hasTurn) {
      console.warn(
        '[WebRTC] ICE config has no TURN credentials — phone-to-phone on cellular may fail.'
      );
    }
    return iceServers;
  } finally {
    clearTimeout(timer);
  }
}

export async function loadIceConfig() {
  if (iceConfigPromise && iceConfigFetchedAt && Date.now() - iceConfigFetchedAt > ICE_CONFIG_TTL_MS) {
    logCallAudio('loadIceConfig:cache-expired');
    iceConfigPromise = null;
  }

  if (!iceConfigPromise) {
    iceConfigPromise = (async () => {
      let lastErr;
      for (let attempt = 1; attempt <= ICE_CONFIG_MAX_ATTEMPTS; attempt += 1) {
        try {
          return await fetchIceServersOnce();
        } catch (err) {
          lastErr = err;
          logCallAudio('loadIceConfig:attempt-failed', {
            attempt,
            maxAttempts: ICE_CONFIG_MAX_ATTEMPTS,
            errorMessage: err?.message,
          });
          if (attempt < ICE_CONFIG_MAX_ATTEMPTS) {
            await new Promise((resolve) => setTimeout(resolve, ICE_CONFIG_RETRY_DELAY_MS));
          }
        }
      }
      throw lastErr;
    })()
      .then((iceServers) => {
        iceConfigFetchedAt = Date.now();
        return iceServers;
      })
      .catch((err) => {
        iceConfigPromise = null;
        throw err;
      });
  }
  return iceConfigPromise;
}

/**
 * QA-only: forces iceTransportPolicy='relay' so a manual test can conclusively prove a call
 * completes via TURN alone, instead of possibly succeeding via a lucky direct/STUN path.
 * Never a production default — off unless explicitly set.
 */
export function shouldForceRelay() {
  if (typeof window === 'undefined') return false;

  const envFlag = import.meta.env.VITE_CALL_FORCE_RELAY === 'true';
  let queryFlag;
  try {
    queryFlag = new URLSearchParams(window.location.search).get('forceRelay') === '1';
  } catch {
    queryFlag = false;
  }

  const forced = envFlag || queryFlag;
  if (forced) {
    console.info(
      '[WebRTC] iceTransportPolicy=relay (forced via VITE_CALL_FORCE_RELAY or ?forceRelay=1) — TURN-only test mode'
    );
    if (import.meta.env.PROD) {
      console.warn(
        '🚨 [WebRTC] forceRelay is active in a PRODUCTION build — this forces every call ' +
        'through TURN and should only be on for a deliberate manual QA session.'
      );
    }
  }
  return forced;
}

export async function getLocalAudioStream() {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new MediaPermissionError('NOT_FOUND', 'Microphone not available in this browser');
  }

  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });
  } catch (err) {
    if (err.name === 'NotAllowedError') {
      throw new MediaPermissionError(
        'PERMISSION_DENIED',
        'Microphone access required — please allow access in your browser settings'
      );
    }
    if (err.name === 'NotFoundError') {
      throw new MediaPermissionError('NOT_FOUND', 'No microphone found on this device');
    }
    throw err;
  }
}

export function serializeIceCandidate(candidate) {
  if (!candidate?.candidate) return null;
  return {
    candidate: candidate.candidate,
    sdpMid: candidate.sdpMid ?? null,
    sdpMLineIndex: candidate.sdpMLineIndex ?? null,
  };
}

export function serializeSessionDescription(desc) {
  if (!desc?.sdp) return null;
  return { type: desc.type, sdp: desc.sdp };
}

export function normalizeIceCandidate(candidate) {
  if (!candidate) return null;
  const init = typeof candidate === 'string'
    ? { candidate, sdpMid: null, sdpMLineIndex: null }
    : {
        candidate: candidate.candidate,
        sdpMid: candidate.sdpMid ?? null,
        sdpMLineIndex: candidate.sdpMLineIndex ?? null,
      };
  if (!init.candidate) return null;
  return init;
}

export async function waitForIceGatheringComplete(pc, timeoutMs = ICE_GATHER_TIMEOUT_MS) {
  if (pc.iceGatheringState === 'complete') return;

  await new Promise((resolve) => {
    const timer = setTimeout(resolve, timeoutMs);

    const check = () => {
      if (pc.iceGatheringState === 'complete') {
        clearTimeout(timer);
        resolve();
      }
    };

    pc.addEventListener('icegatheringstatechange', check);
    const previous = pc.onicegatheringstatechange;
    pc.onicegatheringstatechange = () => {
      if (typeof previous === 'function') previous();
      check();
    };
    check();
  });
}

export async function createPeerConnection({
  onIceCandidate,
  onTrack,
  onConnectionStateChange,
  onIceConnectionStateChange,
}) {
  let iceServers;
  try {
    iceServers = await loadIceConfig();
  } catch (err) {
    console.error(
      '[WebRTC] ICE config fetch failed after retries — proceeding with STUN-only fallback ' +
      '(TURN unavailable, cellular calls will likely fail):',
      err.message
    );
    logCallAudio('createPeerConnection:ice-config-fallback', { errorMessage: err.message });
    iceServers = [{ urls: 'stun:stun.l.google.com:19302' }];
  }

  const iceTransportPolicy = shouldForceRelay() ? 'relay' : 'all';

  const pc = new RTCPeerConnection({
    iceServers,
    iceTransportPolicy,
    iceCandidatePoolSize: 4,
    bundlePolicy: 'max-bundle',
  });

  pc.onicecandidate = (event) => {
    if (event.candidate && onIceCandidate) {
      onIceCandidate(event.candidate);
    }
  };

  pc.ontrack = (event) => {
    logCallAudio('RTCPeerConnection:ontrack', {
      track: event.track,
      streamCount: event.streams?.length ?? 0,
      streams: event.streams?.map((s) => ({
        id: s.id,
        audioTracks: s.getAudioTracks().map((t) => ({
          id: t.id,
          readyState: t.readyState,
          muted: t.muted,
          enabled: t.enabled,
        })),
      })),
      transceiver: event.transceiver
        ? {
            direction: event.transceiver.direction,
            currentDirection: event.transceiver.currentDirection,
            mid: event.transceiver.mid,
          }
        : null,
    });

    if (!onTrack) return;
    const stream = event.streams?.[0]
      ?? (event.track ? new MediaStream([event.track]) : null);
    onTrack(stream);
  };

  pc.onconnectionstatechange = () => {
    if (onConnectionStateChange) {
      onConnectionStateChange(pc.connectionState);
    }
  };

  pc.oniceconnectionstatechange = () => {
    onIceConnectionStateChange?.(pc.iceConnectionState);
    if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'disconnected') {
      console.warn('[WebRTC] ICE connection state:', pc.iceConnectionState);
    }
  };

  return pc;
}

export async function createOffer(pc) {
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  return offer;
}

export async function createAnswer(pc, offer) {
  await pc.setRemoteDescription(new RTCSessionDescription(offer));
  const answer = await pc.createAnswer();
  await pc.setLocalDescription(answer);
  return answer;
}

export async function setRemoteDescription(pc, sdp) {
  await pc.setRemoteDescription(new RTCSessionDescription(sdp));
}

export async function addIceCandidate(pc, candidate) {
  const init = normalizeIceCandidate(candidate);
  if (!init) return;
  await pc.addIceCandidate(new RTCIceCandidate(init));
}

export function closePeerConnection(pc, localStream) {
  if (localStream) {
    localStream.getTracks().forEach((track) => {
      track.stop();
    });
  }

  if (pc) {
    pc.onicecandidate = null;
    pc.ontrack = null;
    pc.onconnectionstatechange = null;
    pc.oniceconnectionstatechange = null;
    pc.close();
  }

  return { pc: null, localStream: null };
}

export async function drainIceCandidateQueue(pc, queue) {
  const pending = [...queue];
  queue.length = 0;
  for (const candidate of pending) {
    await addIceCandidate(pc, candidate);
  }
}
