const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

const IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const AUDIO_MIMES = new Set(['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/mpeg', 'audio/x-m4a']);
const ATTACHMENT_MIMES = new Set([...IMAGE_MIMES, 'application/pdf', ...AUDIO_MIMES]);

const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
// PRD FR-COMM-04: 20MB attachment limit (avatar uses AVATAR_MAX_BYTES separately).
const ATTACHMENT_MAX_BYTES = 20 * 1024 * 1024;

const diskStorage = multer.diskStorage({
  destination(_req, _file, cb) {
    cb(null, os.tmpdir());
  },
  filename(_req, file, cb) {
    const ext = path.extname(file.originalname || '').slice(0, 20);
    const unique = crypto.randomBytes(16).toString('hex');
    cb(null, `ws-upload-${unique}${ext}`);
  },
});

function imageMimeOnly(_req, file, cb) {
  if (IMAGE_MIMES.has(file.mimetype)) {
    cb(null, true);
    return;
  }
  cb(new Error('Only JPEG, PNG, WebP, and GIF images are allowed'));
}

function attachmentMimeOnly(_req, file, cb) {
  if (ATTACHMENT_MIMES.has(file.mimetype)) {
    cb(null, true);
    return;
  }
  cb(new Error('Only images, PDF files, and voice recordings are allowed'));
}

function handleMulterError(err, req, res, next) {
  if (!err) return next();
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ success: false, error: 'File exceeds size limit' });
    }
    return res.status(400).json({ success: false, error: err.message });
  }
  if (err.message) {
    return res.status(400).json({ success: false, error: err.message });
  }
  return next(err);
}

const uploadAvatar = multer({
  storage: diskStorage,
  limits: { fileSize: AVATAR_MAX_BYTES, files: 1 },
  fileFilter: imageMimeOnly,
});

const uploadAttachment = multer({
  storage: diskStorage,
  limits: { fileSize: ATTACHMENT_MAX_BYTES, files: 1 },
  fileFilter: attachmentMimeOnly,
});

module.exports = {
  uploadAvatar,
  uploadAttachment,
  handleMulterError,
  IMAGE_MIMES,
  AUDIO_MIMES,
  ATTACHMENT_MIMES,
  AVATAR_MAX_BYTES,
  ATTACHMENT_MAX_BYTES,
};
