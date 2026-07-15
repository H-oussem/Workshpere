const express = require('express');
const { body, param, query, validationResult } = require('express-validator');
const { verifyToken, requireActiveWorkspace } = require('../middleware/auth.middleware');
const { requireChannelMember } = require('../middleware/channelMember.middleware');
const channelsService = require('../services/channels.service');
const presenceService = require('../services/presence.service');
const { assertCanPostToChannel } = require('../services/channels.service');
const messagesService = require('../services/messages.service');
const { isAllowedFileUrl } = require('../config/cloudinary');
const { MAX_ATTACHMENTS } = require('../utils/attachmentValidation');

const router = express.Router();

router.use(verifyToken, requireActiveWorkspace);

function handleValidation(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, error: errors.array()[0].msg });
  }
  next();
}

router.get('/', async (req, res) => {
  try {
    const channels = await channelsService.listChannelsForUser(req.user.userId, req.user.activeWorkspaceId);
    return res.status(200).json({ success: true, data: { channels } });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

router.post(
  '/dm',
  body('userId')
    .toInt()
    .isInt({ min: 1 })
    .withMessage('Target user ID must be a positive integer'),
  handleValidation,
  async (req, res) => {
    try {
      const targetUserId = parseInt(req.body.userId, 10);
      const { channel, wasCreated } = await channelsService.findOrCreateDm(
        req.user.userId,
        targetUserId,
        req.user.activeWorkspaceId
      );

      if (wasCreated) {
        const io = req.app.get('io');
        io.to(`user:${targetUserId}`).emit('channel_new', channel);
        io.to(`user:${req.user.userId}`).emit('channel_new', channel);
      }

      return res.status(200).json({ success: true, data: { channel, wasCreated } });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.post(
  '/',
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Workspace channel name label is required')
    .isLength({ max: 100 }),
  body('memberIds').isArray().withMessage('Target members parameter must be passed as an array structure'),
  handleValidation,
  async (req, res) => {
    try {
      const { channel, memberIds } = await channelsService.createGroupChannel(
        req.user.userId,
        req.body,
        req.user.activeWorkspaceId
      );
      const io = req.app.get('io');

      memberIds.forEach((uid) => {
        io.to(`user:${uid}`).emit('channel_new', channel);
      });

      return res.status(201).json({ success: true, data: channel });
    } catch (error) {
      return res.status(500).json({ success: false, error: error.message });
    }
  }
);

router.get(
  '/:channelId',
  param('channelId').isInt(),
  handleValidation,
  requireChannelMember,
  async (req, res) => {
    try {
      const channel = await channelsService.getChannelById(
        parseInt(req.params.channelId, 10),
        req.user.userId,
        req.user.activeWorkspaceId
      );
      return res.status(200).json({ success: true, data: channel });
    } catch (error) {
      return res.status(500).json({ success: false, error: error.message });
    }
  }
);

router.patch(
  '/:channelId/read',
  param('channelId').isInt(),
  handleValidation,
  requireChannelMember,
  async (req, res) => {
    try {
      const channelId = parseInt(req.params.channelId, 10);
      const userId = req.user.userId;
      const lastReadAt = await channelsService.markChannelRead(channelId, userId);

      const io = req.app.get('io');
      io.to(`channel:${channelId}`).emit('channel_read_update', { channelId, userId, lastReadAt });

      return res.status(200).json({ success: true, data: { lastReadAt } });
    } catch (error) {
      return res.status(500).json({ success: false, error: error.message });
    }
  }
);

router.get(
  '/:channelId/messages',
  param('channelId').isInt(),
  query('beforeMessageId').optional().isInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  handleValidation,
  requireChannelMember,
  async (req, res) => {
    try {
      const messages = await messagesService.listMessages(
        parseInt(req.params.channelId, 10),
        req.user.userId,
        req.query
      );
      return res.status(200).json({ success: true, data: { messages } });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.post(
  '/:channelId/messages',
  param('channelId').isInt(),
  body('content').optional().trim().isLength({ max: 5000 }),
  body('replyToId').optional({ nullable: true }).isInt(),
  body('attachments')
    .optional()
    .isArray({ max: MAX_ATTACHMENTS })
    .withMessage(`Maximum ${MAX_ATTACHMENTS} attachments per message`)
    .custom((arr) => {
      if (!arr) return true;
      return arr.every(
        (item) =>
          item &&
          typeof item.fileUrl === 'string' &&
          isAllowedFileUrl(item.fileUrl) &&
          typeof item.fileName === 'string' &&
          typeof item.fileSize === 'number' &&
          typeof item.fileType === 'string'
      );
    })
    .withMessage('Each attachment requires valid Cloudinary fileUrl, fileName, fileSize, and fileType'),
  body().custom((_, { req }) => {
    if (req.body.type === 'CALL_EVENT' || req.body.callLogId != null) {
      throw new Error('Call event messages cannot be created via API');
    }
    const hasContent = Boolean(req.body.content?.trim());
    const hasAttachments =
      Array.isArray(req.body.attachments) && req.body.attachments.length > 0;
    if (!hasContent && !hasAttachments) {
      throw new Error('Message requires content or attachments');
    }
    return true;
  }),
  handleValidation,
  requireChannelMember,
  async (req, res) => {
    try {
      try {
        await assertCanPostToChannel(req.params.channelId, req.user.userId, req.user.role);
      } catch (err) {
        return res.status(err.status || 500).json({ success: false, error: err.message });
      }

      const channelId = parseInt(req.params.channelId, 10);
      const message = await messagesService.createMessage(
        channelId,
        req.user.userId,
        req.body.content,
        req.body.attachments,
        req.body.replyToId ? parseInt(req.body.replyToId, 10) : null
      );

      const io = req.app.get('io');
      const { dispatchNewMessage } = require('../services/messageDispatch.service');
      await dispatchNewMessage(io, {
        channelId,
        message,
        sender: {
          userId: req.user.userId,
          role: req.user.role,
        },
      });

      return res.status(201).json({ success: true, data: message });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.post(
  '/:channelId/members',
  param('channelId').isInt(),
  body('userId').toInt().isInt({ min: 1 }).withMessage('userId is required'),
  handleValidation,
  async (req, res) => {
    try {
      const channelId = parseInt(req.params.channelId, 10);
      const targetUserId = parseInt(req.body.userId, 10);

      const { member, wasAlreadyMember } = await channelsService.addGroupMember(
        channelId,
        req.user.userId,
        req.user.role,
        targetUserId,
        req.user.activeWorkspaceId
      );

      const io = req.app.get('io');

      if (!wasAlreadyMember) {
        const fullChannel = await channelsService.getChannelById(
          channelId,
          targetUserId,
          req.user.activeWorkspaceId
        );
        if (fullChannel) {
          io.to(`user:${targetUserId}`).emit('channel_new', fullChannel);
        }
      }

      io.to(`channel:${channelId}`).emit('channel_member_added', {
        channelId,
        member: {
          userId: member.userId,
          lastReadAt: member.lastReadAt,
          joinedAt: member.joinedAt,
          user: member.user,
        },
      });

      return res.status(wasAlreadyMember ? 200 : 201).json({ success: true, data: { member } });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.delete(
  '/:channelId/members/:userId',
  param('channelId').isInt(),
  param('userId').isInt(),
  handleValidation,
  async (req, res) => {
    try {
      const channelId = parseInt(req.params.channelId, 10);
      const targetUserId = parseInt(req.params.userId, 10);

      const result = await channelsService.removeGroupMember(
        channelId,
        req.user.userId,
        req.user.role,
        targetUserId,
        req.user.activeWorkspaceId
      );

      const io = req.app.get('io');

      for (const socketId of presenceService.getSocketIdsForUser(targetUserId)) {
        const sock = io.sockets.sockets.get(socketId);
        if (sock) sock.leave(`channel:${channelId}`);
      }

      io.to(`user:${targetUserId}`).emit('channel_member_removed', {
        channelId,
        userId: targetUserId,
      });

      io.to(`channel:${channelId}`).emit('channel_member_removed', {
        channelId,
        userId: targetUserId,
      });

      return res.status(200).json({ success: true, data: result });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

module.exports = router;
