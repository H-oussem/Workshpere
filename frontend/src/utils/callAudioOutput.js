/**
 * Control remote call playback volume without muting the <audio> element.
 * On iOS Safari, setting audioEl.muted = true on the remote stream element can
 * break outbound mic audio for the peer (WebKit #202405). Use volume instead.
 */
export function applySpeakerPlayback(audioEl, speakerOn) {
  if (!audioEl) return;
  audioEl.muted = false;
  audioEl.volume = speakerOn ? 1 : 0;
}

/**
 * Route remote audio to loudspeaker vs default output when setSinkId is supported.
 * Falls back silently; applySpeakerPlayback still controls audible level.
 */
export async function routeAudioOutput(audioEl, useSpeaker) {
  if (!audioEl?.setSinkId || !navigator.mediaDevices?.enumerateDevices) return;

  try {
    const outputs = (await navigator.mediaDevices.enumerateDevices()).filter(
      (d) => d.kind === 'audiooutput'
    );
    if (outputs.length === 0) return;

    const speakerDevice =
      outputs.find((d) => /speaker/i.test(d.label)) ?? outputs[outputs.length - 1];
    const defaultDevice = outputs.find((d) => d.deviceId === 'default') ?? outputs[0];
    const sinkId = useSpeaker ? speakerDevice.deviceId : defaultDevice.deviceId;
    if (sinkId) {
      await audioEl.setSinkId(sinkId);
    }
  } catch {
    // Unsupported or blocked — volume-only control is enough.
  }
}
