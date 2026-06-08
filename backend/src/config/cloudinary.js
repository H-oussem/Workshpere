const cloudinary = require('cloudinary').v2;

function isConfigured() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

function isLocalDevUploadsEnabled() {
  return process.env.NODE_ENV !== 'production';
}

function canUpload() {
  return isConfigured() || isLocalDevUploadsEnabled();
}

if (isConfigured()) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
}

function getApiBaseUrl() {
  return process.env.API_PUBLIC_URL || `http://localhost:${process.env.PORT || 3001}`;
}

function getCloudinaryUrlPattern() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME || '';
  const escaped = cloudName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^https://res\\.cloudinary\\.com/${escaped}/`);
}

function getLocalUploadUrlPattern() {
  const base = getApiBaseUrl().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${base}/uploads/`);
}

function isCloudinaryUrl(url) {
  if (typeof url !== 'string' || !url) return false;
  return getCloudinaryUrlPattern().test(url);
}

function isLocalUploadUrl(url) {
  if (!isLocalDevUploadsEnabled()) return false;
  if (typeof url !== 'string' || !url) return false;
  return getLocalUploadUrlPattern().test(url);
}

function isAllowedFileUrl(url) {
  return isCloudinaryUrl(url) || isLocalUploadUrl(url);
}

module.exports = {
  cloudinary,
  isConfigured,
  isLocalDevUploadsEnabled,
  canUpload,
  getApiBaseUrl,
  getCloudinaryUrlPattern,
  getLocalUploadUrlPattern,
  isCloudinaryUrl,
  isLocalUploadUrl,
  isAllowedFileUrl,
};
