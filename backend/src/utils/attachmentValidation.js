const { isAllowedFileUrl } = require('../config/cloudinary');
const { ATTACHMENT_MAX_BYTES } = require('../middleware/upload.middleware');

const MAX_ATTACHMENTS = 5;

function validateAttachments(attachments) {
  if (!attachments || attachments.length === 0) {
    return [];
  }

  if (!Array.isArray(attachments)) {
    const error = new Error('attachments must be an array');
    error.status = 400;
    throw error;
  }

  if (attachments.length > MAX_ATTACHMENTS) {
    const error = new Error(`Maximum ${MAX_ATTACHMENTS} attachments per message`);
    error.status = 400;
    throw error;
  }

  for (const item of attachments) {
    if (
      !item ||
      typeof item.fileUrl !== 'string' ||
      typeof item.fileName !== 'string' ||
      typeof item.fileSize !== 'number' ||
      typeof item.fileType !== 'string'
    ) {
      const error = new Error('Each attachment requires fileUrl, fileName, fileSize, and fileType');
      error.status = 400;
      throw error;
    }

    if (!isAllowedFileUrl(item.fileUrl)) {
      const error = new Error('Attachment fileUrl is not from an allowed upload source');
      error.status = 400;
      throw error;
    }

    if (item.fileSize < 0 || item.fileSize > ATTACHMENT_MAX_BYTES) {
      const error = new Error('Invalid attachment file size');
      error.status = 400;
      throw error;
    }

    if (
      item.duration != null &&
      (typeof item.duration !== 'number' || !Number.isFinite(item.duration) || item.duration < 0 || item.duration > 3600)
    ) {
      const error = new Error('Invalid attachment duration');
      error.status = 400;
      throw error;
    }
  }

  return attachments;
}

module.exports = {
  MAX_ATTACHMENTS,
  validateAttachments,
};
