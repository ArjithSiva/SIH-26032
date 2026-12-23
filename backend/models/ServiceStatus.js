const mongoose = require('mongoose');

// Last success and last failure of each outside service, for the admin health panel.
const serviceStatusSchema = new mongoose.Schema({
  service: { type: String, required: true, unique: true },
  lastError: { type: String, default: '' },
  lastErrorAt: { type: Date, default: null },
  lastOkAt: { type: Date, default: null },
  keyFingerprint: { type: String, default: '' },
});

module.exports = mongoose.model('ServiceStatus', serviceStatusSchema);
