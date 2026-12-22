/** Süreç içi kısa ömürlü önbellek. Aynı anda gelen istekler tek sorguyu paylaşır (thundering herd önlenir). */
const store = new Map<string, { until: number; value: Promise<unknown> }>();

export function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = store.get(key);
  if (hit && hit.until > Date.now()) return hit.value as Promise<T>;
  const value = load();
  store.set(key, { until: Date.now() + ttlMs, value });
  value.catch(() => store.delete(key));
  if (store.size > 500) for (const [k, v] of store) if (v.until < Date.now()) store.delete(k);
  return value;
}
/** Komut başarıyla bitince o etkinliğin önbelleği düşer; düzenleyen kişi değişikliği hemen görür. */
export const invalidate = (prefix: string) => { for (const k of store.keys()) if (k.startsWith(prefix)) store.delete(k); };
