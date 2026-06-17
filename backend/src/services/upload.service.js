// TODO: v2 — cleanup orphaned Cloudinary assets (tab-close before message send)

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { cloudinary, isConfigured, canUpload, getApiBaseUrl } = require('../config/cloudinary');

function assertCanUpload() {
  if (!canUpload()) {
    const error = new Error('File uploads are not configured');
    error.status = 503;
    throw error;
  }
}

async function removeLocalFilesWithPrefix(directory, prefix) {
  let entries = [];
  try {
    entries = await fs.promises.readdir(directory);
  } catch {
    return;
  }

  await Promise.all(
    entries
      .filter((name) => name.startsWith(prefix))
      .map((name) => fs.promises.unlink(path.join(directory, name)).catch(() => {}))
  );
}

async function saveLocalUpload(tempPath, file, subfolder, fixedBasename) {
  const uploadsRoot = path.join(__dirname, '../../uploads', subfolder);
  await fs.promises.mkdir(uploadsRoot, { recursive: true });

  const ext = path.extname(file.originalname || '') || '.bin';
  const filename = fixedBasename
    ? `${fixedBasename}${ext}`
    : `${crypto.randomBytes(16).toString('hex')}${ext}`;

  if (fixedBasename) {
    await removeLocalFilesWithPrefix(uploadsRoot, fixedBasename);
  }

  const destPath = path.join(uploadsRoot, filename);
  await fs.promises.rename(tempPath, destPath);

  const baseUrl = getApiBaseUrl();
  return {
    fileUrl: `${baseUrl}/uploads/${subfolder}/${filename}`,
    fileName: file.originalname || filename,
    fileSize: file.size,
    fileType: file.mimetype,
  };
}

function uploadFromTempPathToCloudinary(tempPath, cloudinaryOptions, { fileName, fileType, fileSize }) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(cloudinaryOptions, (err, result) => {
      if (err) {
        reject(err);
        return;
      }
      resolve({
        fileUrl: result.secure_url,
        fileName: fileName || result.original_filename || 'file',
        fileSize: fileSize ?? result.bytes ?? 0,
        fileType: fileType || result.resource_type || 'application/octet-stream',
      });
    });

    const readStream = fs.createReadStream(tempPath);
    readStream.on('error', reject);
    readStream.pipe(stream);
  }).finally(async () => {
    try {
      await fs.promises.unlink(tempPath);
    } catch {
      // temp file may already be removed
    }
  });
}

async function uploadAttachmentFromPath(tempPath, file) {
  assertCanUpload();

  if (!isConfigured()) {
    return saveLocalUpload(tempPath, file, 'attachments');
  }

  return uploadFromTempPathToCloudinary(
    tempPath,
    {
      folder: 'worksphere/attachments',
      resource_type: 'auto',
    },
    {
      fileName: file.originalname,
      fileType: file.mimetype,
      fileSize: file.size,
    }
  );
}

async function uploadAvatarFromPath(tempPath, userId, file) {
  assertCanUpload();

  if (!isConfigured()) {
    return saveLocalUpload(tempPath, file, 'avatars', `user-${userId}`);
  }

  return uploadFromTempPathToCloudinary(
    tempPath,
    {
      folder: 'worksphere/avatars',
      public_id: String(userId),
      overwrite: true,
      resource_type: 'image',
    },
    {
      fileName: file.originalname,
      fileType: file.mimetype,
      fileSize: file.size,
    }
  );
}

module.exports = {
  uploadAttachmentFromPath,
  uploadAvatarFromPath,
  assertCanUpload,
};
