/**
 * Deletes this app's Cloudinary files (under harvq/) older than the retention
 * window. Handles both fixed-folder and dynamic-folder Cloudinary accounts.
 */
const { v2: cloudinary } = require('cloudinary');
const { isCloudinaryConfigured } = require('../lib/fileStore');

const RETENTION_DAYS = 30;
const TYPES = ['image', 'raw', 'video'];

const isOurs = (r) => /^harvq(\/|$)/.test(r.public_id) || /^harvq(\/|$)/.test(r.asset_folder || '');

function selectExpired(resources, now = Date.now(), days = RETENTION_DAYS) {
  const cutoff = now - days * 24 * 60 * 60 * 1000;
  return resources.filter((r) => isOurs(r) && new Date(r.created_at).getTime() < cutoff);
}

function client() {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
  return cloudinary.api;
}

async function purgeStorage({ dryRun = false, days = RETENTION_DAYS, api, now = Date.now() } = {}) {
  if (!api && !isCloudinaryConfigured()) {
    return { configured: false, dryRun, scanned: 0, expired: 0, deleted: 0, bytes: 0 };
  }
  const cld = api || client();
  const summary = { configured: true, dryRun, retentionDays: days, scanned: 0, expired: 0, deleted: 0, bytes: 0 };

  for (const resourceType of TYPES) {
    const all = [];
    let cursor;
    do {
      const page = await cld.resources({
        type: 'upload',
        resource_type: resourceType,
        max_results: 500,
        ...(cursor ? { next_cursor: cursor } : {}),
      });
      all.push(...(page.resources || []));
      cursor = page.next_cursor;
    } while (cursor);

    const expired = selectExpired(all, now, days);
    summary.scanned += all.filter(isOurs).length;
    summary.expired += expired.length;
    summary.bytes += expired.reduce((sum, r) => sum + (r.bytes || 0), 0);
    if (dryRun) continue;

    for (let i = 0; i < expired.length; i += 100) {
      const batch = expired.slice(i, i + 100).map((r) => r.public_id);
      const result = await cld.delete_resources(batch, { resource_type: resourceType, type: 'upload', invalidate: true });
      summary.deleted += Object.values(result.deleted || {}).filter((v) => v === 'deleted').length;
    }
  }
  return summary;
}

module.exports = { purgeStorage, selectExpired, RETENTION_DAYS };
