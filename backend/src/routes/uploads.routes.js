const express = require('express');
const { verifyToken, requireActiveWorkspace } = require('../middleware/auth.middleware');
const { uploadAttachment, handleMulterError } = require('../middleware/upload.middleware');
const { canUpload, isConfigured, isLocalDevUploadsEnabled } = require('../config/cloudinary');
const { uploadAttachmentFromPath } = require('../services/upload.service');

const router = express.Router();

router.use(verifyToken, requireActiveWorkspace);

router.get('/status', (req, res) => {
  return res.status(200).json({
    success: true,
    data: {
      available: canUpload(),
      cloudinary: isConfigured(),
      localDev: isLocalDevUploadsEnabled() && !isConfigured(),
    },
  });
});

router.post(
  '/',
  (req, res, next) => {
    if (!canUpload()) {
      return res.status(503).json({ success: false, error: 'File uploads are not configured' });
    }
    return next();
  },
  uploadAttachment.single('file'),
  handleMulterError,
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ success: false, error: 'No file provided' });
      }

      const fileMeta = await uploadAttachmentFromPath(req.file.path, req.file);
      return res.status(200).json({ success: true, data: fileMeta });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

module.exports = router;
