/**
 * Remote call audio routing. Never set audioEl.muted = true on the remote stream
 * element — on iOS Safari that can break outbound mic audio (WebKit #202405).
 */

import { logCallAudio, logPlayAttempt } from './callAudioDebug';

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
  if (!audioEl) {
    logCallAudio('unlockCallAudio:no-element');
    return;
  }

  try {
    audioEl.muted = false;
    audioEl.volume = 1;
    await logPlayAttempt(audioEl, 'unlockCallAudio');

    if (!isDesktopFinePointer() && supportsAudioSinkSelection()) {
      await getAudioOutputDevices();
      await applyRemoteAudioRoute(audioEl, { speakerOn: true });
    }
  } catch (err) {
    logCallAudio('unlockCallAudio:error', {
      errorName: err?.name,
      errorMessage: err?.message,
    });
  }
}

export function isRemoteAudioBound(audioEl, remoteStream) {
  if (!audioEl || !remoteStream) return false;
  if (audioEl.srcObject !== remoteStream) return false;
  return remoteStream.getAudioTracks().some((track) => track.readyState === 'live');
}

function scheduleUnmuteReplay(audioEl, liveTracks) {
  const mutedTracks = liveTracks.filter((track) => track.muted);
  if (!mutedTracks.length) return;

  logCallAudio('attachRemoteCallAudio:schedule-unmute-replay', {
    mutedTrackCount: mutedTracks.length,
  });

  const onUnmute = () => {
    if (liveTracks.some((track) => !track.muted)) {
      mutedTracks.forEach((track) => track.removeEventListener('unmute', onUnmute));
      logCallAudio('attachRemoteCallAudio:track-unmuted', {
        tracks: liveTracks.map((track) => ({
          id: track.id,
          muted: track.muted,
          readyState: track.readyState,
        })),
      });
      void logPlayAttempt(audioEl, 'attachRemoteCallAudio-after-unmute');
    }
  };
  mutedTracks.forEach((track) => track.addEventListener('unmute', onUnmute));
}

export async function attachRemoteCallAudio(
  audioEl,
  remoteStream,
  { speakerOn = true, forceReattach = false } = {},
) {
  logCallAudio('attachRemoteCallAudio:enter', {
    audioEl,
    remoteStream,
    speakerOn,
    forceReattach,
  });

  if (!audioEl || !remoteStream) {
    logCallAudio('attachRemoteCallAudio:abort-missing-input');
    return false;
  }

  const allTracks = remoteStream.getAudioTracks();
  const liveTracks = allTracks.filter((track) => track.readyState === 'live');
  logCallAudio('attachRemoteCallAudio:tracks', {
    allTracks: allTracks.map((track) => ({
      id: track.id,
      readyState: track.readyState,
      muted: track.muted,
      enabled: track.enabled,
    })),
    liveTrackCount: liveTracks.length,
  });

  if (!liveTracks.length) {
    logCallAudio('attachRemoteCallAudio:abort-no-live-tracks');
    return false;
  }

  if (!forceReattach && isRemoteAudioBound(audioEl, remoteStream)) {
    logCallAudio('attachRemoteCallAudio:already-bound-skip-reassign');
    const playResult = await logPlayAttempt(audioEl, 'attachRemoteCallAudio-replay');
    return playResult.ok;
  }

  if (audioEl.srcObject !== remoteStream) {
    audioEl.srcObject = remoteStream;
    audioEl.muted = false;
    audioEl.volume = 1;
    logCallAudio('attachRemoteCallAudio:srcObject-set', { audioEl, remoteStream });
  } else {
    logCallAudio('attachRemoteCallAudio:srcObject-unchanged', { audioEl, remoteStream });
  }

  const playResult = await logPlayAttempt(audioEl, 'attachRemoteCallAudio');
  if (!playResult.ok) return false;

  scheduleUnmuteReplay(audioEl, liveTracks);

  const route = await applyRemoteAudioRoute(audioEl, { speakerOn });
  logCallAudio('attachRemoteCallAudio:complete', {
    routed: route.routed,
    audioEl,
  });
  return true;
}
