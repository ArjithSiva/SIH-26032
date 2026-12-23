const { v2: cloudinary } = require('cloudinary');
const { isCloudinaryConfigured, detectMagicMime, storeFile } = require('../lib/fileStore');
const { noteError, noteOk } = require('../utils/serviceStatus');

function configure() {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

/**
 * Uploads an in-memory Buffer via Cloudinary upload_stream (serverless-safe,
 * zero local disk required). Returns `{ url, publicId, resourceType, mimeType, provider }`.
 * Falls back cleanly to local `backend/uploads/` via `lib/fileStore` when
 * Cloudinary credentials are unset during local development.
 */
async function uploadBuffer({ buffer, originalname = 'upload', folder = 'documents', prefix = 'file' }) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw Object.assign(new Error('Uploaded file is empty'), { status: 400 });
  }

  const detectedMime = detectMagicMime(buffer);
  if (!detectedMime) {
    throw Object.assign(new Error('Only valid PDF, JPEG, or PNG files are allowed.'), { status: 400 });
  }

  if (isCloudinaryConfigured()) {
    configure();
    const publicId = `${prefix}-${Date.now()}-${Math.round(Math.random() * 1e6)}`;
    const isImage = detectedMime.startsWith('image/');
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: `harvq/${folder}`,
          public_id: publicId,
          resource_type: 'auto',
          use_filename: false,
          overwrite: false,
          ...(isImage ? { transformation: [{ quality: 'auto', fetch_format: 'auto' }] } : {}),
        },
        (err, res) => (err ? reject(err) : resolve(res))
      );
      stream.end(buffer);
    }).catch(async (err) => {
      await noteError('cloudinary', err);
      throw err;
    });
    await noteOk('cloudinary');

    return {
      url: result.secure_url,
      publicId: result.public_id,
      resourceType: result.resource_type,
      mimeType: detectedMime,
      provider: 'cloudinary',
    };
  }

  const localUrl = await storeFile({ buffer, originalname, folder, prefix, detectedMime });
  return {
    url: localUrl,
    publicId: null,
    resourceType: detectedMime.startsWith('image/') ? 'image' : 'raw',
    mimeType: detectedMime,
    provider: 'local',
  };
}

module.exports = {
  isCloudinaryConfigured,
  uploadBuffer,
};
