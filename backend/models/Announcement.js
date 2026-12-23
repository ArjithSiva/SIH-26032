const mongoose = require('mongoose');

const announcementSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    body: { type: String, default: '', trim: true },
    audience: { type: String, enum: ['all', 'farmer', 'officer'], default: 'all' },
    district: { type: String, default: '', trim: true }, // empty = whole state
    lastDay: { type: String, required: true }, // YYYY-MM-DD (IST), shown up to and including
  },
  { timestamps: true }
);

announcementSchema.index({ lastDay: 1 });

module.exports = mongoose.model('Announcement', announcementSchema);
