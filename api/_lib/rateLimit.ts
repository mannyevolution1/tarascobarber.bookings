import crypto from "crypto";
import type { IncomingMessage } from "http";
import type { SupabaseClient } from "@supabase/supabase-js";

interface RateBucket {
  timestamps: number[];
}

const memoryBuckets = new Map<string, RateBucket>();

export function getClientIp(req: IncomingMessage): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded.length > 0) {
    return forwarded[0].split(",")[0].trim();
  }
  const realIp = req.headers["x-real-ip"];
  if (typeof realIp === "string" && realIp.trim()) {
    return realIp.trim();
  }
  return req.socket?.remoteAddress || "unknown";
}

export function hashClientIp(ip: string): string {
  return crypto.createHash("sha256").update(`tarasco-rl:${ip}`).digest("hex").slice(0, 32);
}

export function checkMemoryRateLimit(
  namespace: string,
  identifier: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const key = `${namespace}:${identifier}`;
  const cutoff = now - windowMs;

  // Periodic cleanup if map grows
  if (memoryBuckets.size > 1000) {
    for (const [k, bucket] of memoryBuckets.entries()) {
      const fresh = bucket.timestamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) {
        memoryBuckets.delete(k);
      } else {
        bucket.timestamps = fresh;
      }
    }
  }

  const existing = memoryBuckets.get(key)?.timestamps ?? [];
  const valid = existing.filter((ts) => ts > cutoff);

  if (valid.length >= maxRequests) {
    const oldest = valid[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    memoryBuckets.set(key, { timestamps: valid });
    return { allowed: false, retryAfterSec };
  }

  valid.push(now);
  memoryBuckets.set(key, { timestamps: valid });
  return { allowed: true, retryAfterSec: 0 };
}

export async function checkDistributedBookingRateLimit(
  supabase: SupabaseClient,
  ipHash: string,
  email: string
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  const windowMinutes = 15;
  const maxPerIp = 5;
  const maxPerEmail = 4;
  const sinceIso = new Date(Date.now() - windowMinutes * 60 * 1000).toISOString();

  const [ipRes, emailRes] = await Promise.all([
    supabase
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .eq("client_ip_hash", ipHash)
      .gte("created_at", sinceIso),
    supabase
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .ilike("email", email)
      .gte("created_at", sinceIso),
  ]);

  if ((ipRes.count ?? 0) >= maxPerIp || (emailRes.count ?? 0) >= maxPerEmail) {
    return { allowed: false, retryAfterSec: windowMinutes * 60 };
  }

  return { allowed: true, retryAfterSec: 0 };
}
