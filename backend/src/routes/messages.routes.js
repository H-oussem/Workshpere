const express = require('express');
const { body, param, query, validationResult } = require('express-validator');
const { verifyToken, requireActiveWorkspace } = require('../middleware/auth.middleware');
const messagesService = require('../services/messages.service');
const searchService = require('../services/search.service');
const {
  getChannelMemberUserIds,
  broadcastMessageDeleted,
} = require('../services/channels.service');

const router = express.Router();

router.use(verifyToken, requireActiveWorkspace);

function handleValidation(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, error: errors.array()[0].msg });
  }
  next();
}

router.get(
  '/search',
  query('q')
    .trim()
    .notEmpty()
    .withMessage('Search query is required')
    .isLength({ min: 1, max: 200 })
    .withMessage('Search query must be 1–200 characters'),
  query('limit').optional().isInt({ min: 1, max: 50 }).withMessage('limit must be 1–50'),
  query('beforeId').optional().isInt().withMessage('beforeId must be an integer'),
  query('senderName').optional().trim().isLength({ max: 100 }).withMessage('senderName must be at most 100 characters'),
  query('dateFrom').optional().isISO8601().withMessage('dateFrom must be an ISO 8601 date'),
  query('dateTo').optional().isISO8601().withMessage('dateTo must be an ISO 8601 date'),
  handleValidation,
  async (req, res) => {
    try {
      const limit = req.query.limit ? parseInt(req.query.limit, 10) : 20;
      const beforeId = req.query.beforeId ? parseInt(req.query.beforeId, 10) : undefined;

      const data = await searchService.searchMessages(req.user.userId, req.user.activeWorkspaceId, {
        q: req.query.q,
        limit,
        beforeId,
        senderName: req.query.senderName || undefined,
        dateFrom: req.query.dateFrom || undefined,
        dateTo: req.query.dateTo || undefined,
      });

      return res.status(200).json({ success: true, data });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.delete(
  '/:messageId',
  param('messageId').isInt(),
  handleValidation,
  async (req, res) => {
    try {
      const result = await messagesService.deleteMessage(
        parseInt(req.params.messageId, 10),
        req.user.userId,
        req.user.role
      );

      const io = req.app.get('io');
      const memberIds = await getChannelMemberUserIds(result.channelId);
      broadcastMessageDeleted(io, result.channelId, result, memberIds);

      return res.status(200).json({ success: true, data: result });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.patch(
  '/:messageId',
  param('messageId').isInt(),
  body('content').isString().isLength({ max: 5000 }),
  handleValidation,
  async (req, res) => {
    try {
      const result = await messagesService.editMessage(
        parseInt(req.params.messageId, 10),
        req.user.userId,
        req.body.content,
        req.user.activeWorkspaceId
      );

      const io = req.app.get('io');
      const payload = {
        id: result.message.id,
        channelId: result.channelId,
        content: result.message.content,
        editedAt: result.message.editedAt,
      };

      io.to(`channel:${result.channelId}`).emit('message_edited', payload);

      const memberIds = await getChannelMemberUserIds(result.channelId);
      for (const userId of memberIds) {
        io.to(`user:${userId}`).emit('message_edited', payload);
      }

      return res.status(200).json({ success: true, data: { message: result.message } });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.patch(
  '/:messageId/pin',
  param('messageId').isInt(),
  body('pinned').isBoolean(),
  handleValidation,
  async (req, res) => {
    try {
      const result = await messagesService.setMessagePinned(
        parseInt(req.params.messageId, 10),
        req.user.userId,
        req.user.role,
        req.body.pinned,
        req.user.activeWorkspaceId
      );

      const io = req.app.get('io');
      const payload = {
        id: result.message.id,
        channelId: result.channelId,
        isPinned: result.message.isPinned,
      };

      io.to(`channel:${result.channelId}`).emit('message_pinned', payload);

      const memberIds = await getChannelMemberUserIds(result.channelId);
      for (const userId of memberIds) {
        io.to(`user:${userId}`).emit('message_pinned', payload);
      }

      return res.status(200).json({ success: true, data: { message: result.message } });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.post(
  '/:messageId/reactions',
  param('messageId').isInt(),
  body('emoji').isString().isLength({ min: 1, max: 8 }).notEmpty(),
  handleValidation,
  async (req, res) => {
    try {
      const result = await messagesService.setMessageReaction(
        parseInt(req.params.messageId, 10),
        req.user.userId,
        req.body.emoji,
        req.user.activeWorkspaceId
      );

      const io = req.app.get('io');
      const payload = {
        messageId: result.messageId,
        channelId: result.channelId,
        reactions: result.reactions,
      };

      io.to(`channel:${result.channelId}`).emit('message_reaction_updated', payload);

      const memberIds = await getChannelMemberUserIds(result.channelId);
      for (const userId of memberIds) {
        io.to(`user:${userId}`).emit('message_reaction_updated', payload);
      }

      return res.status(200).json({ success: true, data: payload });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

module.exports = router;
