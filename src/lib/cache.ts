type Entry<T> = { value: T; expiresAt: number };

const store = new Map<string, Entry<unknown>>();

/** Monotonic clock — safe during Next.js prerender (unlike Date.now()). */
function nowMs() {
  return performance.now();
}

export function cacheGet<T>(key: string): T | undefined {
  const hit = store.get(key);
  if (!hit) return undefined;
  if (nowMs() > hit.expiresAt) {
    store.delete(key);
    return undefined;
  }
  return hit.value as T;
}

export function cacheSet<T>(key: string, value: T, ttlMs: number) {
  store.set(key, { value, expiresAt: nowMs() + ttlMs });
}

export function cacheDelete(key: string) {
  store.delete(key);
}
