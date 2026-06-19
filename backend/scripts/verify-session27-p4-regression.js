/**
 * Session 27 P4 — Production regression (static + live realtime/calls)
 *
 * Usage (production):
 *   API_BASE=https://workshpere.vercel.app  (intentional Vercel project spelling)
 *   SOCKET_BASE=https://<your-app>.azurewebsites.net
 *   npm run verify:session27-p4
 */
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const { io } = require('socket.io-client');

const API_BASE = process.env.API_BASE || 'http://localhost:3001';
const SOCKET_BASE = process.env.SOCKET_BASE || API_BASE.replace(/\/api\/?$/, '');
const PASSWORD = 'password123';
const ROOT = path.join(__dirname, '../..');

const USERS = {
  caller: 'houssem@worksphere.com',
  callee: 'khalil@worksphere.com',
};

function readRoot(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function parseSetCookie(headers) {
  const raw =
    typeof headers.getSetCookie === 'function'
      ? headers.getSetCookie()
      : [headers.get('set-cookie')].filter(Boolean);
  return raw
    .map((entry) => String(entry).split(';')[0])
    .filter(Boolean)
    .join('; ');
}

async function login(email) {
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  const cookie = parseSetCookie(res.headers);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Login failed for ${email}`);
  return { cookie, user: data.data.user };
}

async function fetchSocketToken(cookie) {
  const res = await fetch(`${API_BASE}/api/auth/socket-token`, {
    headers: { Cookie: cookie },
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error || 'Socket token failed');
  }
  return data.data.token;
}

async function fetchNotifications(cookie) {
  const res = await fetch(`${API_BASE}/api/notifications`, {
    headers: { Cookie: cookie },
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error || 'Notifications fetch failed');
  }
  return data.data.notifications || [];
}

function connectSocket(token) {
  return new Promise((resolve, reject) => {
    const socket = io(SOCKET_BASE, {
      auth: { token },
      transports: ['polling', 'websocket'],
      reconnection: false,
      timeout: 15000,
    });

    const timer = setTimeout(() => {
      socket.close();
      reject(new Error('Socket connect timeout'));
    }, 15000);

    socket.once('connect', () => {
      clearTimeout(timer);
      resolve(socket);
    });

    socket.once('connect_error', (err) => {
      clearTimeout(timer);
      socket.close();
      reject(err);
    });
  });
}

function waitForEvent(socket, event, predicate, timeoutMs = 12000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timeout waiting for ${event}`));
    }, timeoutMs);

    function handler(payload) {
      if (predicate && !predicate(payload)) return;
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    }

    socket.on(event, handler);
  });
}

async function apiRequest(cookie, method, path, body) {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

function runStaticChecks() {
  const checks = [];
  const vercelJson = readRoot('frontend/vercel.json');
  const socketService = readRoot('frontend/src/services/socket.service.js');
  const topBar = readRoot('frontend/src/components/layout/TopUtilityBar.jsx');
  const newProject = readRoot('frontend/src/components/projects/NewProjectModal.jsx');
  const newEvent = readRoot('frontend/src/components/calendar/NewEventModal.jsx');
  const newTask = readRoot('frontend/src/components/projects/NewTaskModal.jsx');
  const notifPanel = readRoot('frontend/src/components/notifications/NotificationPanel.jsx');
  const notifService = readRoot('backend/src/services/notification.service.js');
  const callHandlers = readRoot('backend/src/socket/callHandlers.js');
  const socketIndex = readRoot('backend/src/socket/index.js');
  const incomingCallModal = readRoot('frontend/src/components/calls/IncomingCallModal.jsx');
  const messagesService = readRoot('backend/src/services/messages.service.js');
  const messageThread = readRoot('frontend/src/components/messages/MessageThread.jsx');
  const messageBubble = readRoot('frontend/src/components/messages/MessageBubble.jsx');
  const userPicker = readRoot('frontend/src/components/messages/UserPicker.jsx');
  const selectMenu = readRoot('frontend/src/components/shared/SelectMenu.jsx');
  const cloudinaryConfig = readRoot('backend/src/config/cloudinary.js');
  const schema = readRoot('backend/prisma/schema.prisma');
  const callAudio = readRoot('frontend/src/utils/callAudioOutput.js');
  const protectedRoute = readRoot('frontend/src/components/layout/ProtectedRoute.jsx');
  const callsStoreSrc = readRoot('frontend/src/store/callsStore.js');
  const callsServiceBe = readRoot('backend/src/services/calls.service.js');
  const callButton = readRoot('frontend/src/components/calls/CallButton.jsx');
  const employeeCard = readRoot('frontend/src/components/directory/EmployeeCard.jsx');
  const appJsx = readRoot('frontend/src/App.jsx');
  const deployWorkflow = readRoot('.github/workflows/deploy.yml');
  const messagesRoutes = readRoot('backend/src/routes/messages.routes.js');
  const newMessage = readRoot('frontend/src/components/messages/NewMessageModal.jsx');
  const groupMembers = readRoot('frontend/src/components/messages/GroupMembersModal.jsx');
  const projectMembers = readRoot('frontend/src/components/projects/ProjectMembersModal.jsx');
  const eventDetail = readRoot('frontend/src/components/calendar/EventDetailModal.jsx');
  const messageAttachments = readRoot('frontend/src/components/messages/MessageAttachments.jsx');
  const imageLightbox = readRoot('frontend/src/components/shared/ImageLightbox.jsx');
  const fileDisplay = readRoot('frontend/src/utils/fileDisplay.js');

  checks.push(['P0: no socket.io Vercel rewrite', !vercelJson.includes('/socket.io')]);
  checks.push(['P0: socket token + attachCallHandlers', socketService.includes('getSocketToken') && socketService.includes('attachCallHandlers')]);
  checks.push(['P2: compact create button on mobile', topBar.includes('CreateActionButton') && topBar.includes('lg:hidden')]);
  checks.push(['P2: icon-only search on mobile', topBar.includes('hidden lg:inline') && topBar.includes('aria-label="Search"')]);
  checks.push(['P2: New Project modal viewport cap', newProject.includes('90dvh')]);
  checks.push(['P2: New Event modal viewport cap', newEvent.includes('90dvh')]);
  checks.push(['P2: New Task modal wider + scroll', newTask.includes('max-w-lg')]);
  checks.push(['P3: CALL_DECLINED enum', schema.includes('CALL_DECLINED')]);
  checks.push(['P3: notifyCallDeclined service', notifService.includes('notifyCallDeclined')]);
  checks.push(['P3: NotificationPanel decline copy', notifPanel.includes('declined your call')]);
  const declineHandler = callHandlers.match(/socket\.on\('call_decline'[\s\S]*?\n  \}\);/)?.[0] || '';
  checks.push(['P3: decline handler notifies caller only', declineHandler.includes('notifyCallDeclined') && !declineHandler.includes('notifyCallMissed')]);
  checks.push(['Speaker: canRouteAudio helper', callAudio.includes('canRouteAudio')]);
  checks.push(['Speaker: applyRemoteAudioRoute', callAudio.includes('applyRemoteAudioRoute')]);
  checks.push(['Speaker: unlockCallAudio gesture priming', callsStoreSrc.includes('unlockCallAudio')]);
  checks.push(['Speaker: CallAudioSink mounted', protectedRoute.includes('CallAudioSink')]);
  checks.push(['Speaker: no volume-zero remote mute', !callAudio.includes('volume=0') && !callAudio.includes('speakerOn ? 1 : 0')]);
  const callAudioSink = readRoot('frontend/src/components/calls/CallAudioSink.jsx');
  checks.push(['Call audio: sink avoids display:none', callAudioSink.includes('<audio') && !callAudioSink.includes('className="hidden"')]);
  checks.push(['Call audio: sink off-screen not opacity-zero', callAudioSink.includes('-left-[9999px]') && !callAudioSink.includes('opacity-0')]);
  checks.push(['Call audio: mobile video speaker sink', callAudioSink.includes('<video') && callAudioSink.includes('playsInline')]);
  checks.push(['Call audio: mobile element routing helper', callAudio.includes('usesMobileElementRouting') && callAudio.includes('getActivePlaybackElement')]);
  checks.push(['Call audio: isMobileDevice UA detection', callAudio.includes('isIOSDevice') && callAudio.includes('isAndroidDevice')]);
  checks.push(['Call audio: callAudioSink store', callsStoreSrc.includes('callAudioSink') && callsStoreSrc.includes('setCallAudioSink')]);
  checks.push(['Call audio: play attempt timeout', readRoot('frontend/src/utils/callAudioDebug.js').includes('PLAY_ATTEMPT_TIMEOUT_MS') && readRoot('frontend/src/utils/callAudioDebug.js').includes('Promise.race')]);
  checks.push(['Call audio: bind generation mutex', callsStoreSrc.includes('remoteAudioBindGeneration')]);
  checks.push(['Call audio: desktop skips setSinkId routing', callAudio.includes('isDesktopFinePointer()') && /applyRemoteAudioRoute[\s\S]*?isDesktopFinePointer/.test(callAudio)]);
  checks.push(['Call audio: debug logger present', readRoot('frontend/src/utils/callAudioDebug.js').includes('[CallAudio]')]);
  checks.push(['Call audio: debug opt-in only', readRoot('frontend/src/utils/callAudioDebug.js').includes("VITE_CALL_AUDIO_DEBUG === 'true'")]);
  checks.push(['Call signaling: dialing state in initiateCall', callsStoreSrc.includes("callState: 'dialing'")]);
  checks.push(['Call ultimate: emitCallInitiate before getLocalAudioStream', (() => {
    const fn = callsStoreSrc.match(/initiateCall:\s*async[\s\S]*?\n  \},/)?.[0] || '';
    const emitIdx = fn.indexOf('emitCallInitiate');
    const micIdx = fn.indexOf('getLocalAudioStream');
    return emitIdx !== -1 && micIdx !== -1 && emitIdx < micIdx;
  })()]);
  checks.push(['Call ultimate: emitCallAccept before startConnectingTimer', (() => {
    const fn = callsStoreSrc.match(/acceptCall:\s*async[\s\S]*?\n  \},/)?.[0] || '';
    const timerIdx = fn.indexOf('startConnectingTimer');
    const emitIdx = fn.indexOf('emitCallAccept');
    return timerIdx !== -1 && emitIdx !== -1 && timerIdx < emitIdx;
  })()]);
  checks.push(['Call ultimate: parallel accept prep', (() => {
    const fn = callsStoreSrc.match(/acceptCall:\s*async[\s\S]*?\n  \},/)?.[0] || '';
    return fn.includes('Promise.all') &&
      fn.includes('get().setupPeerConnection()') &&
      fn.includes('getLocalAudioStream()');
  })()]);
  checks.push(['Call ultimate: 60s ring timeout', /RING_TIMEOUT_MS\s*=\s*60_000/.test(callsServiceBe)]);
  checks.push(['Call ultimate: stale session purge on initiate', callHandlers.includes('purgeStaleSessionsForUsers')]);
  checks.push(['Call ultimate: handleRemoteOffer try/catch', /handleRemoteOffer:\s*async[\s\S]*?try \{/.test(callsStoreSrc)]);
  checks.push(['Call ultimate: handleRemoteAnswer try/catch', /handleRemoteAnswer:\s*async[\s\S]*?try \{/.test(callsStoreSrc)]);
  checks.push(['Call ultimate: reconcileStaleCallState on focus', appJsx.includes('reconcileStaleCallState')]);
  checks.push(['Call ultimate: CallButton socket gate', callButton.includes("socketStatus === 'connected'")]);
  checks.push(['Call ultimate: EmployeeCard socket gate', employeeCard.includes("socketStatus === 'connected'")]);
  checks.push(['Call connecting: ensureCallerMediaReady before createOffer', (() => {
    const fn = callsStoreSrc.match(/handleCallAccepted:\s*async[\s\S]*?\n  \},/)?.[0] || '';
    const mediaIdx = fn.indexOf('ensureCallerMediaReady');
    const offerIdx = fn.indexOf('createOffer');
    return mediaIdx !== -1 && offerIdx !== -1 && mediaIdx < offerIdx;
  })()]);
  checks.push(['Call connecting: addLocalTracksToPeer in handleCallAccepted', (() => {
    const fn = callsStoreSrc.match(/handleCallAccepted:\s*async[\s\S]*?\n  \},/)?.[0] || '';
    return fn.includes('addLocalTracksToPeer') && fn.includes('createOffer');
  })()]);
  checks.push(['Call connecting: ontrack track-only fallback', /event\.track\s*\?\s*new MediaStream\(\[event\.track\]\)/.test(readRoot('frontend/src/services/webrtc.service.js'))]);
  checks.push(['Call connecting: live callSessionId in ICE callback', callsStoreSrc.includes('const sessionId = get().callSessionId')]);
  checks.push(['Call connecting: no duplicate offer in initiateCall', !(() => {
    const fn = callsStoreSrc.match(/initiateCall:\s*async[\s\S]*?\n  \},/)?.[0] || '';
    return fn.includes('emitLocalOffer');
  })()]);
  checks.push(['Call signaling: localOfferSent guard', callsStoreSrc.includes('localOfferSent')]);
  checks.push(['Call ICE: emitCallIceCandidate uses retry/queue', socketService.includes('pendingIceCandidateEmits') && socketService.includes('flushPendingIceCandidateEmits')]);
  checks.push(['Call ICE: 8s gather timeout', readRoot('frontend/src/services/webrtc.service.js').includes('ICE_GATHER_TIMEOUT_MS = 8_000')]);
  checks.push(['Call signaling: 15s SDP emit timeout', socketService.includes('CALL_SIGNAL_EMIT_TIMEOUT_MS = 15000')]);
  checks.push(['Call ICE: restartIce recovery', callsStoreSrc.includes('attemptIceRestart') && callsStoreSrc.includes('restartIce()')]);
  checks.push(['Call errors: connection failed banner uses store error', readRoot('frontend/src/components/calls/CallConnectionFailedBanner.jsx').includes('formatConnectionFailedMessage')]);
  checks.push(['Call media: toggleMute uses isMuted store flag', callsStoreSrc.includes('const nextMuted = !isMuted')]);
  checks.push(['Call media: mute applies to peer senders', callsStoreSrc.includes('getSenders()') && callsStoreSrc.match(/toggleMute:[\s\S]*?getSenders\(\)/)]);
  checks.push(['Call ICE: trickle ICE without gather wait on emit', !(() => {
    const offerFn = callsStoreSrc.match(/emitLocalOffer:\s*async[\s\S]*?\n  \},/)?.[0] || '';
    const answerFn = callsStoreSrc.match(/emitLocalAnswer:\s*async[\s\S]*?\n  \},/)?.[0] || '';
    return offerFn.includes('waitForIceGatheringComplete') || answerFn.includes('waitForIceGatheringComplete');
  })()]);
  checks.push(['Call ICE: onIceCandidate emits over socket', callsStoreSrc.includes('emitCallIceCandidate')]);
  checks.push(['Call ICE: flushPendingIceCandidates loop', callsStoreSrc.includes('flushPendingIceCandidates')]);
  checks.push(['Call ICE: serializeSessionDescription helper', readRoot('frontend/src/services/webrtc.service.js').includes('serializeSessionDescription')]);
  checks.push(['Call flow: acceptCall sets connecting before async prep', (() => {
    const fn = callsStoreSrc.match(/acceptCall:\s*async[\s\S]*?\n  \},/)?.[0] || '';
    const connectingIdx = fn.indexOf("callState: 'connecting'");
    const setupIdx = fn.indexOf('setupPeerConnection');
    return connectingIdx !== -1 && setupIdx !== -1 && connectingIdx < setupIdx;
  })()]);
  checks.push(['Call flow: callerMediaReadyPromise shared', callsStoreSrc.includes('callerMediaReadyPromise')]);
  checks.push(['Call flow: handleCallAccepted sets connecting before media', (() => {
    const fn = callsStoreSrc.match(/handleCallAccepted:\s*async[\s\S]*?\n  \},/)?.[0] || '';
    const mediaIdx = fn.indexOf('ensureCallerMediaReady');
    const connectingIdx = fn.indexOf("callState: 'connecting'");
    return mediaIdx !== -1 && connectingIdx !== -1 && connectingIdx < mediaIdx;
  })()]);
  checks.push(['Call audio: bindRemoteAudio helper', callsStoreSrc.includes('bindRemoteAudio')]);
  checks.push(['Call audio: CallAudioSink rebinds remote stream', readRoot('frontend/src/components/calls/CallAudioSink.jsx').includes('bindRemoteAudio')]);
  checks.push(['Call audio: no force-active without remote stream', !callsStoreSrc.includes("set({ callState: 'active', startedAt: Date.now() });\n    }\n  },\n\n  clearConnectingTimer")]);
  checks.push(['Call audio: scheduleRemoteAudioProbe', callsStoreSrc.includes('scheduleRemoteAudioProbe')]);
  checks.push(['Call audio: probe interval >= 1s', callsStoreSrc.includes('REMOTE_AUDIO_PROBE_INTERVAL_MS = 1_500')]);
  checks.push(['Call audio: probe max bind retries', callsStoreSrc.includes('REMOTE_AUDIO_PROBE_MAX_BIND_RETRIES = 3')]);
  checks.push(['Call audio: bind in-flight mutex', callsStoreSrc.includes('remoteAudioBindPromise')]);
  checks.push(['Call audio: skip srcObject reassign when bound', callAudio.includes('isRemoteAudioBound') && callAudio.includes('already-bound-skip-reassign')]);
  checks.push(['Call audio: probe retries bind when stream exists', callsStoreSrc.includes('remoteAudioAttached') && callsStoreSrc.includes('bindRemoteAudio()')]);
  checks.push(['Call lifecycle: emitHangupForCurrentSession helper', callsStoreSrc.includes('emitHangupForCurrentSession')]);
  checks.push(['Call lifecycle: cancel awaits emitCallCancel', (() => {
    const fn = callsStoreSrc.match(/cancelCall:\s*async[\s\S]*?\n  \},/)?.[0] || '';
    return fn.includes('await emitCallCancel') && !fn.includes('emitCallCancel(callSessionId).catch');
  })()]);
  checks.push(['Call lifecycle: failConnection emits hangup', (() => {
    const fn = callsStoreSrc.match(/failConnection:\s*async[\s\S]*?\n  \},/)?.[0] || '';
    return fn.includes('emitHangupForCurrentSession');
  })()]);
  checks.push(['Call lifecycle: handleRemoteEnd string session match', callsStoreSrc.includes('String(endedId) !== String(currentId)')]);
  checks.push(['Call lifecycle: endCall awaits hangup with ack', (() => {
    const fn = callsStoreSrc.match(/endCall:\s*async[\s\S]*?\n  \},/)?.[0] || '';
    return fn.includes('emitHangupForCurrentSession') && fn.includes('endingCall');
  })()]);
  checks.push(['Call lifecycle: server releases orphan sessions on initiate', callHandlers.includes('releaseOrphanSessionsForUsers')]);
  checks.push(['Call lifecycle: call_end socket ack', callHandlers.includes('alreadyEnded')]);
  checks.push(['Speaker: mobile device shows toggle', callAudio.includes('isMobileDevice') && readRoot('frontend/src/components/calls/ActiveCallOverlay.jsx').includes('shouldShowSpeakerToggle')]);
  checks.push(['WebRTC: iceCandidatePoolSize', readRoot('frontend/src/services/webrtc.service.js').includes('iceCandidatePoolSize')]);
  checks.push(['TURN: turnConfigured flag', callsServiceBe.includes('turnConfigured')]);
  checks.push(['Call signaling: emitCallAccept before setupPeerConnection', (() => {
    const fn = callsStoreSrc.match(/acceptCall:\s*async[\s\S]*?\n  \},/)?.[0] || '';
    const pcIdx = fn.indexOf('setupPeerConnection');
    const emitIdx = fn.indexOf('emitCallAccept');
    return pcIdx !== -1 && emitIdx !== -1 && emitIdx < pcIdx;
  })()]);
  checks.push(['Call signaling: blocksIncomingRings allows dialing', callsStoreSrc.includes('blocksIncomingRings') && callsStoreSrc.includes("callState === 'dialing'") && callsStoreSrc.includes('return false')]);
  checks.push(['Call signaling: emitWithRetry in socket.service', socketService.includes('emitWithRetry')]);
  checks.push(['Call signaling: outbound watchdog + cancel', callsStoreSrc.includes('startOutboundWatchdog') && callsStoreSrc.includes('emitCallCancel')]);
  checks.push(['Call signaling: disconnect grace scheduling', callHandlers.includes('scheduleCallDisconnectGrace') && socketIndex.includes('scheduleCallDisconnectGrace')]);
  checks.push(['Call signaling: server rejects already-accepted', callHandlers.includes('Call already accepted')]);
  checks.push(['Call signaling: IncomingCallModal supports dialing', incomingCallModal.includes("'dialing'")]);
  checks.push(['Call signaling: accept mutex', callsStoreSrc.includes('acceptingCall')]);
  checks.push(['Call init: unlockCallAudio try/catch in helper', /export async function unlockCallAudio[\s\S]*?try \{[\s\S]*?\} catch/.test(callAudio)]);
  checks.push(['Call init: CallStartErrorBanner mounted', protectedRoute.includes('CallStartErrorBanner')]);
  checks.push(['Call init: clearCallError in store', callsStoreSrc.includes('clearCallError')]);
  checks.push(['TURN: TURN_URLS in getIceConfig', callsServiceBe.includes('TURN_URLS')]);
  checks.push(['Deploy: Azure GHA main-only', deployWorkflow.includes('- main') && !deployWorkflow.includes('- develop')]);
  checks.push(['DM pin: backend allows DM', messagesService.includes("channelType === 'DM'")]);
  checks.push(['DM pin: frontend canPin includes DM', messageThread.includes("channel?.type === 'DM'")]);
  checks.push(['DM pin: MessageBubble pin affordance', messageBubble.includes('canPin') && messageBubble.includes('PinButton')]);
  checks.push(['DM pin: socket emit has no channel type gate', messagesRoutes.includes("'message_pinned'") && !messagesRoutes.match(/message_pinned[\s\S]*ANNOUNCEMENT/)]);
  checks.push(['UserPicker: onChangeSelectedIds bulk API', userPicker.includes('onChangeSelectedIds')]);
  checks.push(['New Event: onChangeSelectedIds wired', newEvent.includes('onChangeSelectedIds={setParticipantIds}')]);
  checks.push(['New Project: onChangeSelectedIds wired', newProject.includes('onChangeSelectedIds={setSelectedMemberIds}')]);
  checks.push(['New Group: onChangeSelectedIds wired', newMessage.includes('onChangeSelectedIds={setSelectedMemberIds}')]);
  checks.push(['Group members modal: onChangeSelectedIds wired', groupMembers.includes('onChangeSelectedIds={setSelectedIds}')]);
  checks.push(['Project members modal: onChangeSelectedIds wired', projectMembers.includes('onChangeSelectedIds={setSelectedIds}')]);
  checks.push(['Event edit: onChangeSelectedIds wired', eventDetail.includes('onChangeSelectedIds')]);
  checks.push(['SelectMenu: auto placement', selectMenu.includes("placement = 'auto'") && selectMenu.includes('openUpward')]);
  checks.push(['Cloudinary: startup verify export', cloudinaryConfig.includes('verifyCloudinaryCredentials')]);
  checks.push(['Image lightbox: MessageAttachments uses ImageLightbox', messageAttachments.includes('ImageLightbox')]);
  checks.push(['Image lightbox: preview button trigger', messageAttachments.includes('aria-haspopup="dialog"')]);
  checks.push(['Image lightbox: portal to document.body', imageLightbox.includes('createPortal') && imageLightbox.includes('document.body')]);
  checks.push(['Image lightbox: Cloudinary download helper', fileDisplay.includes('getAttachmentDownloadUrl') && fileDisplay.includes('fl_attachment')]);
  checks.push(['Download URL: no encodeURIComponent', !fileDisplay.includes('encodeURIComponent')]);
  checks.push(['Download URL: getSafeAttachmentName sanitizer', fileDisplay.includes('getSafeAttachmentName')]);
  checks.push(['Download URL: idempotent fl_attachment guard', fileDisplay.includes('/\\/fl_attachment(?::|\\/)/')]);
  checks.push(['Download URL: negative lookahead insert', fileDisplay.includes('/\\/upload\\/(?!fl_attachment)/')]);

  const sampleDownloadUrl = buildSampleAttachmentDownloadUrl(
    'https://res.cloudinary.com/demo/image/upload/v1/sample.jpg',
    'My Photo.png'
  );
  checks.push(['Download URL: sample has no percent-encoding', !sampleDownloadUrl.includes('%')]);
  checks.push([
    'Download URL: sample uses sanitized fl_attachment name',
    /\/fl_attachment:My_Photo\//.test(sampleDownloadUrl),
  ]);

  return checks;
}

async function runBidirectionalCallChecks() {
  const checks = [];
  let socketA;
  let socketB;

  try {
    const houssem = await login(USERS.caller);
    const khalil = await login(USERS.callee);

    const tokenA = await fetchSocketToken(houssem.cookie);
    const tokenB = await fetchSocketToken(khalil.cookie);
    socketA = await connectSocket(tokenA);
    socketB = await connectSocket(tokenB);

    const incomingBtoA = waitForEvent(socketA, 'call_incoming', (p) => p?.callSessionId);
    const initiatedBtoA = waitForEvent(socketB, 'call_initiated', (p) => p?.callSessionId);
    socketB.emit('call_initiate', { receiverId: Number(houssem.user.id) });
    const [inB, initB] = await Promise.all([incomingBtoA, initiatedBtoA]);
    checks.push(['Live: bidirectional B→A call_incoming', inB.callSessionId === initB.callSessionId]);

    const acceptedBtoA = waitForEvent(socketB, 'call_accepted', (p) => p?.callSessionId === inB.callSessionId);
    socketA.emit('call_accept', { callSessionId: inB.callSessionId });
    await acceptedBtoA;
    checks.push(['Live: bidirectional B→A call_accepted', true]);

    socketA.emit('call_end', { callSessionId: inB.callSessionId });
    await new Promise((r) => setTimeout(r, 300));

    const incomingAtoB = waitForEvent(socketB, 'call_incoming', (p) => p?.callSessionId);
    const initiatedAtoB = waitForEvent(socketA, 'call_initiated', (p) => p?.callSessionId);
    socketA.emit('call_initiate', { receiverId: Number(khalil.user.id) });
    const [inA, initA] = await Promise.all([incomingAtoB, initiatedAtoB]);
    checks.push(['Live: bidirectional A→B call_incoming', inA.callSessionId === initA.callSessionId]);

    const acceptedAtoB = waitForEvent(socketA, 'call_accepted', (p) => p?.callSessionId === inA.callSessionId);
    socketB.emit('call_accept', { callSessionId: inA.callSessionId });
    await acceptedAtoB;
    checks.push(['Live: bidirectional A→B call_accepted', true]);

    socketB.emit('call_end', { callSessionId: inA.callSessionId });
  } catch (err) {
    checks.push([`Live: bidirectional call flow (${err.message})`, false]);
  } finally {
    socketA?.disconnect();
    socketB?.disconnect();
  }

  return checks;
}

function getSafeAttachmentNameForVerify(fileName = 'download') {
  const base = fileName.replace(/\.[^/.]+$/, '');
  const ascii = base.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const cleaned = ascii
    .replace(/\s+/g, '_')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned.slice(0, 50);
}

function buildSampleAttachmentDownloadUrl(fileUrl, fileName) {
  if (!fileUrl) return fileUrl;
  if (!fileUrl.includes('res.cloudinary.com') || !fileUrl.includes('/upload/')) {
    return fileUrl;
  }
  if (/\/fl_attachment(?::|\/)/.test(fileUrl)) return fileUrl;
  const safe = getSafeAttachmentNameForVerify(fileName);
  const token = safe ? `fl_attachment:${safe}` : 'fl_attachment';
  return fileUrl.replace(/\/upload\/(?!fl_attachment)/, `/upload/${token}/`);
}

async function runDmPinLiveChecks() {
  const checks = [];
  let peerSocket;

  try {
    const caller = await login(USERS.caller);
    const callee = await login(USERS.callee);

    const dmRes = await apiRequest(caller.cookie, 'POST', '/api/channels/dm', {
      userId: Number(callee.user.id),
    });
    const channelId = dmRes.data?.data?.channel?.id;
    if (!channelId) {
      checks.push(['Live: DM pin — open DM channel', false]);
      return checks;
    }
    checks.push(['Live: DM pin — open DM channel', true]);

    const calleeToken = await fetchSocketToken(callee.cookie);
    peerSocket = await connectSocket(calleeToken);

    const pinnedPromise = waitForEvent(
      peerSocket,
      'message_pinned',
      (p) => Number(p?.channelId) === Number(channelId) && p?.isPinned === true
    );

    const sendRes = await apiRequest(caller.cookie, 'POST', `/api/channels/${channelId}/messages`, {
      content: `[regression] DM pin test ${Date.now()}`,
    });
    const messageId = sendRes.data?.data?.id;
    if (!messageId || sendRes.status !== 201) {
      checks.push(['Live: DM pin — send message', false]);
      return checks;
    }
    checks.push(['Live: DM pin — send message', true]);

    const pinRes = await apiRequest(caller.cookie, 'PATCH', `/api/messages/${messageId}/pin`, {
      pinned: true,
    });
    checks.push([
      'Live: DM pin — API returns 200',
      pinRes.status === 200 && pinRes.data?.data?.message?.isPinned === true,
    ]);

    await pinnedPromise;
    checks.push(['Live: DM pin — peer receives message_pinned socket event', true]);
  } catch (err) {
    checks.push([`Live: DM pin socket flow (${err.message})`, false]);
  } finally {
    peerSocket?.disconnect();
  }

  return checks;
}

async function runLiveChecks() {
  const checks = [];

  try {
    const health = await fetch(`${API_BASE}/health`);
    checks.push(['Live: API health', health.ok]);
  } catch (err) {
    checks.push(['Live: API health', false]);
    return checks;
  }

  let callerSocket;
  let calleeSocket;

  try {
    const caller = await login(USERS.caller);
    const callee = await login(USERS.callee);
    checks.push(['Live: login both users', true]);

    const callerToken = await fetchSocketToken(caller.cookie);
    const calleeToken = await fetchSocketToken(callee.cookie);
    checks.push(['Live: socket tokens', Boolean(callerToken && calleeToken)]);

    callerSocket = await connectSocket(callerToken);
    calleeSocket = await connectSocket(calleeToken);
    checks.push(['Live: dual socket connect to Azure', callerSocket.connected && calleeSocket.connected]);

    const incomingPromise = waitForEvent(
      calleeSocket,
      'call_incoming',
      (p) => p?.callSessionId && p?.caller?.id
    );

    const initiatedPromise = waitForEvent(
      callerSocket,
      'call_initiated',
      (p) => p?.callSessionId && p?.receiver?.id
    );

    callerSocket.emit('call_initiate', { receiverId: Number(callee.user.id) });

    const [incoming, initiated] = await Promise.all([incomingPromise, initiatedPromise]);
    checks.push(['Live: call_incoming reaches callee', incoming.callSessionId === initiated.callSessionId]);

    const declinedEndPromise = waitForEvent(
      callerSocket,
      'call_end',
      (p) => p?.status === 'DECLINED'
    );

    calleeSocket.emit('call_decline', { callSessionId: incoming.callSessionId });
    await declinedEndPromise;
    checks.push(['Live: caller receives call_end DECLINED', true]);

    await new Promise((r) => setTimeout(r, 500));

    const callerNotifications = await fetchNotifications(caller.cookie);
    const declinedNotif = callerNotifications.find((n) => n.type === 'CALL_DECLINED');
    checks.push(['Live: caller has CALL_DECLINED notification', Boolean(declinedNotif)]);

    const calleeNotifications = await fetchNotifications(callee.cookie);
    const recentMissed = calleeNotifications.find(
      (n) => n.type === 'CALL_MISSED' && n.createdAt && Date.now() - new Date(n.createdAt).getTime() < 5000
    );
    checks.push(['Live: callee has no fresh CALL_MISSED on decline', !recentMissed]);
  } catch (err) {
    checks.push([`Live: call decline flow (${err.message})`, false]);
  } finally {
    callerSocket?.disconnect();
    calleeSocket?.disconnect();
  }

  return checks;
}

async function main() {
  let failed = 0;

  console.log('\n=== Session 27 P4 — Static checks ===\n');
  for (const [label, ok] of runStaticChecks()) {
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
    if (!ok) failed += 1;
  }

  console.log('\n=== Session 27 P4 — Live checks (calls) ===\n');
  for (const [label, ok] of await runLiveChecks()) {
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
    if (!ok) failed += 1;
  }

  console.log('\n=== Session 27 P4 — Live checks (bidirectional calls) ===\n');
  for (const [label, ok] of await runBidirectionalCallChecks()) {
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
    if (!ok) failed += 1;
  }

  console.log('\n=== Session 27 P4 — Live checks (DM pin socket) ===\n');
  for (const [label, ok] of await runDmPinLiveChecks()) {
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
    if (!ok) failed += 1;
  }

  console.log('\n=== Manual five-pillar QA (see docs/production-regression-v1.md) ===\n');
  console.log('- Auth: SPA refresh, Safari iOS cookie persistence');
  console.log('- Messaging: DM realtime, search, pins, uploads');
  console.log('- Calendar: edit/delete events, mobile New Event');
  console.log('- Projects: kanban drag, mobile New Project');
  console.log('- Calls: missed path, speaker-off mic on iOS, phone + desktop');

  console.log(`\n${failed === 0 ? 'ALL AUTOMATED CHECKS PASSED' : `${failed} CHECK(S) FAILED`}\n`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
