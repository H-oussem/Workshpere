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

export function getAttachmentDownloadUrl(fileUrl, fileName) {
  if (!fileUrl) return fileUrl;

  if (fileUrl.includes('res.cloudinary.com') && fileUrl.includes('/upload/')) {
    const safeName = encodeURIComponent(
      (fileName || 'download').replace(/[/\\?%*:|"<>]/g, '_')
    );
    return fileUrl.replace('/upload/', `/upload/fl_attachment:${safeName}/`);
  }

  return fileUrl;
}
