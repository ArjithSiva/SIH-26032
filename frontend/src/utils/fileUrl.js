import { API_BASE_URL } from '../api/api.js';

const FILE_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, '');

/**
 * Resolves uploaded file references cleanly across both cloud storage
 * (full https:// Cloudinary URLs) and local disk fallback (/uploads/... or
 * legacy relative paths like complaint-attachments/foo.jpg).
 */
export function resolveFileUrl(pathOrUrl) {
  if (!pathOrUrl) return '';
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  if (pathOrUrl.startsWith('/uploads/')) return `${FILE_ORIGIN}${pathOrUrl}`;
  if (pathOrUrl.startsWith('/')) return `${FILE_ORIGIN}${pathOrUrl}`;
  return `${FILE_ORIGIN}/uploads/${pathOrUrl}`;
}
