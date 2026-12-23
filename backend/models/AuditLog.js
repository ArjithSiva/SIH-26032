const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema(
  {
    actorRole: { type: String, enum: ['admin', 'officer', 'system'], required: true },
    actorId: { type: String, default: null },
    actorName: { type: String, default: '' },
    centre: { type: mongoose.Schema.Types.ObjectId, ref: 'Centre', default: null },
    action: { type: String, required: true }, // "area.verb", e.g. "payment.completed"
    entity: { type: String, default: '' },
    entityId: { type: String, default: '' },
    summary: { type: String, default: '' },
    meta: { type: mongoose.Schema.Types.Mixed, default: undefined },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });

module.exports = mongoose.model('AuditLog', auditLogSchema);
