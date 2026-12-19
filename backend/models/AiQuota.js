const mongoose = require('mongoose');

const aiQuotaSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    dateKey: { type: String, required: true }, // YYYY-MM-DD
    count: { type: Number, default: 0 },
    lastTask: { type: String, default: '' },
  },
  { timestamps: true }
);

aiQuotaSchema.index({ userId: 1, dateKey: 1 }, { unique: true });

module.exports = mongoose.model('AiQuota', aiQuotaSchema);
