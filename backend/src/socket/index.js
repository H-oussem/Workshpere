const { Server } = require('socket.io');
const cookie = require('cookie');
const jwt = require('jsonwebtoken');
const prisma = require('../utils/prisma');
const channelsService = require('../services/channels.service');
const { assertCanPostToChannel } = require('../services/channels.service');
const { createMessage } = require('../services/messages.service');
const { registerCallHandlers, scheduleCallDisconnectGrace } = require('./callHandlers');
const presenceService = require('../services/presence.service');
const typingService = require('../services/typing.service');

function resolveSocketCorsOrigin() {
  const allowed =
    process.env.FRONTEND_URL || process.env.CLIENT_URL || 'http://localhost:5173';

  return (origin, callback) => {
    if (!origin) return callback(null, true);

    const isLocalDev = /^http:\/\/localhost:\d+$/.test(origin);
    if (origin === allowed || (process.env.NODE_ENV !== 'production' && isLocalDev)) {
      return callback(null, true);
    }

    return callback(new Error('Not allowed by CORS'));
  };
}

function initSocket(server) {
  const io = new Server(server, {
    cors: {
      origin: resolveSocketCorsOrigin(),
      credentials: true,
    },
  });

  // Live WorkspaceMember lookup (status + role) rather than trusting the
  // JWT's role claim — sockets are long-lived, so this is where suspension/
  // role changes actually take effect instead of waiting out a stale token.
  io.use(async (socket, next) => {
    try {
      const authToken = socket.handshake.auth?.token;
      const parsedCookies = cookie.parse(socket.handshake.headers.cookie || '');
      const token = authToken || parsedCookies.token;

      if (!token) {
        return next(new Error('Authentication failure: Target active connection session token is missing'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      if (!decoded.activeWorkspaceId) {
        return next(new Error('Authentication failure: No active workspace'));
      }

      const membership = await prisma.workspaceMember.findUnique({
        where: {
          workspaceId_userId: { workspaceId: decoded.activeWorkspaceId, userId: decoded.userId },
        },
      });

      if (!membership || membership.status !== 'ACTIVE') {
        return next(new Error('Authentication failure: Not an active member of this workspace'));
      }

      socket.user = {
        userId: decoded.userId,
        activeWorkspaceId: decoded.activeWorkspaceId,
        role: membership.role,
      };
      next();
    } catch {
      return next(new Error('Authentication failure: JWT verification signature exception'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`user:${socket.user.userId}`);
    socket.join(`workspace:${socket.user.activeWorkspaceId}`);

    const { isFirstConnection } = presenceService.registerSocket(
      socket.user.userId,
      socket.id
    );

    if (isFirstConnection) {
      presenceService
        .handleUserConnected(io, socket.user.userId, socket.user.activeWorkspaceId)
        .catch((err) => {
          console.error('[presence] handleUserConnected error:', err.message);
        });
    }

    async function verifyChannelMembership(channelId) {
      const cId = parseInt(channelId, 10);
      if (Number.isNaN(cId)) return false;

      const member = await prisma.channelMember.findFirst({
        where: {
          channelId: cId,
          userId: socket.user.userId,
          channel: { workspaceId: socket.user.activeWorkspaceId },
        },
      });
      return !!member;
    }

    socket.on('channel_join', async ({ channelId }) => {
      try {
        const hasAccess = await verifyChannelMembership(channelId);
        if (!hasAccess) {
          return socket.emit('session_error', {
            success: false,
            error: 'Forbidden: Missing access credentials for target stream room',
          });
        }
        socket.join(`channel:${channelId}`);
      } catch {
        socket.emit('session_error', {
          success: false,
          error: 'System error handling room registration pipeline',
        });
      }
    });

    socket.on('channel_leave', ({ channelId }) => {
      const cId = parseInt(channelId, 10);
      if (!Number.isNaN(cId)) {
        socket.leave(`channel:${cId}`);
      }
    });

    socket.on('typing_start', async ({ channelId }) => {
      try {
        const hasAccess = await verifyChannelMembership(channelId);
        if (!hasAccess) return;

        const cId = parseInt(channelId, 10);
        if (Number.isNaN(cId)) return;

        typingService.startTyping(cId, socket.user.userId, (expiredChannelId, expiredUserId) => {
          io.to(`channel:${expiredChannelId}`).emit('typing_update', {
            channelId: expiredChannelId,
            userId: expiredUserId,
            isTyping: false,
          });
        });

        io.to(`channel:${cId}`).emit('typing_update', {
          channelId: cId,
          userId: socket.user.userId,
          isTyping: true,
        });
      } catch {
        // Typing is best-effort/ephemeral — no session_error needed on failure.
      }
    });

    socket.on('typing_stop', ({ channelId }) => {
      const cId = parseInt(channelId, 10);
      if (Number.isNaN(cId)) return;

      const wasTyping = typingService.stopTyping(cId, socket.user.userId);
      if (wasTyping) {
        io.to(`channel:${cId}`).emit('typing_update', {
          channelId: cId,
          userId: socket.user.userId,
          isTyping: false,
        });
      }
    });

    socket.on('message_send', async ({ channelId, content, attachments }) => {
      try {
        try {
          await assertCanPostToChannel(channelId, socket.user.userId, socket.user.role);
        } catch (err) {
          return socket.emit('session_error', { success: false, error: err.message });
        }

        const cId = parseInt(channelId, 10);
        if (Number.isNaN(cId)) {
          return socket.emit('session_error', {
            success: false,
            error: 'Malformed socket event transmission parameters',
          });
        }

        const member = await prisma.channelMember.findFirst({
          where: {
            channelId: cId,
            userId: socket.user.userId,
            channel: { deletedAt: null },
          },
        });

        if (!member) {
          return socket.emit('session_error', {
            success: false,
            error: 'Forbidden: Active message dispatch denied',
          });
        }

        const trimmed = content?.trim() || '';
        const hasAttachments = Array.isArray(attachments) && attachments.length > 0;
        if (!trimmed && !hasAttachments) {
          return socket.emit('session_error', {
            success: false,
            error: 'Message requires content or attachments',
          });
        }
        if (trimmed.length > 5000) {
          return socket.emit('session_error', {
            success: false,
            error: 'Payload validation restriction fault',
          });
        }

        const message = await createMessage(cId, socket.user.userId, trimmed, attachments);
        const { dispatchNewMessage } = require('../services/messageDispatch.service');
        try {
          await dispatchNewMessage(io, {
            channelId: cId,
            message,
            sender: {
              userId: socket.user.userId,
              role: socket.user.role,
            },
          });
        } catch (dispatchErr) {
          if (dispatchErr?.status === 403) {
            return socket.emit('session_error', {
              success: false,
              error: dispatchErr.message,
            });
          }
          throw dispatchErr;
        }
      } catch (error) {
        socket.emit('session_error', { success: false, error: error.message });
      }
    });

    registerCallHandlers(io, socket);

    socket.on('disconnect', () => {
      const disconnectedUserId = socket.user?.userId;
      if (!disconnectedUserId) return;

      typingService.stopAllTypingForUser(disconnectedUserId, (channelId, userId) => {
        io.to(`channel:${channelId}`).emit('typing_update', { channelId, userId, isTyping: false });
      });

      presenceService.trackDisconnection(
        io,
        disconnectedUserId,
        socket.id,
        socket.user.activeWorkspaceId
      );
      scheduleCallDisconnectGrace(io, disconnectedUserId);
    });
  });

  return io;
}

module.exports = { initSocket };
