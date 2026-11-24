export const GALLERY_KEY = 'qianli-photo-gallery';
export const GALLERY_LIMIT = 24;

function defaultStorage() {
  try { return globalThis.localStorage; } catch (error) { return null; }
}

export function loadGallery(storage = defaultStorage()) {
  if (!storage) return [];
  try {
    const raw = storage.getItem(GALLERY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(entry => entry && typeof entry.thumb === 'string') : [];
  } catch (error) {
    return [];
  }
}

export function addGalleryEntry(entry, storage = defaultStorage(), limit = GALLERY_LIMIT) {
  if (!entry || typeof entry.thumb !== 'string' || !entry.thumb) throw new TypeError('取景册需要有效的缩略图');
  const list = loadGallery(storage);
  list.unshift({id: entry.id ?? `photo-${Date.now()}`, title: entry.title ?? '千里江山', date: entry.date ?? new Date().toISOString(), thumb: entry.thumb});
  const trimmed = list.slice(0, Math.max(1, limit));
  if (storage) {
    try { storage.setItem(GALLERY_KEY, JSON.stringify(trimmed)); } catch (error) { /* 空间不足时只保留内存列表 */ }
  }
  return trimmed;
}

export function removeGalleryEntry(id, storage = defaultStorage()) {
  const list = loadGallery(storage).filter(entry => entry.id !== id);
  if (storage) {
    try { storage.setItem(GALLERY_KEY, JSON.stringify(list)); } catch (error) { /* 本地存储不可用 */ }
  }
  return list;
}

export function clearGallery(storage = defaultStorage()) {
  if (storage) {
    try { storage.removeItem(GALLERY_KEY); } catch (error) { /* 本地存储不可用 */ }
  }
  return [];
}

export const VISITED_KEY = 'qianli-viewpoints-visited';

export function loadVisited(storage = defaultStorage()) {
  if (!storage) return [];
  try {
    const raw = storage.getItem(VISITED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(id => typeof id === 'string') : [];
  } catch (error) {
    return [];
  }
}

export function addVisited(id, storage = defaultStorage()) {
  if (typeof id !== 'string' || !id) throw new TypeError('取景点 id 必须是非空字符串');
  const list = loadVisited(storage);
  if (!list.includes(id)) list.push(id);
  if (storage) {
    try { storage.setItem(VISITED_KEY, JSON.stringify(list)); } catch (error) { /* 本地存储不可用 */ }
  }
  return list;
}


