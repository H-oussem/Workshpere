const express = require('express');
const { param, validationResult } = require('express-validator');
const { verifyToken } = require('../middleware/auth.middleware');
const messagesService = require('../services/messages.service');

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
      io.to(`channel:${result.channelId}`).emit('message_deleted', result);

      return res.status(200).json({ success: true, data: result });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

module.exports = router;
