const STUN_SERVERS = {
  iceServers: [{ urls: import.meta.env.VITE_STUN_URL || 'stun:stun.l.google.com:19302' }],
};

export class MediaPermissionError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
    this.name = 'MediaPermissionError';
  }
}

export async function getLocalAudioStream() {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new MediaPermissionError('NOT_FOUND', 'Microphone not available in this browser');
  }

  try {
    return await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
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

export function createPeerConnection({ onIceCandidate, onTrack, onConnectionStateChange }) {
  const pc = new RTCPeerConnection(STUN_SERVERS);

  pc.onicecandidate = (event) => {
    if (event.candidate && onIceCandidate) {
      onIceCandidate(event.candidate);
    }
  };

  pc.ontrack = (event) => {
    if (onTrack) {
      onTrack(event.streams?.[0] || null);
    }
  };

  pc.onconnectionstatechange = () => {
    if (onConnectionStateChange) {
      onConnectionStateChange(pc.connectionState);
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
