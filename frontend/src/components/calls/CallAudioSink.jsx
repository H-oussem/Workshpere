import { useEffect, useRef } from 'react';
import useCallsStore from '../../store/callsStore';
import { attachRemoteCallAudio } from '../../utils/callAudioOutput';

function CallAudioSink() {
  const audioRef = useRef(null);
  const setCallAudioElement = useCallsStore((state) => state.setCallAudioElement);
  const remoteStream = useCallsStore((state) => state.remoteStream);
  const speakerOn = useCallsStore((state) => state.speakerOn);
  const callState = useCallsStore((state) => state.callState);

  useEffect(() => {
    setCallAudioElement(audioRef.current);
    return () => setCallAudioElement(null);
  }, [setCallAudioElement]);

  useEffect(() => {
    const audioEl = audioRef.current;
    if (!audioEl || !remoteStream) return undefined;
    if (!['connecting', 'active'].includes(callState)) return undefined;

    let cancelled = false;

    async function bindAudio() {
      const attached = await attachRemoteCallAudio(audioEl, remoteStream, { speakerOn });
      if (!cancelled && attached) {
        useCallsStore.getState().markRemoteAudioAttached();
      }
    }

    bindAudio();

    const tracks = remoteStream.getAudioTracks();
    const onTrackChange = () => {
      if (!cancelled) bindAudio();
    };
    tracks.forEach((track) => {
      track.addEventListener('unmute', onTrackChange);
      track.addEventListener('mute', onTrackChange);
    });

    return () => {
      cancelled = true;
      tracks.forEach((track) => {
        track.removeEventListener('unmute', onTrackChange);
        track.removeEventListener('mute', onTrackChange);
      });
    };
  }, [remoteStream, speakerOn, callState]);

  return (
    <audio ref={audioRef} autoPlay playsInline className="hidden" aria-hidden="true" />
  );
}

export default CallAudioSink;
