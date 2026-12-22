const multer = require('multer');
const { UPLOAD_ROOT, detectMagicMime } = require('../lib/fileStore');

const ALLOWED_MIME_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/jpg', 'image/png']);
// Kept <= 4 MB so multipart uploads stay safely beneath Vercel's 4.5 MB body limit.
const MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024; // 4 MB
const MAX_COMPLAINT_FILES = 3;

const memoryStorage = multer.memoryStorage();

function fileFilter(req, file, cb) {
  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
    return cb(new Error('Only PDF, JPEG or PNG files are accepted'));
  }
  return cb(null, true);
}

function validateMagicBytesForFiles(files) {
  for (const file of files) {
    const detected = detectMagicMime(file.buffer);
    if (!detected) {
      return `Invalid file content for "${file.originalname}". Only genuine PDF, JPEG, or PNG files are accepted.`;
    }
    file.detectedMime = detected;
  }
  return null;
}

const uploadLeaseDocument = multer({
  storage: memoryStorage,
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
  fileFilter,
}).single('leaseDocument');

function handleLeaseDocumentUpload(req, res, next) {
  uploadLeaseDocument(req, res, (err) => {
    if (err) {
      return res.status(400).json({ message: err.message || 'Could not process the uploaded file' });
    }
    if (req.file) {
      const magicErr = validateMagicBytesForFiles([req.file]);
      if (magicErr) return res.status(400).json({ message: magicErr });
    }
    return next();
  });
}

const uploadComplaintAttachments = multer({
  storage: memoryStorage,
  limits: { fileSize: MAX_FILE_SIZE_BYTES, files: MAX_COMPLAINT_FILES },
  fileFilter,
}).array('attachments', MAX_COMPLAINT_FILES);

function handleComplaintAttachmentsUpload(req, res, next) {
  uploadComplaintAttachments(req, res, (err) => {
    if (err) {
      const message =
        err.code === 'LIMIT_FILE_COUNT'
          ? `You can attach at most ${MAX_COMPLAINT_FILES} files`
          : err.message || 'Could not process the uploaded file(s)';
      return res.status(400).json({ message });
    }
    if (req.files && req.files.length > 0) {
      const totalBytes = req.files.reduce((sum, f) => sum + (f.size || 0), 0);
      if (totalBytes > MAX_FILE_SIZE_BYTES) {
        return res.status(400).json({ message: 'Total attachment size must be 4 MB or less' });
      }
      const magicErr = validateMagicBytesForFiles(req.files);
      if (magicErr) return res.status(400).json({ message: magicErr });
    }
    return next();
  });
}

module.exports = {
  handleLeaseDocumentUpload,
  handleComplaintAttachmentsUpload,
  MAX_COMPLAINT_FILES,
  MAX_FILE_SIZE_BYTES,
  UPLOAD_ROOT,
};
