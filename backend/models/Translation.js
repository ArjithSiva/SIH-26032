const mongoose = require('mongoose');

// Cache of machine translations, so each string is sent to Bhashini once per language.
const translationSchema = new mongoose.Schema(
  {
    lang: { type: String, required: true },
    hash: { type: String, required: true },
    source: { type: String, required: true },
    text: { type: String, required: true },
  },
  { timestamps: true }
);
translationSchema.index({ lang: 1, hash: 1 }, { unique: true });

module.exports = mongoose.model('Translation', translationSchema);
