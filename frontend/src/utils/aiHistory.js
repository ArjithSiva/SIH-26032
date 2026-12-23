export const MAX_AI_THREADS = 40;

export function getAiHistoryKey(userId) {
  const safeId = String(userId || 'guest').trim() || 'guest';
  return `harvq-ai-history:${safeId}`;
}

function getStorage(storage) {
  if (storage) return storage;
  return typeof localStorage !== 'undefined' ? localStorage : null;
}

export function makeThreadId() {
  return `t-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function threadPreview(messages = []) {
  const firstUser = messages.find((m) => m?.role === 'user' && m?.text);
  const raw = String(firstUser?.text || messages[0]?.text || 'New conversation').trim();
  return raw.length > 80 ? `${raw.slice(0, 77)}...` : raw;
}

export function loadAiThreads(userId, storage) {
  const s = getStorage(storage);
  if (!s) return [];
  try {
    const raw = s.getItem(getAiHistoryKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((t) => t && t.id && Array.isArray(t.messages))
      : [];
  } catch {
    return [];
  }
}

export function saveAiThread(userId, thread, storage) {
  const s = getStorage(storage);
  if (!thread || !thread.id || !Array.isArray(thread.messages) || thread.messages.length === 0) {
    return loadAiThreads(userId, s);
  }
  const existing = loadAiThreads(userId, s).filter((t) => t.id !== thread.id);
  const normalized = {
    id: thread.id,
    title: thread.title || threadPreview(thread.messages),
    lang: thread.lang || 'en',
    updatedAt: thread.updatedAt || Date.now(),
    messages: thread.messages.map((m) => ({
      role: m.role,
      text: String(m.text || ''),
      ...(m.provider ? { provider: m.provider } : {}),
    })),
  };
  const next = [normalized, ...existing]
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    .slice(0, MAX_AI_THREADS);
  try {
    s?.setItem(getAiHistoryKey(userId), JSON.stringify(next));
  } catch {
    // Storage quota or blocked mode: fail quietly.
  }
  return next;
}

export function deleteAiThread(userId, threadId, storage) {
  const s = getStorage(storage);
  const next = loadAiThreads(userId, s).filter((t) => t.id !== threadId);
  try {
    s?.setItem(getAiHistoryKey(userId), JSON.stringify(next));
  } catch {
    // Ignore storage errors.
  }
  return next;
}

export function clearAiThreads(userId, storage) {
  const s = getStorage(storage);
  try {
    s?.removeItem(getAiHistoryKey(userId));
  } catch {
    // Ignore storage errors.
  }
  return [];
}
