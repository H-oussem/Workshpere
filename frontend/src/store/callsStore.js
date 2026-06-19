import { create } from 'zustand';
import {
  addIceCandidate,
  closePeerConnection,
  createAnswer,
  createOffer,
  createPeerConnection,
  drainIceCandidateQueue,
  getLocalAudioStream,
  loadIceConfig,
  MediaPermissionError,
  setRemoteDescription,
} from '../services/webrtc.service';
import {
  emitCallAccept,
  emitCallAnswer,
  emitCallCancel,
  emitCallDecline,
  emitCallEnd,
  emitCallIceCandidate,
  emitCallInitiate,
  emitCallOffer,
  emitCallRetryRequest,
} from '../services/socket.service';
import useCallsHistoryStore from './callsHistoryStore';
import {
  applyRemoteAudioRoute,
  attachRemoteCallAudio,
  unlockCallAudio,
} from '../utils/callAudioOutput';

const CONNECTING_TIMEOUT_MS = 10_000;

const useCallsStore = create((set, get) => ({
  callState: 'idle',
  callSessionId: null,
  peer: null,
  isCaller: false,
  localStream: null,
  remoteStream: null,
  peerConnection: null,
  pendingIceCandidates: [],
  remoteDescriptionSet: false,
  connectingTimerId: null,
  isMuted: false,
  isMinimized: false,
  speakerOn: true,
  callAudioElement: null,
  startedAt: null,
  error: null,

  isCallActive: () => {
    const state = get().callState;
    return !['idle', 'PERMISSION_DENIED', 'CONNECTION_FAILED'].includes(state);
  },

  clearConnectingTimer: () => {
    const { connectingTimerId } = get();
    if (connectingTimerId) {
      clearTimeout(connectingTimerId);
      set({ connectingTimerId: null });
    }
  },

  startConnectingTimer: () => {
    get().clearConnectingTimer();
    const timerId = setTimeout(() => {
      const { remoteStream, callState } = get();
      if (callState === 'connecting' && !remoteStream) {
        set({ callState: 'CONNECTION_FAILED', error: 'Connection timed out' });
      }
    }, CONNECTING_TIMEOUT_MS);
    set({ connectingTimerId: timerId });
  },

  teardownCall: () => {
    const { peerConnection, localStream, callSessionId, callAudioElement } = get();
    const hadSession = Boolean(callSessionId);
    get().clearConnectingTimer();
    closePeerConnection(peerConnection, localStream);
    if (callAudioElement) {
      callAudioElement.srcObject = null;
    }
    set({
      callState: 'idle',
      callSessionId: null,
      peer: null,
      isCaller: false,
      localStream: null,
      remoteStream: null,
      peerConnection: null,
      pendingIceCandidates: [],
      remoteDescriptionSet: false,
      isMuted: false,
      isMinimized: false,
      speakerOn: true,
      startedAt: null,
      error: null,
    });
    if (hadSession) {
      useCallsHistoryStore.getState().refreshRecentCalls();
    }
  },

  setMinimized: (value) => set({ isMinimized: value }),

  setCallAudioElement: (element) => set({ callAudioElement: element }),

  toggleSpeaker: async () => {
    const { speakerOn, callAudioElement } = get();
    const nextSpeakerOn = !speakerOn;
    set({ speakerOn: nextSpeakerOn });
    if (callAudioElement) {
      await applyRemoteAudioRoute(callAudioElement, { speakerOn: nextSpeakerOn });
    }
  },

  setupPeerConnection: async () => {
    const { callSessionId, pendingIceCandidates } = get();
    const pc = await createPeerConnection({
      onIceCandidate: (candidate) => {
        if (callSessionId) {
          emitCallIceCandidate(callSessionId, candidate);
        }
      },
      onTrack: (stream) => {
        if (!stream) return;
        get().clearConnectingTimer();
        set({ remoteStream: stream, callState: 'active', startedAt: Date.now() });
        const { callAudioElement, speakerOn } = get();
        attachRemoteCallAudio(callAudioElement, stream, { speakerOn });
      },
      onConnectionStateChange: (state) => {
        if (state === 'failed') {
          get().clearConnectingTimer();
          set({ callState: 'CONNECTION_FAILED', error: 'Peer connection failed' });
        }
      },
    });

    const { localStream } = get();
    if (localStream) {
      localStream.getTracks().forEach((track) => {
        pc.addTrack(track, localStream);
      });
    }

    set({ peerConnection: pc, remoteDescriptionSet: false, pendingIceCandidates: [] });
    return { pc, pendingIceCandidates };
  },

  queueOrAddIceCandidate: async (candidate) => {
    const { peerConnection, remoteDescriptionSet, pendingIceCandidates } = get();
    if (!peerConnection) return;

    if (!remoteDescriptionSet) {
      pendingIceCandidates.push(candidate);
      set({ pendingIceCandidates: [...pendingIceCandidates] });
      return;
    }

    await addIceCandidate(peerConnection, candidate);
  },

  handleRemoteOffer: async (sdp) => {
    let { peerConnection, pendingIceCandidates, localStream } = get();

    if (!peerConnection) {
      await get().setupPeerConnection();
      peerConnection = get().peerConnection;
      pendingIceCandidates = get().pendingIceCandidates;
      localStream = get().localStream;
    }

    if (localStream && peerConnection.getSenders().length === 0) {
      localStream.getTracks().forEach((track) => {
        peerConnection.addTrack(track, localStream);
      });
    }

    const answer = await createAnswer(peerConnection, sdp);
    set({ remoteDescriptionSet: true });
    await drainIceCandidateQueue(peerConnection, pendingIceCandidates);
    set({ pendingIceCandidates: [] });

    const { callSessionId } = get();
    if (callSessionId) {
      emitCallAnswer(callSessionId, answer);
    }
  },

  handleRemoteAnswer: async (sdp) => {
    const { peerConnection, pendingIceCandidates } = get();
    if (!peerConnection) return;

    await setRemoteDescription(peerConnection, sdp);
    set({ remoteDescriptionSet: true });
    await drainIceCandidateQueue(peerConnection, pendingIceCandidates);
    set({ pendingIceCandidates: [] });
  },

  clearCallError: () => set({ error: null }),

  initiateCall: async (receiverId, receiverName) => {
    const state = get();
    if (state.isCallActive()) return;

    set({
      callState: 'outgoing',
      peer: { id: receiverId, name: receiverName },
      isCaller: true,
      error: null,
    });

    try {
      const [, localStream] = await Promise.all([
        loadIceConfig(),
        getLocalAudioStream(),
      ]);
      set({ localStream });

      try {
        await unlockCallAudio(get().callAudioElement);
      } catch {
        // Audio routing is best-effort at call start.
      }

      emitCallInitiate(receiverId);
    } catch (err) {
      if (err instanceof MediaPermissionError && err.code === 'PERMISSION_DENIED') {
        set({
          callState: 'PERMISSION_DENIED',
          error: err.message,
          peer: { id: receiverId, name: receiverName },
          localStream: null,
        });
        return;
      }
      get().teardownCall();
      set({ error: err.message || 'Failed to start call' });
    }
  },

  acceptCall: async () => {
    const { callSessionId, callState } = get();
    if (callState !== 'incoming' || !callSessionId) return;

    try {
      await loadIceConfig();
      const localStream = await getLocalAudioStream();
      await unlockCallAudio(get().callAudioElement);
      set({ localStream, callState: 'connecting', error: null });
      get().startConnectingTimer();
      emitCallAccept(callSessionId);
      await get().setupPeerConnection();
    } catch (err) {
      if (err instanceof MediaPermissionError && err.code === 'PERMISSION_DENIED') {
        set({ callState: 'PERMISSION_DENIED', error: err.message });
        return;
      }
      get().teardownCall();
      set({ error: err.message || 'Failed to accept call' });
    }
  },

  declineCall: () => {
    const { callSessionId } = get();
    if (callSessionId) {
      emitCallDecline(callSessionId);
    }
    get().teardownCall();
  },

  cancelCall: () => {
    const { callSessionId, callState } = get();
    if (callSessionId && callState === 'outgoing') {
      emitCallCancel(callSessionId);
    }
    get().teardownCall();
  },

  endCall: () => {
    const { callSessionId } = get();
    if (callSessionId) {
      emitCallEnd(callSessionId);
    }
    get().teardownCall();
  },

  retryConnection: async () => {
    const { callSessionId, isCaller, localStream, callState } = get();
    if (callState !== 'CONNECTION_FAILED' || !callSessionId) return;

    const { peerConnection } = get();
    closePeerConnection(peerConnection, null);

    set({
      callState: 'connecting',
      remoteStream: null,
      peerConnection: null,
      pendingIceCandidates: [],
      remoteDescriptionSet: false,
      error: null,
    });
    get().startConnectingTimer();

    const { pc } = await get().setupPeerConnection();

    if (isCaller) {
      const offer = await createOffer(pc);
      emitCallOffer(callSessionId, offer);
    } else {
      emitCallRetryRequest(callSessionId);
    }
  },

  cancelPermissionDenied: () => {
    const { callSessionId, isCaller, callState } = get();
    if (callSessionId && callState === 'PERMISSION_DENIED') {
      if (isCaller) {
        emitCallCancel(callSessionId);
      } else {
        emitCallDecline(callSessionId);
      }
    }
    get().teardownCall();
  },

  toggleMute: () => {
    const { localStream } = get();
    if (!localStream) return;

    const track = localStream.getAudioTracks()[0];
    if (!track) return;

    const nextMuted = track.enabled;
    track.enabled = !nextMuted;
    set({ isMuted: !track.enabled });
  },

  retryPermission: async () => {
    const { isCaller, peer, callSessionId, callState } = get();
    if (callState !== 'PERMISSION_DENIED') return;

    try {
      const localStream = await getLocalAudioStream();
      await unlockCallAudio(get().callAudioElement);
      set({ localStream, error: null });

      if (isCaller) {
        set({ callState: 'outgoing' });
        if (peer?.id) emitCallInitiate(peer.id);
        return;
      }

      if (callSessionId) {
        set({ callState: 'connecting' });
        get().startConnectingTimer();
        emitCallAccept(callSessionId);
        await get().setupPeerConnection();
      }
    } catch (err) {
      if (err instanceof MediaPermissionError && err.code === 'PERMISSION_DENIED') {
        set({ callState: 'PERMISSION_DENIED', error: err.message });
      }
    }
  },

  handleCallInitiated: ({ callSessionId, receiver }) => {
    set({
      callSessionId,
      peer: receiver,
      callState: 'outgoing',
      isCaller: true,
    });
  },

  handleCallIncoming: ({ callSessionId, caller }) => {
    const state = get();
    if (state.isCallActive()) return;

    set({
      callSessionId,
      peer: caller,
      callState: 'incoming',
      isCaller: false,
    });
  },

  handleCallAccepted: async () => {
    const { callSessionId, isCaller } = get();
    if (!isCaller || !callSessionId) return;

    set({ callState: 'connecting', error: null });
    get().startConnectingTimer();

    const { pc } = await get().setupPeerConnection();
    const offer = await createOffer(pc);
    emitCallOffer(callSessionId, offer);
  },

  handleRemoteEnd: () => {
    get().teardownCall();
  },

  handleCallBusy: () => {
    get().teardownCall();
    set({ error: 'User is busy on another call' });
  },

  handleCallError: ({ error }) => {
    get().teardownCall();
    set({ error: error || 'Call error' });
  },

  initCallSocket: (bindCallHandlers) => {
    bindCallHandlers({
      onCallInitiated: (payload) => get().handleCallInitiated(payload),
      onCallIncoming: (payload) => get().handleCallIncoming(payload),
      onCallAccepted: () => get().handleCallAccepted(),
      onCallOffer: async ({ sdp }) => {
        await get().handleRemoteOffer(sdp);
      },
      onCallAnswer: async ({ sdp }) => {
        await get().handleRemoteAnswer(sdp);
      },
      onCallIceCandidate: async ({ candidate }) => {
        await get().queueOrAddIceCandidate(candidate);
      },
      onCallEnd: () => get().handleRemoteEnd(),
      onCallBusy: () => get().handleCallBusy(),
      onCallError: (payload) => get().handleCallError(payload),
      onCallRetryRequest: () => get().handleCallRetryRequest(),
    });
  },

  handleCallRetryRequest: async () => {
    const { callSessionId, isCaller, peerConnection } = get();
    if (!isCaller || !callSessionId || peerConnection) return;

    set({ callState: 'connecting', error: null });
    get().startConnectingTimer();
    const { pc } = await get().setupPeerConnection();
    const offer = await createOffer(pc);
    emitCallOffer(callSessionId, offer);
  },
}));

export default useCallsStore;
