const crypto = require('crypto');

/**
 * Computes a stable quoted ETag from a JSON-serializable payload.
 */
function computeETag(payload) {
  const hash = crypto.createHash('sha1').update(JSON.stringify(payload)).digest('hex');
  return `"${hash}"`;
}

/**
 * Sends JSON with ETag + Cache-Control headers, returning 304 Not Modified
 * when the client's If-None-Match header matches.
 */
function sendWithETag(req, res, payload) {
  const etag = computeETag(payload);
  res.set('ETag', etag);
  res.set('Cache-Control', 'no-cache');

  const ifNoneMatch = req.headers['if-none-match'];
  if (ifNoneMatch && ifNoneMatch.replace(/^W\//, '') === etag) {
    return res.status(304).end();
  }
  return res.json(payload);
}

module.exports = { computeETag, sendWithETag };
