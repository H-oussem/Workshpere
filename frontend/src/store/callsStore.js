import { create } from 'zustand';
import {
  addIceCandidate,
  closePeerConnection,
  createAnswer,
  createOffer,
  createPeerConnection,
  getLocalAudioStream,
  loadIceConfig,
  MediaPermissionError,
  serializeIceCandidate,
  serializeSessionDescription,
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
  clearPlaybackSink,
  EMPTY_CALL_AUDIO_SINK,
  getActivePlaybackElement,
  hasCallAudioSink,
  isRemoteAudioBound,
  unlockCallAudio,
} from '../utils/callAudioOutput';
import { logCallAudio } from '../utils/callAudioDebug';

const CONNECTING_TIMEOUT_MS = 10_000;
const OUTBOUND_WATCHDOG_MS = 15_000;
const STALE_CALL_STATE_MS = 60_000;
const ICE_DISCONNECTED_RESTART_MS = 5_000;
const REMOTE_AUDIO_PROBE_INTERVAL_MS = 1_500;
const REMOTE_AUDIO_PROBE_MAX_BIND_RETRIES = 3;
const REMOTE_AUDIO_PROBE_MAX_MS = 12_000;

/** Shared promise so handleCallAccepted reuses initiateCall mic capture (same user gesture). */
let callerMediaReadyPromise = null;
/** Prevents overlapping bindRemoteAudio calls from thrashing srcObject. */
let remoteAudioBindPromise = null;
let remoteAudioBindGeneration = 0;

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
  outboundWatchdogId: null,
  acceptingCall: false,
  acceptEmitted: false,
  negotiatingCall: false,
  localOfferSent: false,
  iceRestartAttempted: false,
  iceDisconnectedTimerId: null,
  endingCall: false,
  remoteAudioAttached: false,
  remoteAudioProbeId: null,
  isMuted: false,
  isMinimized: false,
  speakerOn: true,
  callAudioSink: { ...EMPTY_CALL_AUDIO_SINK },
  startedAt: null,
  error: null,
  callStateSince: null,

  touchCallState: (patch) => {
    const nextState = patch.callState ?? get().callState;
    const isActive = !['idle', 'PERMISSION_DENIED', 'CONNECTION_FAILED'].includes(nextState);
    set({
      ...patch,
      callStateSince: isActive ? Date.now() : null,
    });
  },

  reconcileStaleCallState: () => {
    const { callState, callStateSince } = get();
    if (['idle', 'PERMISSION_DENIED', 'CONNECTION_FAILED'].includes(callState)) return;
    if (!callStateSince || Date.now() - callStateSince < STALE_CALL_STATE_MS) return;
    get().teardownCall();
  },

  isCallActive: () => {
    const state = get().callState;
    return !['idle', 'PERMISSION_DENIED', 'CONNECTION_FAILED'].includes(state);
  },

  blocksIncomingRings: () => {
    const { callState, callSessionId } = get();
    if (callState === 'dialing') return false;
    if (callState === 'outgoing' && callSessionId) return true;
    return ['incoming', 'connecting', 'active'].includes(callState);
  },

  clearOutboundWatchdog: () => {
    const { outboundWatchdogId } = get();
    if (outboundWatchdogId) {
      clearTimeout(outboundWatchdogId);
      set({ outboundWatchdogId: null });
    }
  },

  startOutboundWatchdog: () => {
    get().clearOutboundWatchdog();
    const timerId = setTimeout(async () => {
      const { callSessionId, callState } = get();
      if (callState !== 'dialing' && callState !== 'outgoing') return;
      if (callSessionId) {
        try {
          await emitCallCancel(callSessionId);
        } catch {
          // Best-effort cancel for ghost server session.
        }
      }
      get().teardownCall();
      set({ error: 'Call could not connect. Check your network.' });
    }, OUTBOUND_WATCHDOG_MS);
    set({ outboundWatchdogId: timerId });
  },

  addLocalTracksToPeer: () => {
    const { peerConnection, localStream, isMuted } = get();
    if (!peerConnection || !localStream) return;
    if (peerConnection.getSenders().length > 0) return;
    localStream.getTracks().forEach((track) => {
      if (track.kind === 'audio') {
        track.enabled = !isMuted;
      }
      peerConnection.addTrack(track, localStream);
    });
    logCallAudio('addLocalTracksToPeer', {
      peerConnection,
      localStream,
      isMuted,
    });
  },

  activateRemoteStream: (stream, peerConnection) => {
    let remoteStream = stream;
    const receiverTracks = peerConnection
      ?.getReceivers()
      .filter((r) => r.track?.kind === 'audio') ?? [];

    logCallAudio('activateRemoteStream:enter', {
      source: stream ? 'ontrack-stream' : 'receiver-fallback',
      stream,
      peerConnection,
      receiverTracks: receiverTracks.map((r) => ({
        id: r.track.id,
        readyState: r.track.readyState,
        muted: r.track.muted,
        enabled: r.track.enabled,
      })),
    });

    if (!remoteStream && peerConnection) {
      const receivers = receiverTracks.filter((r) => r.track.readyState === 'live');
      if (receivers.length > 0) {
        remoteStream = new MediaStream(receivers.map((r) => r.track));
      }
    }

    const liveAudio = remoteStream?.getAudioTracks().some((track) => track.readyState === 'live');
    if (!liveAudio) {
      logCallAudio('activateRemoteStream:abort-no-live-audio', {
        remoteStream,
        peerConnection,
      });
      return false;
    }

    const { callState } = get();
    const becomingActive = callState !== 'active';

    logCallAudio('activateRemoteStream:commit', {
      remoteStream,
      becomingActive,
      callState,
    });

    if (becomingActive) {
      get().clearConnectingTimer();
      set({
        remoteStream,
        callState: 'active',
        startedAt: Date.now(),
      });
    } else {
      set({ remoteStream });
    }

    get().bindRemoteAudio();
    return true;
  },

  bindRemoteAudio: async (options = {}) => {
    const { force = false } = options;

    if (remoteAudioBindPromise && !force) {
      logCallAudio('bindRemoteAudio:await-in-flight');
      return remoteAudioBindPromise;
    }

    const generation = ++remoteAudioBindGeneration;

    remoteAudioBindPromise = (async () => {
      try {
        const { callAudioSink, remoteStream, speakerOn, callState, remoteAudioAttached } = get();
        logCallAudio('bindRemoteAudio:enter', {
          hasAudioSink: hasCallAudioSink(callAudioSink),
          remoteStream,
          callState,
          speakerOn,
          remoteAudioAttached,
          force,
          generation,
        });

        if (!hasCallAudioSink(callAudioSink) || !remoteStream) {
          logCallAudio('bindRemoteAudio:abort-missing-element-or-stream');
          return false;
        }
        if (!['connecting', 'active'].includes(callState)) {
          logCallAudio('bindRemoteAudio:abort-call-state', { callState });
          return false;
        }

        if (
          !force
          && remoteAudioAttached
          && isRemoteAudioBound(callAudioSink, remoteStream, speakerOn)
        ) {
          logCallAudio('bindRemoteAudio:already-attached');
          return true;
        }

        if (!isRemoteAudioBound(callAudioSink, remoteStream, speakerOn)) {
          try {
            await unlockCallAudio(callAudioSink, speakerOn);
          } catch (err) {
            logCallAudio('bindRemoteAudio:unlock-failed', {
              errorMessage: err?.message,
            });
          }
        }

        const attached = await attachRemoteCallAudio(callAudioSink, remoteStream, { speakerOn });
        logCallAudio('bindRemoteAudio:attach-result', {
          attached,
          audioEl: getActivePlaybackElement(callAudioSink, speakerOn),
          remoteStream,
          generation,
        });

        if (attached) {
          get().markRemoteAudioAttached();
        }
        return attached;
      } catch (err) {
        logCallAudio('bindRemoteAudio:unhandled-error', {
          errorName: err?.name,
          errorMessage: err?.message,
          generation,
        });
        return false;
      }
    })();

    try {
      return await remoteAudioBindPromise;
    } finally {
      if (remoteAudioBindGeneration === generation) {
        remoteAudioBindPromise = null;
      }
    }
  },

  markRemoteAudioAttached: () => {
    const { callState, startedAt } = get();
    logCallAudio('markRemoteAudioAttached', { callState, startedAt });
    set({ remoteAudioAttached: true });
    if (callState === 'connecting') {
      get().clearConnectingTimer();
      set({
        callState: 'active',
        startedAt: startedAt || Date.now(),
      });
    }
  },

  clearRemoteAudioProbe: () => {
    const { remoteAudioProbeId } = get();
    if (remoteAudioProbeId) {
      clearInterval(remoteAudioProbeId);
      set({ remoteAudioProbeId: null });
    }
  },

  scheduleRemoteAudioProbe: (peerConnection) => {
    get().clearRemoteAudioProbe();
    if (!peerConnection) return;

    const startedAt = Date.now();
    let bindRetryCount = 0;

    const probeId = setInterval(() => {
      const { callState, remoteStream, remoteAudioAttached, callAudioSink, speakerOn } = get();
      if (!['connecting', 'active'].includes(callState)) {
        get().clearRemoteAudioProbe();
        return;
      }
      if (Date.now() - startedAt >= REMOTE_AUDIO_PROBE_MAX_MS) {
        logCallAudio('remoteAudioProbe:timeout');
        get().clearRemoteAudioProbe();
        return;
      }

      if (remoteAudioAttached) {
        get().clearRemoteAudioProbe();
        return;
      }

      if (remoteAudioBindPromise) {
        logCallAudio('remoteAudioProbe:bind-in-flight');
        return;
      }

      if (
        remoteStream
        && hasCallAudioSink(callAudioSink)
        && isRemoteAudioBound(callAudioSink, remoteStream, speakerOn)
      ) {
        logCallAudio('remoteAudioProbe:detect-bound-mark-attached');
        get().markRemoteAudioAttached();
        get().clearRemoteAudioProbe();
        return;
      }

      if (remoteStream) {
        if (bindRetryCount >= REMOTE_AUDIO_PROBE_MAX_BIND_RETRIES) {
          logCallAudio('remoteAudioProbe:max-retries', { bindRetryCount });
          get().clearRemoteAudioProbe();
          return;
        }
        bindRetryCount += 1;
        logCallAudio('remoteAudioProbe:retry-bind', { bindRetryCount, remoteStream });
        void get().bindRemoteAudio();
        return;
      }

      logCallAudio('remoteAudioProbe:try-activate', { peerConnection });
      const activated = get().activateRemoteStream(null, peerConnection);
      if (activated && get().remoteAudioAttached) {
        get().clearRemoteAudioProbe();
      }
    }, REMOTE_AUDIO_PROBE_INTERVAL_MS);

    set({ remoteAudioProbeId: probeId });
  },

  ensureCallerMediaReady: async () => {
    let { localStream } = get();
    if (localStream) return localStream;

    if (callerMediaReadyPromise) {
      return callerMediaReadyPromise;
    }

    await loadIceConfig();
    localStream = await getLocalAudioStream();
    set({ localStream });

    try {
      await unlockCallAudio(get().callAudioSink, get().speakerOn);
    } catch {
      // Audio routing is best-effort at call start.
    }

    return localStream;
  },

  flushPendingIceCandidates: async () => {
    const { peerConnection, remoteDescriptionSet } = get();
    if (!peerConnection || !remoteDescriptionSet) return;

    let { pendingIceCandidates } = get();
    while (pendingIceCandidates.length > 0) {
      const batch = [...pendingIceCandidates];
      set({ pendingIceCandidates: [] });
      for (const candidate of batch) {
        try {
          await addIceCandidate(peerConnection, candidate);
        } catch (err) {
          console.warn('[WebRTC] Failed to add ICE candidate:', err.message);
        }
      }
      pendingIceCandidates = get().pendingIceCandidates;
    }
  },

  emitLocalOffer: async (pc, callSessionId) => {
    if (get().localOfferSent) return;

    const sdp = serializeSessionDescription(pc.localDescription);
    if (!sdp) throw new Error('Failed to create call offer');
    await emitCallOffer(callSessionId, sdp);
    set({ localOfferSent: true });
  },

  emitLocalAnswer: async (pc, callSessionId) => {
    const sdp = serializeSessionDescription(pc.localDescription);
    if (!sdp) throw new Error('Failed to create call answer');
    await emitCallAnswer(callSessionId, sdp);
  },

  clearIceDisconnectedTimer: () => {
    const { iceDisconnectedTimerId } = get();
    if (iceDisconnectedTimerId) {
      clearTimeout(iceDisconnectedTimerId);
      set({ iceDisconnectedTimerId: null });
    }
  },

  failConnection: async (error) => {
    get().clearConnectingTimer();
    get().clearIceDisconnectedTimer();
    await get().emitHangupForCurrentSession();
    get().teardownCall();
    set({ callState: 'CONNECTION_FAILED', error });
  },

  attemptIceRestart: async (pc) => {
    const { callSessionId, isCaller, iceRestartAttempted, callState } = get();
    if (!pc || !callSessionId || iceRestartAttempted) return false;
    if (!['connecting', 'active'].includes(callState)) return false;

    set({ iceRestartAttempted: true });

    try {
      if (isCaller) {
        get().addLocalTracksToPeer();
        pc.restartIce();
        set({ localOfferSent: false });
        await createOffer(pc);
        await get().emitLocalOffer(pc, callSessionId);
      } else {
        await emitCallRetryRequest(callSessionId);
      }
      return true;
    } catch {
      return false;
    }
  },

  promoteCallIfConnected: (pc) => {
    if (!pc) return;
    const { callState, remoteStream } = get();
    logCallAudio('promoteCallIfConnected', {
      callState,
      hasRemoteStream: Boolean(remoteStream),
      peerConnection: pc,
    });

    if (!['connecting', 'active'].includes(callState) || remoteStream) return;

    const iceUp = pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed';
    const connUp = pc.connectionState === 'connected';
    if (!iceUp && !connUp) return;

    const attached = get().activateRemoteStream(null, pc);
    if (!attached) {
      logCallAudio('promoteCallIfConnected:probe-scheduled', { peerConnection: pc });
      get().scheduleRemoteAudioProbe(pc);
    }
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
      const { remoteStream, callState, peerConnection, remoteAudioProbeId } = get();
      if (callState !== 'connecting' || remoteStream) return;

      const iceUp = peerConnection && (
        peerConnection.iceConnectionState === 'connected'
        || peerConnection.iceConnectionState === 'completed'
        || peerConnection.connectionState === 'connected'
      );
      if (iceUp || remoteAudioProbeId) return;

      void get().failConnection('Connection timed out');
    }, CONNECTING_TIMEOUT_MS);
    set({ connectingTimerId: timerId });
  },

  teardownCall: () => {
    const { peerConnection, localStream, callSessionId, callAudioSink } = get();
    const hadSession = Boolean(callSessionId);
    get().clearConnectingTimer();
    get().clearOutboundWatchdog();
    get().clearRemoteAudioProbe();
    get().clearIceDisconnectedTimer();
    closePeerConnection(peerConnection, localStream);
    clearPlaybackSink(callAudioSink);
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
      acceptingCall: false,
      acceptEmitted: false,
      negotiatingCall: false,
      localOfferSent: false,
      iceRestartAttempted: false,
      endingCall: false,
      remoteAudioAttached: false,
      callStateSince: null,
    });
    callerMediaReadyPromise = null;
    remoteAudioBindPromise = null;
    remoteAudioBindGeneration += 1;
    if (hadSession) {
      useCallsHistoryStore.getState().refreshRecentCalls();
    }
  },

  setMinimized: (value) => set({ isMinimized: value }),

  setCallAudioSink: (sink) => {
    const nextSink = {
      audioEl: sink?.audioEl ?? null,
      videoEl: sink?.videoEl ?? null,
    };
    logCallAudio('setCallAudioSink', {
      hasAudio: Boolean(nextSink.audioEl),
      hasVideo: Boolean(nextSink.videoEl),
    });
    set({ callAudioSink: nextSink });
    if (hasCallAudioSink(nextSink)) {
      get().bindRemoteAudio();
    }
  },

  toggleSpeaker: async () => {
    const { speakerOn, callAudioSink, remoteStream } = get();
    const nextSpeakerOn = !speakerOn;
    set({ speakerOn: nextSpeakerOn, remoteAudioAttached: false });
    if (hasCallAudioSink(callAudioSink) && remoteStream) {
      await get().bindRemoteAudio({ force: true });
    } else if (hasCallAudioSink(callAudioSink)) {
      const audioEl = getActivePlaybackElement(callAudioSink, nextSpeakerOn);
      if (audioEl) {
        await applyRemoteAudioRoute(audioEl, { speakerOn: nextSpeakerOn });
      }
    }
  },

  setupPeerConnection: async () => {
    const { peerConnection: existingPc } = get();
    if (existingPc) {
      closePeerConnection(existingPc, null);
    }

    const pc = await createPeerConnection({
      onIceCandidate: (candidate) => {
        const sessionId = get().callSessionId;
        const payload = serializeIceCandidate(candidate);
        if (sessionId && payload) {
          void emitCallIceCandidate(sessionId, payload);
        }
      },
      onTrack: (stream) => {
        logCallAudio('setupPeerConnection:onTrack-callback', {
          stream,
          peerConnection: pc,
        });
        if (!stream) return;
        get().activateRemoteStream(stream, pc);
      },
      onConnectionStateChange: (state) => {
        if (state === 'connected') {
          get().promoteCallIfConnected(pc);
        }
        if (state === 'failed') {
          void get().attemptIceRestart(pc).then((restarted) => {
            if (!restarted) {
              void get().failConnection('Peer connection failed');
            }
          });
        }
      },
      onIceConnectionStateChange: (state) => {
        if (state === 'connected' || state === 'completed') {
          get().clearIceDisconnectedTimer();
          get().promoteCallIfConnected(pc);
        }
        if (state === 'disconnected') {
          get().clearIceDisconnectedTimer();
          const timerId = setTimeout(() => {
            if (pc.iceConnectionState === 'disconnected') {
              void get().attemptIceRestart(pc).then((restarted) => {
                if (!restarted) {
                  void get().failConnection('Peer connection failed');
                }
              });
            }
          }, ICE_DISCONNECTED_RESTART_MS);
          set({ iceDisconnectedTimerId: timerId });
        }
        if (state === 'failed') {
          get().clearIceDisconnectedTimer();
          void get().attemptIceRestart(pc).then((restarted) => {
            if (!restarted) {
              void get().failConnection('Peer connection failed');
            }
          });
        }
      },
    });

    const { localStream, isMuted } = get();
    if (localStream) {
      localStream.getTracks().forEach((track) => {
        if (track.kind === 'audio') {
          track.enabled = !isMuted;
        }
        pc.addTrack(track, localStream);
      });
    }

    set({ peerConnection: pc, remoteDescriptionSet: false, pendingIceCandidates: [] });
    return { pc };
  },

  queueOrAddIceCandidate: async (candidate) => {
    const { peerConnection, remoteDescriptionSet, pendingIceCandidates } = get();
    if (!peerConnection) return;

    if (!remoteDescriptionSet) {
      pendingIceCandidates.push(candidate);
      set({ pendingIceCandidates: [...pendingIceCandidates] });
      return;
    }

    try {
      await addIceCandidate(peerConnection, candidate);
    } catch (err) {
      console.warn('[WebRTC] Failed to add ICE candidate:', err.message);
    }
  },

  handleRemoteOffer: async (sdp) => {
    try {
      if (!sdp?.type || !sdp?.sdp) {
        throw new Error('Invalid call offer');
      }

      let { peerConnection, pendingIceCandidates, localStream, callState } = get();

      if (callState === 'incoming') {
        get().touchCallState({ callState: 'connecting' });
        get().startConnectingTimer();
      }

      if (!peerConnection) {
        await get().setupPeerConnection();
        peerConnection = get().peerConnection;
        pendingIceCandidates = get().pendingIceCandidates;
        localStream = get().localStream;
      }

      if (localStream && peerConnection.getSenders().length === 0) {
        const { isMuted } = get();
        localStream.getTracks().forEach((track) => {
          if (track.kind === 'audio') {
            track.enabled = !isMuted;
          }
          peerConnection.addTrack(track, localStream);
        });
      }

      const answer = await createAnswer(peerConnection, sdp);
      set({ remoteDescriptionSet: true });
      await get().flushPendingIceCandidates();

      const { callSessionId } = get();
      if (callSessionId) {
        await get().emitLocalAnswer(peerConnection, callSessionId);
      }
      get().scheduleRemoteAudioProbe(peerConnection);
    } catch (err) {
      const { callSessionId } = get();
      if (callSessionId) {
        try {
          await emitCallEnd(callSessionId);
        } catch {
          // Best-effort end when offer handling fails.
        }
      }
      get().teardownCall();
      set({ error: err.message || 'Call connection failed' });
    }
  },

  handleRemoteAnswer: async (sdp) => {
    try {
      if (!sdp?.type || !sdp?.sdp) {
        throw new Error('Invalid call answer');
      }

      let { peerConnection } = get();
      if (!peerConnection) {
        for (let attempt = 0; attempt < 40 && !peerConnection; attempt += 1) {
          await new Promise((resolve) => setTimeout(resolve, 50));
          peerConnection = get().peerConnection;
        }
      }
      if (!peerConnection) {
        throw new Error('Peer connection not ready for answer');
      }

      await setRemoteDescription(peerConnection, sdp);
      set({ remoteDescriptionSet: true });
      await get().flushPendingIceCandidates();
      get().scheduleRemoteAudioProbe(peerConnection);
    } catch (err) {
      const { callSessionId } = get();
      if (callSessionId) {
        try {
          await emitCallEnd(callSessionId);
        } catch {
          // Best-effort end when answer handling fails.
        }
      }
      get().teardownCall();
      set({ error: err.message || 'Call connection failed' });
    }
  },

  clearCallError: () => set({ error: null }),

  emitHangupForCurrentSession: async () => {
    const { callSessionId, callState, isCaller, acceptEmitted } = get();
    if (!callSessionId) return;

    const maxAttempts = 3;
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      try {
        if (isCaller) {
          if (callState === 'outgoing' || callState === 'dialing') {
            await emitCallCancel(callSessionId);
          } else {
            await emitCallEnd(callSessionId);
          }
        } else if (callState === 'incoming' && !acceptEmitted) {
          await emitCallDecline(callSessionId);
        } else {
          await emitCallEnd(callSessionId);
        }
        return;
      } catch (err) {
        if (attempt === maxAttempts - 1) {
          console.warn('[calls] Hangup signal failed after retries:', err.message);
        } else {
          await new Promise((resolve) => setTimeout(resolve, 200));
        }
      }
    }
  },

  prepareForNewCall: async () => {
    const { callState, callSessionId } = get();
    if (!callSessionId) {
      if (callState !== 'idle') {
        get().teardownCall();
      }
      return;
    }

    await get().emitHangupForCurrentSession();
    get().teardownCall();
  },

  initiateCall: async (receiverId, receiverName) => {
    const preState = get();
    if (preState.callState === 'CONNECTION_FAILED') {
      await get().prepareForNewCall();
    } else if (preState.callState === 'idle' && preState.callSessionId) {
      await get().prepareForNewCall();
    }

    const state = get();
    if (state.isCallActive()) return;

    get().touchCallState({
      callState: 'dialing',
      peer: { id: receiverId, name: receiverName },
      isCaller: true,
      error: null,
      acceptEmitted: false,
    });
    get().startOutboundWatchdog();

    try {
      await emitCallInitiate(receiverId);

      callerMediaReadyPromise = (async () => {
        const [, stream] = await Promise.all([
          loadIceConfig(),
          getLocalAudioStream(),
        ]);
        set({ localStream: stream });
        try {
          await unlockCallAudio(get().callAudioSink, get().speakerOn);
        } catch {
          // Audio routing is best-effort at call start.
        }
        return stream;
      })();

      await callerMediaReadyPromise;
    } catch (err) {
      callerMediaReadyPromise = null;
      get().clearOutboundWatchdog();
      const { callSessionId } = get();
      if (callSessionId) {
        try {
          await emitCallCancel(callSessionId);
        } catch {
          // Best-effort cancel when mic fails after signal.
        }
      }
      if (err instanceof MediaPermissionError && err.code === 'PERMISSION_DENIED') {
        get().touchCallState({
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
    if (get().acceptingCall) return;
    const { callSessionId, callState } = get();
    if (callState !== 'incoming' || !callSessionId) return;

    set({ acceptingCall: true, error: null });
    get().touchCallState({ callState: 'connecting' });
    get().startConnectingTimer();

    try {
      await emitCallAccept(callSessionId);
      set({ acceptEmitted: true });

      const [, localStream] = await Promise.all([
        get().setupPeerConnection(),
        getLocalAudioStream(),
      ]);
      set({ localStream });
      get().addLocalTracksToPeer();

      try {
        await unlockCallAudio(get().callAudioSink, get().speakerOn);
      } catch {
        // Audio routing is best-effort at accept.
      }
    } catch (err) {
      if (err instanceof MediaPermissionError && err.code === 'PERMISSION_DENIED') {
        try {
          await emitCallDecline(callSessionId);
        } catch {
          // Best-effort decline when mic denied.
        }
        set({ callState: 'PERMISSION_DENIED', error: err.message, acceptingCall: false });
        return;
      }
      if (get().acceptEmitted) {
        try {
          await emitCallEnd(callSessionId);
        } catch {
          // Best-effort end when accept already reached server.
        }
      }
      get().teardownCall();
      set({ error: err.message || 'Failed to accept call' });
    } finally {
      set({ acceptingCall: false });
    }
  },

  declineCall: async () => {
    const { callSessionId } = get();
    if (callSessionId) {
      try {
        await emitCallDecline(callSessionId);
      } catch {
        // Best-effort decline signal.
      }
    }
    get().teardownCall();
  },

  cancelCall: async () => {
    get().clearOutboundWatchdog();
    let { callSessionId, callState } = get();

    if ((callState === 'outgoing' || callState === 'dialing') && !callSessionId) {
      for (let attempt = 0; attempt < 25 && !callSessionId; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 100));
        callSessionId = get().callSessionId;
        callState = get().callState;
      }
    }

    if (callSessionId && (callState === 'outgoing' || callState === 'dialing')) {
      try {
        await emitCallCancel(callSessionId);
      } catch {
        // Best-effort cancel signal.
      }
    } else if (callSessionId) {
      try {
        await emitCallEnd(callSessionId);
      } catch {
        // Best-effort end when cancelling from a later call phase.
      }
    }
    get().teardownCall();
  },

  endCall: async () => {
    if (get().endingCall) return;

    const { callSessionId } = get();
    if (!callSessionId) {
      get().teardownCall();
      return;
    }

    set({ endingCall: true });
    try {
      await get().emitHangupForCurrentSession();
    } finally {
      get().teardownCall();
    }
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
      remoteAudioAttached: false,
      localOfferSent: false,
      iceRestartAttempted: false,
      error: null,
    });
    get().startConnectingTimer();

    await get().ensureCallerMediaReady();
    const { pc } = await get().setupPeerConnection();
    get().addLocalTracksToPeer();

    if (isCaller) {
      await createOffer(pc);
      await get().emitLocalOffer(pc, callSessionId);
    } else {
      await emitCallRetryRequest(callSessionId);
    }
  },

  cancelPermissionDenied: async () => {
    const { callSessionId, isCaller, callState } = get();
    if (callSessionId && callState === 'PERMISSION_DENIED') {
      try {
        if (isCaller) {
          await emitCallCancel(callSessionId);
        } else {
          await emitCallDecline(callSessionId);
        }
      } catch {
        // Best-effort cleanup signal.
      }
    }
    get().teardownCall();
  },

  toggleMute: () => {
    const { localStream, peerConnection, isMuted } = get();
    const nextMuted = !isMuted;

    if (localStream) {
      localStream.getAudioTracks().forEach((track) => {
        track.enabled = !nextMuted;
      });
    }

    if (peerConnection) {
      peerConnection.getSenders().forEach((sender) => {
        if (sender.track?.kind === 'audio') {
          sender.track.enabled = !nextMuted;
        }
      });
    }

    set({ isMuted: nextMuted });
  },

  retryPermission: async () => {
    const { isCaller, peer, callSessionId, callState, acceptEmitted } = get();
    if (callState !== 'PERMISSION_DENIED') return;

    try {
      const localStream = await getLocalAudioStream();
      await unlockCallAudio(get().callAudioSink, get().speakerOn);
      set({ localStream, error: null });

      if (isCaller) {
        set({ callState: 'dialing' });
        get().startOutboundWatchdog();
        if (peer?.id) await emitCallInitiate(peer.id);
        return;
      }

      if (callSessionId && !acceptEmitted) {
        set({ acceptingCall: true, callState: 'connecting' });
        get().startConnectingTimer();
        await get().setupPeerConnection();
        get().addLocalTracksToPeer();
        await emitCallAccept(callSessionId);
        set({ acceptEmitted: true, acceptingCall: false });
      } else if (callSessionId) {
        set({ callState: 'connecting' });
        get().startConnectingTimer();
        await get().setupPeerConnection();
        get().addLocalTracksToPeer();
      }
    } catch (err) {
      set({ acceptingCall: false });
      if (err instanceof MediaPermissionError && err.code === 'PERMISSION_DENIED') {
        set({ callState: 'PERMISSION_DENIED', error: err.message });
      }
    }
  },

  handleCallInitiated: ({ callSessionId, receiver }) => {
    get().clearOutboundWatchdog();
    get().touchCallState({
      callSessionId,
      peer: receiver,
      callState: 'outgoing',
      isCaller: true,
    });
  },

  handleCallIncoming: ({ callSessionId, caller }) => {
    if (get().blocksIncomingRings()) return;

    // Pre-warm the ICE config cache during ring time, before startConnectingTimer() ever runs
    // on accept — mirrors the caller side's pre-warm in initiateCall.
    loadIceConfig().catch(() => {});

    get().touchCallState({
      callSessionId,
      peer: caller,
      callState: 'incoming',
      isCaller: false,
      acceptEmitted: false,
    });
  },

  handleCallAccepted: async () => {
    const { callSessionId, isCaller, negotiatingCall } = get();
    if (!isCaller || !callSessionId || negotiatingCall) return;

    set({ negotiatingCall: true, error: null });
    get().touchCallState({ callState: 'connecting' });
    get().startConnectingTimer();

    try {
      await get().ensureCallerMediaReady();

      const { pc } = await get().setupPeerConnection();
      get().addLocalTracksToPeer();
      await createOffer(pc);
      await get().emitLocalOffer(pc, callSessionId);
    } catch (err) {
      if (err instanceof MediaPermissionError && err.code === 'PERMISSION_DENIED') {
        get().teardownCall();
        set({ callState: 'PERMISSION_DENIED', error: err.message });
        return;
      }
      get().teardownCall();
      set({ error: err.message || 'Failed to start call connection' });
    } finally {
      set({ negotiatingCall: false });
    }
  },

  handleRemoteEnd: (payload = {}) => {
    const { callSessionId: endedId } = payload;
    const { callSessionId: currentId, callState } = get();
    if (callState === 'idle' || get().endingCall) return;
    if (endedId && currentId && String(endedId) !== String(currentId)) return;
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
      onCallEnd: (payload) => get().handleRemoteEnd(payload),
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

    try {
      await get().ensureCallerMediaReady();
      const { pc } = await get().setupPeerConnection();
      get().addLocalTracksToPeer();
      await createOffer(pc);
      await get().emitLocalOffer(pc, callSessionId);
    } catch (err) {
      get().teardownCall();
      set({ error: err.message || 'Failed to retry call connection' });
    }
  },
}));

export default useCallsStore;
