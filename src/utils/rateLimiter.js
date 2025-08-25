"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.allowMessage = allowMessage;
const STORE = new Map(); // userId => timestamps
// allow max `limit` messages per windowMs
function allowMessage(userId, limit = 5, windowMs = 10000) {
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
//# sourceMappingURL=rateLimiter.js.map