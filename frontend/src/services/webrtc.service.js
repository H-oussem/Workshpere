import { getIceConfig } from './calls.service';
import { logCallAudio } from '../utils/callAudioDebug';

let iceConfigPromise = null;
const ICE_CONFIG_TIMEOUT_MS = 5_000;
const ICE_GATHER_TIMEOUT_MS = 8_000;

export class MediaPermissionError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
    this.name = 'MediaPermissionError';
  }
}

export async function loadIceConfig() {
  if (!iceConfigPromise) {
    iceConfigPromise = Promise.race([
      getIceConfig().then((data) => {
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
      }),
      new Promise((_, reject) => {
        setTimeout(() => reject(new Error('ICE config timeout')), ICE_CONFIG_TIMEOUT_MS);
      }),
    ]).catch((err) => {
      iceConfigPromise = null;
      throw err;
    });
  }
  return iceConfigPromise;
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
    console.warn('[WebRTC] ICE config fetch failed, using fallback STUN:', err.message);
    iceServers = [{ urls: 'stun:stun.l.google.com:19302' }];
  }

  const pc = new RTCPeerConnection({
    iceServers,
    iceTransportPolicy: 'all',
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
