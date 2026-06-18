import { useEffect, useRef } from 'react';
import useCallsStore from '../../store/callsStore';

function CallAudioSink() {
  const audioRef = useRef(null);
  const setCallAudioElement = useCallsStore((state) => state.setCallAudioElement);

  useEffect(() => {
    setCallAudioElement(audioRef.current);
    return () => setCallAudioElement(null);
  }, [setCallAudioElement]);

  return (
    <audio ref={audioRef} autoPlay playsInline className="hidden" aria-hidden="true" />
  );
}

export default CallAudioSink;
