const mongoose = require('mongoose');
const AuditLog = require('../models/AuditLog');

/**
 * Records a staff action. Never throws, so a logging problem cannot fail the
 * action itself. It is awaited because serverless hosts may freeze the process
 * as soon as the response is sent. `actor` is for logins, before req.user exists.
 * Never pass passwords, OTPs, Aadhar or bank details.
 */
async function logAudit(req, { action, entity = '', entityId = '', summary = '', meta, actor } = {}) {
  if (mongoose.connection.readyState !== 1) return;
  const who = actor || req?.user || {};
  if (!['admin', 'officer', 'system'].includes(who.role)) return;
  try {
    await AuditLog.create({
      actorRole: who.role,
      actorId: who.id ? String(who.id) : null,
      actorName: who.name || '',
      centre: who.centre || null,
      action,
      entity,
      entityId: entityId ? String(entityId) : '',
      summary: String(summary).slice(0, 300),
      meta,
    });
  } catch (err) {
    console.error('[audit] Could not record', action, err.message);
  }
}

module.exports = { logAudit };
