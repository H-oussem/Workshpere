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
