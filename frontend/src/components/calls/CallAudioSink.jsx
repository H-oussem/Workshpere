import { useEffect, useRef } from 'react';
import useCallsStore from '../../store/callsStore';
import { logCallAudio } from '../../utils/callAudioDebug';

function CallAudioSink() {
  const audioRef = useRef(null);
  const setCallAudioElement = useCallsStore((state) => state.setCallAudioElement);
  const remoteStream = useCallsStore((state) => state.remoteStream);
  const remoteAudioAttached = useCallsStore((state) => state.remoteAudioAttached);
  const speakerOn = useCallsStore((state) => state.speakerOn);
  const callState = useCallsStore((state) => state.callState);

  useEffect(() => {
    const audioEl = audioRef.current;
    logCallAudio('CallAudioSink:register-element', {
      hasElement: Boolean(audioEl),
      audioEl,
    });
    setCallAudioElement(audioEl);
    return () => {
      logCallAudio('CallAudioSink:unregister-element');
      setCallAudioElement(null);
    };
  }, [setCallAudioElement]);

  useEffect(() => {
    logCallAudio('CallAudioSink:effect', {
      callState,
      hasRemoteStream: Boolean(remoteStream),
      remoteAudioAttached,
      speakerOn,
      remoteStream,
    });
  }, [remoteStream, speakerOn, callState, remoteAudioAttached]);

  useEffect(() => {
    const audioEl = audioRef.current;
    if (!audioEl || !remoteStream) return undefined;
    if (!['connecting', 'active'].includes(callState)) return undefined;
    if (remoteAudioAttached) return undefined;

    let cancelled = false;

    async function bindAudio(reason) {
      if (cancelled || useCallsStore.getState().remoteAudioAttached) return;

      logCallAudio('CallAudioSink:bind-start', {
        reason,
        audioEl,
        remoteStream,
        callState,
      });
      try {
        const attached = await useCallsStore.getState().bindRemoteAudio();
        logCallAudio('CallAudioSink:bind-finished', {
          reason,
          attached,
          audioEl,
          remoteStream,
        });
      } catch (err) {
        logCallAudio('CallAudioSink:bind-error', {
          reason,
          errorName: err?.name,
          errorMessage: err?.message,
        });
      }
    }

    bindAudio('remote-stream-effect');

    const tracks = remoteStream.getAudioTracks();
    const onTrackChange = (event) => {
      if (cancelled || useCallsStore.getState().remoteAudioAttached) return;
      logCallAudio('CallAudioSink:track-event', {
        type: event.type,
        track: event.target,
      });
      bindAudio(`track-${event.type}`);
    };
    tracks.forEach((track) => {
      track.addEventListener('unmute', onTrackChange);
      track.addEventListener('mute', onTrackChange);
      track.addEventListener('ended', onTrackChange);
    });

    return () => {
      cancelled = true;
      tracks.forEach((track) => {
        track.removeEventListener('unmute', onTrackChange);
        track.removeEventListener('mute', onTrackChange);
        track.removeEventListener('ended', onTrackChange);
      });
    };
  }, [remoteStream, speakerOn, callState, remoteAudioAttached]);

  return (
    <audio
      ref={audioRef}
      autoPlay
      playsInline
      className="pointer-events-none fixed -left-[9999px] -top-[9999px] h-4 w-4"
      aria-hidden="true"
    />
  );
}

export default CallAudioSink;
