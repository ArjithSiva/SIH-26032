const express = require('express');
const multer = require('multer');
const { requireAuth } = require('../middleware/auth');
const { uploadBuffer } = require('../services/cloudinaryService');

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 },
});

// POST /api/uploads/document — Land records (Patta/Chitta/Lease PDF or photo)
router.post('/document', requireAuth(['farmer', 'officer', 'admin']), upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'No file uploaded' });
    const result = await uploadBuffer({
      buffer: req.file.buffer,
      originalname: req.file.originalname,
      folder: 'land-records',
      prefix: 'doc',
    });
    return res.status(201).json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message || 'Document upload failed' });
  }
});

// POST /api/uploads/crop-photo — Crop quality / weighment photo attachment
router.post('/crop-photo', requireAuth(['farmer', 'officer', 'admin']), upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'No photo uploaded' });
    const result = await uploadBuffer({
      buffer: req.file.buffer,
      originalname: req.file.originalname,
      folder: 'crop-photos',
      prefix: 'crop',
    });
    return res.status(201).json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message || 'Photo upload failed' });
  }
});

module.exports = router;
