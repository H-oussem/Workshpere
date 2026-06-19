import { getIceConfig } from './calls.service';

let iceConfigPromise = null;

export class MediaPermissionError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
    this.name = 'MediaPermissionError';
  }
}

export async function loadIceConfig() {
  if (!iceConfigPromise) {
    iceConfigPromise = getIceConfig()
      .then((data) => data.iceServers)
      .catch((err) => {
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

export async function createPeerConnection({ onIceCandidate, onTrack, onConnectionStateChange }) {
  let iceServers;
  try {
    iceServers = await loadIceConfig();
  } catch (err) {
    console.warn('[WebRTC] ICE config fetch failed, using fallback STUN:', err.message);
    iceServers = [{ urls: 'stun:stun.l.google.com:19302' }];
  }

  const pc = new RTCPeerConnection({ iceServers });

  pc.onicecandidate = (event) => {
    if (event.candidate && onIceCandidate) {
      onIceCandidate(event.candidate);
    }
  };

  pc.ontrack = (event) => {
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
  if (!candidate) return;
  await pc.addIceCandidate(new RTCIceCandidate(candidate));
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
