import { PublishedDisplaySnapshot } from '../types/signage';

const SNAPSHOT_STORAGE_PREFIX = 'lumisign_snapshot_v1_';
const MEDIA_CACHE_NAME = 'lumisign-media-v1';

export function saveSnapshotToLocalCache(screenId: string, snapshot: PublishedDisplaySnapshot) {
  try {
    localStorage.setItem(`${SNAPSHOT_STORAGE_PREFIX}${screenId}`, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSnapshotFromLocalCache(screenId: string): PublishedDisplaySnapshot | null {
  try {
    const raw = localStorage.getItem(`${SNAPSHOT_STORAGE_PREFIX}${screenId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && parsed.screenId) {
      return parsed as PublishedDisplaySnapshot;
    }
  } catch {
    // Ignore parse errors
  }
  return null;
}

export async function precacheMediaUrls(urls: string[]): Promise<boolean> {
  if (typeof window === 'undefined' || !('caches' in window)) return false;
  try {
    const cache = await window.caches.open(MEDIA_CACHE_NAME);
    const validUrls = urls.filter((u) => u.startsWith('/') || u.startsWith('http://') || u.startsWith('https://'));
    await Promise.all(
      validUrls.map(async (url) => {
        try {
          const existing = await cache.match(url);
          if (!existing) {
            const response = await fetch(url);
            if (response.ok) {
              await cache.put(url, response.clone());
            }
          }
        } catch {
          // Skip transient fetch errors for offline tolerance
        }
      })
    );
    return true;
  } catch {
    return false;
  }
}

export async function resolveCachedMediaUrl(url: string): Promise<string> {
  if (typeof window === 'undefined' || !('caches' in window)) return url;
  try {
    const cache = await window.caches.open(MEDIA_CACHE_NAME);
    const match = await cache.match(url);
    if (match) {
      const blob = await match.blob();
      return URL.createObjectURL(blob);
    }
  } catch {
    // Fallback to original URL
  }
  return url;
}
