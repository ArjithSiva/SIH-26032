const mongoose = require('mongoose');

// One row per model that at least one of our API keys can currently use.
const aiModelSchema = new mongoose.Schema(
  {
    provider: { type: String, enum: ['groq', 'gemini'], required: true },
    modelId: { type: String, required: true },
    capabilities: { type: [String], default: [] },
    score: { type: Number, default: 0 },
    // null = not tried, true = answered a test call, false = refused it.
    working: { type: Boolean, default: null },
    checkedAt: Date,
    keyCount: { type: Number, default: 1 }, // how many configured keys can see it
  },
  { timestamps: true }
);
aiModelSchema.index({ provider: 1, modelId: 1 }, { unique: true });

module.exports = mongoose.model('AiModel', aiModelSchema);
