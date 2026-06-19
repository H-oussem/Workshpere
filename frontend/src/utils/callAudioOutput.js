/**
 * Remote call audio routing. Never set audioEl.muted = true on the remote stream
 * element — on iOS Safari that can break outbound mic audio (WebKit #202405).
 */

export function isMobileCallUi() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(pointer: coarse)').matches
    || window.matchMedia('(max-width: 768px)').matches
  );
}

export function supportsAudioSinkSelection() {
  return (
    typeof HTMLMediaElement !== 'undefined'
    && typeof HTMLMediaElement.prototype.setSinkId === 'function'
  );
}

function isSpeakerLabel(label) {
  return /speaker|loud/i.test(label || '');
}

async function getAudioOutputDevices() {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices.filter((device) => device.kind === 'audiooutput');
}

export function pickAudioSinkId(outputs, mode) {
  if (!outputs.length) return null;

  const speakerDevice =
    outputs.find((device) => isSpeakerLabel(device.label)) ?? outputs[outputs.length - 1];
  const earpieceDevice =
    outputs.find((device) => device.deviceId === 'default')
    ?? outputs.find((device) => !isSpeakerLabel(device.label))
    ?? outputs[0];

  return mode === 'speaker' ? speakerDevice.deviceId : earpieceDevice.deviceId;
}

export async function applyRemoteAudioRoute(audioEl, { speakerOn }) {
  if (!audioEl) return { routed: false };

  audioEl.muted = false;
  audioEl.volume = 1;

  // Desktop: never call setSinkId — it can route to a silent output device.
  if (isDesktopFinePointer() || !supportsAudioSinkSelection()) {
    return { routed: false };
  }

  if (!(await canRouteAudio())) {
    return { routed: false };
  }

  try {
    const outputs = await getAudioOutputDevices();
    const sinkId = pickAudioSinkId(outputs, speakerOn ? 'speaker' : 'earpiece');
    if (sinkId) {
      await audioEl.setSinkId(sinkId);
      return { routed: true };
    }
  } catch {
    // Unsupported or blocked — system default output is used.
  }

  return { routed: false };
}

export function isDesktopFinePointer() {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

export async function shouldShowSpeakerToggle() {
  if (isDesktopFinePointer()) return false;
  return canRouteAudio();
}

export async function canRouteAudio() {
  if (!isMobileCallUi()) return false;
  if (!supportsAudioSinkSelection()) return false;

  try {
    const outputs = await getAudioOutputDevices();
    if (outputs.length < 2) return false;

    const hasSpeaker = outputs.some((device) => isSpeakerLabel(device.label));
    const hasEarpiece = outputs.some(
      (device) => device.deviceId === 'default' || !isSpeakerLabel(device.label)
    );

    return hasSpeaker && hasEarpiece;
  } catch {
    return false;
  }
}

export async function unlockCallAudio(audioEl) {
  if (!audioEl) return;

  try {
    audioEl.muted = false;
    audioEl.volume = 1;
    await audioEl.play().catch(() => {});

    if (!isDesktopFinePointer() && supportsAudioSinkSelection()) {
      await getAudioOutputDevices();
      await applyRemoteAudioRoute(audioEl, { speakerOn: true });
    }
  } catch {
    // Best-effort gesture priming — must never abort a call.
  }
}

export async function attachRemoteCallAudio(audioEl, remoteStream, { speakerOn = true } = {}) {
  if (!audioEl || !remoteStream) return false;

  const liveTracks = remoteStream.getAudioTracks().filter((track) => track.readyState === 'live');
  if (!liveTracks.length) return false;

  audioEl.srcObject = remoteStream;
  audioEl.muted = false;
  audioEl.volume = 1;

  const tryPlay = async () => {
    try {
      await audioEl.play();
      return true;
    } catch {
      return false;
    }
  };

  if (!(await tryPlay())) return false;

  const mutedTracks = liveTracks.filter((track) => track.muted);
  if (mutedTracks.length) {
    await new Promise((resolve) => {
      const timeout = setTimeout(resolve, 2500);
      const onUnmute = () => {
        if (liveTracks.some((track) => !track.muted)) {
          clearTimeout(timeout);
          mutedTracks.forEach((track) => track.removeEventListener('unmute', onUnmute));
          void tryPlay();
          resolve();
        }
      };
      mutedTracks.forEach((track) => track.addEventListener('unmute', onUnmute));
    });
  }

  await applyRemoteAudioRoute(audioEl, { speakerOn });
  return true;
}
