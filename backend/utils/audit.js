// Stub - real implementation lands with the audit-log feature. Keep this signature:
// logAudit(req, { action, entity, entityId, summary, meta }) never throws and never blocks.
async function logAudit() {}
module.exports = { logAudit };
