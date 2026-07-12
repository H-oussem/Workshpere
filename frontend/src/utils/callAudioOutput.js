/**
 * Remote call audio routing. Never set audioEl.muted = true on the remote stream
 * element — on iOS Safari that can break outbound mic audio (WebKit #202405).
 */

import { logCallAudio, logPlayAttempt } from './callAudioDebug';

export const EMPTY_CALL_AUDIO_SINK = { audioEl: null, videoEl: null };

export function isIOSDevice() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const platform = navigator.platform || '';
  const maxTouchPoints = navigator.maxTouchPoints || 0;

  if (/iPhone|iPad|iPod/i.test(ua)) return true;
  // iPadOS 13+ may report MacIntel with touch
  if (platform === 'MacIntel' && maxTouchPoints > 1) return true;
  return false;
}

export function isAndroidDevice() {
  if (typeof navigator === 'undefined') return false;
  return /Android/i.test(navigator.userAgent || '');
}

export function isMobileCallUi() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(pointer: coarse)').matches
    || window.matchMedia('(max-width: 768px)').matches
    || window.matchMedia('(hover: none)').matches
  );
}

/** Reliable iOS/Android detection — not viewport or pointer alone. */
export function isMobileDevice() {
  if (typeof navigator === 'undefined') return false;
  if (isIOSDevice() || isAndroidDevice()) return true;

  const ua = navigator.userAgent || '';
  if (/Mobile|webOS|BlackBerry|IEMobile|Opera Mini/i.test(ua)) return true;

  const maxTouchPoints = navigator.maxTouchPoints || 0;
  if (maxTouchPoints > 0 && isMobileCallUi() && !isDesktopFinePointer()) {
    return true;
  }

  return false;
}

/**
 * Android has no equivalent of the iOS/WebKit video-tag routing quirk above — its OS routes
 * call audio via AudioManager mode, not by which HTML element is playing — so it needs its
 * own setSinkId()-based strategy instead of the element-swap trick `usesMobileElementRouting`
 * implements for iOS.
 */
export function usesAndroidSinkRouting() {
  return isAndroidDevice();
}

export function usesMobileElementRouting() {
  return isMobileDevice() && !isAndroidDevice();
}

export function normalizeCallAudioSink(sink) {
  if (!sink) return { ...EMPTY_CALL_AUDIO_SINK };
  if (sink instanceof HTMLMediaElement) {
    return { audioEl: sink, videoEl: null };
  }
  return {
    audioEl: sink.audioEl ?? null,
    videoEl: sink.videoEl ?? null,
  };
}

export function getActivePlaybackElement(sink, speakerOn = true) {
  const { audioEl, videoEl } = normalizeCallAudioSink(sink);
  if (usesMobileElementRouting() && videoEl) {
    return speakerOn ? videoEl : audioEl;
  }
  return audioEl;
}

export function hasCallAudioSink(sink) {
  const { audioEl, videoEl } = normalizeCallAudioSink(sink);
  return Boolean(audioEl || videoEl);
}

export function clearInactivePlaybackElement(sink, speakerOn) {
  if (!usesMobileElementRouting()) return;
  const { audioEl, videoEl } = normalizeCallAudioSink(sink);
  const inactive = speakerOn ? audioEl : videoEl;
  if (inactive?.srcObject) {
    inactive.srcObject = null;
    logCallAudio('clearInactivePlaybackElement', { speakerOn, tag: inactive.tagName });
  }
}

export function clearPlaybackSink(sink) {
  const { audioEl, videoEl } = normalizeCallAudioSink(sink);
  if (audioEl) audioEl.srcObject = null;
  if (videoEl) videoEl.srcObject = null;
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

function isEarpieceLabel(label) {
  return /earpiece|receiver|handset/i.test(label || '');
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

/**
 * Android-specific picker: only returns a device when confident, never guesses. A wrong
 * guess would invert the toggle (worse than a no-op), unlike desktop's `pickAudioSinkId`
 * which can safely fall back to "some" output device.
 */
export function pickAndroidSinkId(outputs, mode) {
  if (!outputs.length) return null;

  if (mode === 'speaker') {
    const speaker = outputs.find((device) => isSpeakerLabel(device.label));
    return speaker ? speaker.deviceId : null;
  }

  const earpiece = outputs.find((device) => isEarpieceLabel(device.label));
  if (earpiece) return earpiece.deviceId;

  const dflt = outputs.find((device) => device.deviceId === 'default');
  return dflt && !isSpeakerLabel(dflt.label) ? dflt.deviceId : null;
}

export async function applyRemoteAudioRoute(audioEl, { speakerOn }) {
  if (!audioEl) return { routed: false };

  audioEl.muted = false;
  audioEl.volume = 1;

  if (usesMobileElementRouting()) {
    return { routed: true, mode: speakerOn ? 'video-speaker' : 'audio-earpiece' };
  }

  if (usesAndroidSinkRouting()) {
    if (!supportsAudioSinkSelection()) {
      logCallAudio('applyRemoteAudioRoute:android-sink-unsupported');
      return { routed: false, mode: 'android-sink-unsupported' };
    }

    try {
      const outputs = await getAudioOutputDevices();
      const sinkId = pickAndroidSinkId(outputs, speakerOn ? 'speaker' : 'earpiece');
      logCallAudio('applyRemoteAudioRoute:android-sink-candidate', {
        speakerOn,
        outputCount: outputs.length,
        outputLabels: outputs.map((device) => device.label || '(no label)'),
        sinkId,
      });

      if (!sinkId) {
        return { routed: false, mode: 'android-sink-no-match' };
      }

      await audioEl.setSinkId(sinkId);
      logCallAudio('applyRemoteAudioRoute:android-sink-applied', { sinkId, speakerOn });
      return { routed: true, mode: 'android-setSinkId' };
    } catch (err) {
      logCallAudio('applyRemoteAudioRoute:android-sink-error', {
        errorName: err?.name,
        errorMessage: err?.message,
      });
      return { routed: false, mode: 'android-sink-error' };
    }
  }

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
      return { routed: true, mode: 'setSinkId' };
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

export function shouldShowSpeakerToggle() {
  return isMobileDevice();
}

export async function canRouteAudio() {
  if (!isMobileDevice()) return false;
  if (usesMobileElementRouting()) return true;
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

export async function unlockCallAudio(sink, speakerOn = true) {
  const audioEl = getActivePlaybackElement(sink, speakerOn);
  if (!audioEl) {
    logCallAudio('unlockCallAudio:no-element');
    return;
  }

  try {
    audioEl.muted = false;
    audioEl.volume = 1;
    await logPlayAttempt(audioEl, 'unlockCallAudio');

    if (!usesMobileElementRouting() && !isDesktopFinePointer() && supportsAudioSinkSelection()) {
      await getAudioOutputDevices();
      await applyRemoteAudioRoute(audioEl, { speakerOn });
    }
  } catch (err) {
    logCallAudio('unlockCallAudio:error', {
      errorName: err?.name,
      errorMessage: err?.message,
    });
  }
}

export function isRemoteAudioBound(sink, remoteStream, speakerOn = true) {
  const audioEl = getActivePlaybackElement(sink, speakerOn);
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
  sink,
  remoteStream,
  { speakerOn = true, forceReattach = false } = {},
) {
  const audioEl = getActivePlaybackElement(sink, speakerOn);
  logCallAudio('attachRemoteCallAudio:enter', {
    audioEl,
    remoteStream,
    speakerOn,
    forceReattach,
    mobileElementRouting: usesMobileElementRouting(),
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

  if (forceReattach || usesMobileElementRouting()) {
    clearInactivePlaybackElement(sink, speakerOn);
  }

  if (!forceReattach && isRemoteAudioBound(sink, remoteStream, speakerOn)) {
    logCallAudio('attachRemoteCallAudio:already-bound-skip-reassign');
    const playResult = await logPlayAttempt(audioEl, 'attachRemoteCallAudio-replay');
    if (playResult.ok) {
      const route = await applyRemoteAudioRoute(audioEl, { speakerOn });
      logCallAudio('attachRemoteCallAudio:already-bound-route-applied', {
        routed: route.routed,
        mode: route.mode,
      });
    }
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
    mode: route.mode,
    audioEl,
  });
  return true;
}
