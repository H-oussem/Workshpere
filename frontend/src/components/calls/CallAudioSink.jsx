import { useEffect, useRef } from 'react';
import useCallsStore from '../../store/callsStore';
import { logCallAudio } from '../../utils/callAudioDebug';
import { usesMobileElementRouting } from '../../utils/callAudioOutput';

const SINK_CLASS = 'pointer-events-none fixed -left-[9999px] -top-[9999px] h-4 w-4';

function CallAudioSink() {
  const audioRef = useRef(null);
  const videoRef = useRef(null);
  const setCallAudioSink = useCallsStore((state) => state.setCallAudioSink);
  const remoteStream = useCallsStore((state) => state.remoteStream);
  const remoteAudioAttached = useCallsStore((state) => state.remoteAudioAttached);
  const speakerOn = useCallsStore((state) => state.speakerOn);
  const callState = useCallsStore((state) => state.callState);

  useEffect(() => {
    const sink = { audioEl: audioRef.current, videoEl: videoRef.current };
    logCallAudio('CallAudioSink:register-sink', {
      hasAudio: Boolean(sink.audioEl),
      hasVideo: Boolean(sink.videoEl),
    });
    setCallAudioSink(sink);
    return () => {
      logCallAudio('CallAudioSink:unregister-sink');
      setCallAudioSink({ audioEl: null, videoEl: null });
    };
  }, [setCallAudioSink]);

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

      logCallAudio('CallAudioSink:bind-start', { reason, callState });
      try {
        const attached = await useCallsStore.getState().bindRemoteAudio();
        logCallAudio('CallAudioSink:bind-finished', { reason, attached });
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
  }, [remoteStream, callState, remoteAudioAttached]);

  useEffect(() => {
    if (!usesMobileElementRouting()) return undefined;
    if (!remoteStream || !['connecting', 'active'].includes(callState)) return undefined;

    let cancelled = false;
    (async () => {
      logCallAudio('CallAudioSink:mobile-route', { speakerOn });
      await useCallsStore.getState().bindRemoteAudio({ force: true });
      if (!cancelled) {
        logCallAudio('CallAudioSink:mobile-route-done', { speakerOn });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [speakerOn, remoteStream, callState]);

  return (
    <>
      <audio
        ref={audioRef}
        autoPlay
        playsInline
        className={SINK_CLASS}
        aria-hidden="true"
      />
      <video
        ref={videoRef}
        autoPlay
        playsInline
        className={SINK_CLASS}
        aria-hidden="true"
      />
    </>
  );
}

export default CallAudioSink;
