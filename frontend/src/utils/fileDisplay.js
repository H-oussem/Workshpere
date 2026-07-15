import { formatCallDuration } from './callDisplay';

export const ATTACHMENT_MAX_BYTES = 20 * 1024 * 1024;

export function formatMaxAttachmentSize() {
  return formatFileSize(ATTACHMENT_MAX_BYTES);
}

export function formatFileSize(bytes) {
  if (bytes == null || Number.isNaN(bytes)) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function isImageAttachment(fileType) {
  return typeof fileType === 'string' && fileType.startsWith('image/');
}

export function isAudioAttachment(fileType) {
  return typeof fileType === 'string' && fileType.startsWith('audio/');
}

export function formatDuration(seconds) {
  return formatCallDuration((seconds ?? 0) * 1000);
}

function getSafeAttachmentName(fileName = 'download') {
  const base = fileName.replace(/\.[^/.]+$/, '');
  const ascii = base.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const cleaned = ascii
    .replace(/\s+/g, '_')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned.slice(0, 50);
}

export function getAttachmentDownloadUrl(fileUrl, fileName) {
  if (!fileUrl) return fileUrl;

  if (!fileUrl.includes('res.cloudinary.com') || !fileUrl.includes('/upload/')) {
    return fileUrl;
  }

  if (/\/fl_attachment(?::|\/)/.test(fileUrl)) return fileUrl;

  const safe = getSafeAttachmentName(fileName);
  const token = safe ? `fl_attachment:${safe}` : 'fl_attachment';

  return fileUrl.replace(/\/upload\/(?!fl_attachment)/, `/upload/${token}/`);
}
