const fs = require('fs');
const path = require('path');
const { v2: cloudinary } = require('cloudinary');

const UPLOAD_ROOT = path.join(__dirname, '..', 'uploads');

function isCloudinaryConfigured() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

function configureCloudinary() {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

// Verify real file content using magic bytes (not just client-supplied MIME).
function detectMagicMime(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return null;

  // PDF: %PDF-
  if (
    buffer.length >= 5 &&
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d
  ) {
    return 'application/pdf';
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  return null;
}

function safeExtension(originalname, detectedMime) {
  const fromMime =
    detectedMime === 'application/pdf'
      ? '.pdf'
      : detectedMime === 'image/png'
      ? '.png'
      : detectedMime === 'image/jpeg'
      ? '.jpg'
      : '';
  if (fromMime) return fromMime;
  const ext = path.extname(originalname || '').toLowerCase();
  return ['.pdf', '.jpg', '.jpeg', '.png'].includes(ext) ? ext : '';
}

/**
 * Persists an uploaded buffer to Cloudinary (when configured) with
 * resource_type: 'auto', or falls back to local backend/uploads/<folder>/
 * during local development.
 * Returns either a full https:// URL (Cloudinary) or /uploads/... path (local).
 */
async function storeFile({ buffer, originalname, folder, prefix = 'file', detectedMime }) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw Object.assign(new Error('Uploaded file is empty'), { status: 400 });
  }

  if (isCloudinaryConfigured()) {
    configureCloudinary();
    const publicId = `${prefix}-${Date.now()}-${Math.round(Math.random() * 1e6)}`;
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: `harvq/${folder}`,
          public_id: publicId,
          resource_type: 'auto',
          use_filename: false,
          overwrite: false,
        },
        (err, res) => (err ? reject(err) : resolve(res))
      );
      stream.end(buffer);
    });
    return result.secure_url;
  }

  // Local disk fallback for dev/testing without Cloudinary credentials.
  const targetDir = path.join(UPLOAD_ROOT, folder);
  fs.mkdirSync(targetDir, { recursive: true });
  const ext = safeExtension(originalname, detectedMime);
  const filename = `${prefix}-${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
  const fullPath = path.join(targetDir, filename);
  await fs.promises.writeFile(fullPath, buffer);
  return `/uploads/${folder}/${filename}`;
}

module.exports = {
  UPLOAD_ROOT,
  isCloudinaryConfigured,
  detectMagicMime,
  storeFile,
};
