const PREFERRED_AUDIO_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
  'audio/ogg',
];

function pickSupportedAudioMimeType() {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return null;
  return PREFERRED_AUDIO_MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type)) ?? null;
}

export const SUPPORTED_AUDIO_MIME_TYPE = pickSupportedAudioMimeType();

export const canRecordAudio = Boolean(
  typeof navigator !== 'undefined' &&
    navigator.mediaDevices?.getUserMedia &&
    SUPPORTED_AUDIO_MIME_TYPE
);

export const MAX_RECORDING_SECONDS = 300;
export const RECORDING_WARNING_THRESHOLD_SECONDS = MAX_RECORDING_SECONDS - 30;

export function blobToVoiceFile(blob) {
  const ext = /mp4|m4a/.test(blob.type) ? 'm4a' : blob.type.includes('ogg') ? 'ogg' : 'webm';
  return new File([blob], `voice-note-${Date.now()}.${ext}`, { type: blob.type });
}
