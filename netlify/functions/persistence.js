import crypto from 'crypto';
import { connectLambda, getStore } from '@netlify/blobs';
import { checkRateLimit, logDiagnostic } from './security.js';

const STORE_NAME = 'portfolio-contact-security';
const MAX_DAILY_EMAILS = 100;

const inMemoryDailyQuota = new Map();

function getSecurityBlobStore(event) {
  if (!event || !event.blobs) {
    return null;
  }
  try {
    connectLambda(event);
    return getStore({ name: STORE_NAME, consistency: 'strong' });
  } catch {
    return null;
  }
}

export function hashReplayToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

/**
 * Checks/claims a verified ALTCHA replay key in Netlify Blobs (when available)
 * using atomic `onlyIfNew` writes across warm/cold containers.
 * Returns `false` if already claimed (replay), `true` if newly claimed or storage unavailable.
 */
export async function persistReplayClaim(event, token, ttlMs = 10 * 60 * 1000) {
  const store = getSecurityBlobStore(event);
  if (!store) return true;

  const key = `replay/${hashReplayToken(token)}`;
  const expiresAt = Date.now() + ttlMs;

  try {
    const res = await store.setJSON(key, { expiresAt }, { onlyIfNew: true });
    if (res.modified) {
      return true;
    }

    // Check if an expired legacy record exists at the same key before rejecting
    const existing = await store.getWithMetadata(key, { type: 'json' });
    if (existing && existing.data && typeof existing.data.expiresAt === 'number' && existing.data.expiresAt < Date.now()) {
      const overwritten = await store.setJSON(key, { expiresAt }, { onlyIfMatch: existing.etag });
      return Boolean(overwritten.modified);
    }

    return false;
  } catch (err) {
    logDiagnostic('BLOB_REPLAY_WARN', { reason: err.message });
    return true;
  }
}

/**
 * Checks whether a replay key has already been persisted in Netlify Blobs
 * prior to spending signature-verification compute.
 */
export async function isReplayPersisted(event, token) {
  const store = getSecurityBlobStore(event);
  if (!store) return false;

  const key = `replay/${hashReplayToken(token)}`;
  try {
    const record = await store.get(key, { type: 'json' });
    if (record && typeof record.expiresAt === 'number') {
      return record.expiresAt >= Date.now();
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Persistent rate limiter combining fast in-memory checks with Netlify Blobs
 * cross-container enforcement when running inside Netlify production/previews.
 */
export async function checkPersistentRateLimit(event, key, maxRequests, windowMs) {
  const local = checkRateLimit(key, maxRequests, windowMs);
  if (!local.allowed) {
    return local;
  }

  const store = getSecurityBlobStore(event);
  if (!store) return local;

  const blobKey = `ratelimit/${hashReplayToken(key)}`;
  const now = Date.now();

  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      const current = await store.getWithMetadata(blobKey, { type: 'json' });
      if (!current || !current.data || now > current.data.resetTime) {
        const write = current
          ? await store.setJSON(blobKey, { count: 1, resetTime: now + windowMs }, { onlyIfMatch: current.etag })
          : await store.setJSON(blobKey, { count: 1, resetTime: now + windowMs }, { onlyIfNew: true });
        if (write.modified) {
          return { allowed: true, remaining: maxRequests - 1, resetTime: now + windowMs };
        }
        continue;
      }

      if (current.data.count >= maxRequests) {
        return { allowed: false, remaining: 0, resetTime: current.data.resetTime };
      }

      const nextCount = current.data.count + 1;
      const write = await store.setJSON(
        blobKey,
        { count: nextCount, resetTime: current.data.resetTime },
        { onlyIfMatch: current.etag }
      );
      if (write.modified) {
        return { allowed: true, remaining: maxRequests - nextCount, resetTime: current.data.resetTime };
      }
    }
  } catch (err) {
    logDiagnostic('BLOB_RATELIMIT_WARN', { reason: err.message });
  }

  return local;
}

/**
 * Global UTC-day outbound email cap preventing compromised/distributed flooding
 * from exhausting Gmail SMTP daily quotas.
 */
export async function checkAndIncrementDailyQuota(event, maxDaily = MAX_DAILY_EMAILS, dayKeyOverride = null) {
  const dayKey = dayKeyOverride || new Date().toISOString().slice(0, 10);
  const store = getSecurityBlobStore(event);

  if (store) {
    const blobKey = `daily-email/${dayKey}`;
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        const current = await store.getWithMetadata(blobKey, { type: 'json' });
        if (!current || !current.data) {
          const write = await store.setJSON(blobKey, { count: 1 }, { onlyIfNew: true });
          if (write.modified) return { allowed: true, count: 1 };
          continue;
        }
        if (current.data.count >= maxDaily) {
          return { allowed: false, count: current.data.count };
        }
        const nextCount = current.data.count + 1;
        const write = await store.setJSON(blobKey, { count: nextCount }, { onlyIfMatch: current.etag });
        if (write.modified) return { allowed: true, count: nextCount };
      }
    } catch (err) {
      logDiagnostic('BLOB_QUOTA_WARN', { reason: err.message });
    }
  }

  // In-memory UTC day fallback
  for (const existingDay of inMemoryDailyQuota.keys()) {
    if (existingDay !== dayKey) inMemoryDailyQuota.delete(existingDay);
  }
  const currentCount = inMemoryDailyQuota.get(dayKey) || 0;
  if (currentCount >= maxDaily) {
    return { allowed: false, count: currentCount };
  }
  inMemoryDailyQuota.set(dayKey, currentCount + 1);
  return { allowed: true, count: currentCount + 1 };
}
