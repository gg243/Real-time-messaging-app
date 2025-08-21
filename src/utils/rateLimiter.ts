// src/utils/rateLimiter.ts
type Record = { timestamps: number[] };
const STORE = new Map<number, Record>(); // userId => timestamps

// allow max `limit` messages per windowMs
export function allowMessage(userId: number, limit = 5, windowMs = 10000) {
  const now = Date.now();
  const rec = STORE.get(userId) || { timestamps: [] };
  rec.timestamps = rec.timestamps.filter(ts => now - ts < windowMs);
  if (rec.timestamps.length >= limit) {
    STORE.set(userId, rec);
    return false;
  }
  rec.timestamps.push(now);
  STORE.set(userId, rec);
  return true;
}
