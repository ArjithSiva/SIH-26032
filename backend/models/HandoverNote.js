const mongoose = require('mongoose');

const handoverNoteSchema = new mongoose.Schema(
  {
    centre: { type: mongoose.Schema.Types.ObjectId, ref: 'Centre', required: true },
    author: { type: String, default: '', trim: true },
    text: { type: String, required: true, trim: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

handoverNoteSchema.index({ centre: 1, createdAt: -1 });

module.exports = mongoose.model('HandoverNote', handoverNoteSchema);
