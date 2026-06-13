const express = require('express');
const { body, param, validationResult } = require('express-validator');
const { verifyToken } = require('../middleware/auth.middleware');
const messagesService = require('../services/messages.service');
const {
  getChannelMemberUserIds,
  broadcastMessageDeleted,
} = require('../services/channels.service');
const prisma = require('../utils/prisma');

const router = express.Router();

router.use(verifyToken);

function handleValidation(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, error: errors.array()[0].msg });
  }
  next();
}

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
        req.body.pinned
      );

      const io = req.app.get('io');
      const payload = {
        id: result.message.id,
        channelId: result.channelId,
        isPinned: result.message.isPinned,
      };

      io.to(`channel:${result.channelId}`).emit('message_pinned', payload);

      const activeUsers = await prisma.user.findMany({
        where: { isActive: true, deletedAt: null },
        select: { id: true },
      });

      for (const { id: userId } of activeUsers) {
        io.to(`user:${userId}`).emit('message_pinned', payload);
      }

      return res.status(200).json({ success: true, data: { message: result.message } });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

module.exports = router;
