import crypto from "crypto";
import type { IncomingMessage } from "http";
import type { SupabaseClient } from "@supabase/supabase-js";

const ADMIN_PASSWORD_KEY = "admin_password_hash";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

function sha256(value: string): Buffer {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token, "utf8").digest("hex");
}

function hashPasswordScrypt(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString("hex");
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) return reject(err);
      resolve(`scrypt:${salt}:${derivedKey.toString("hex")}`);
    });
  });
}

function verifyPasswordScrypt(password: string, stored: string): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const parts = stored.split(":");
    if (parts.length !== 3 || parts[0] !== "scrypt") {
      return resolve(false);
    }
    const [, salt, keyHex] = parts;
    const expected = Buffer.from(keyHex, "hex");
    crypto.scrypt(password, salt, expected.length, (err, derivedKey) => {
      if (err) return reject(err);
      if (derivedKey.length !== expected.length) return resolve(false);
      resolve(crypto.timingSafeEqual(derivedKey, expected));
    });
  });
}

export function hasEnvAdminPassword(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim().length > 0);
}

export async function getAdminAuthStatus(supabase: SupabaseClient | null): Promise<{
  supabaseConfigured: boolean;
  needsSetup: boolean;
}> {
  if (!supabase) {
    return { supabaseConfigured: false, needsSetup: false };
  }

  if (hasEnvAdminPassword()) {
    return { supabaseConfigured: true, needsSetup: false };
  }

  const { data, error } = await supabase
    .from("admin_config")
    .select("key")
    .eq("key", ADMIN_PASSWORD_KEY)
    .maybeSingle();

  if (error) {
    throw new Error("Failed to check admin configuration in Supabase.");
  }

  return {
    supabaseConfigured: true,
    needsSetup: !data,
  };
}

export async function verifyAdminPassword(
  supabase: SupabaseClient,
  candidate: string
): Promise<boolean> {
  const envPass = process.env.ADMIN_PASSWORD?.trim();
  if (envPass) {
    const a = sha256(candidate);
    const b = sha256(envPass);
    return crypto.timingSafeEqual(a, b);
  }

  const { data, error } = await supabase
    .from("admin_config")
    .select("value")
    .eq("key", ADMIN_PASSWORD_KEY)
    .maybeSingle();

  if (error || !data?.value) {
    return false;
  }

  return verifyPasswordScrypt(candidate, data.value);
}

export async function claimInitialAdminPassword(
  supabase: SupabaseClient,
  newPassword: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (hasEnvAdminPassword()) {
    return { ok: false, error: "Administrator passkey is already configured via environment variables." };
  }

  if (newPassword.trim().length < 8) {
    return { ok: false, error: "Passkey must be at least 8 characters long." };
  }

  const hashed = await hashPasswordScrypt(newPassword);

  const { error } = await supabase
    .from("admin_config")
    .insert({
      key: ADMIN_PASSWORD_KEY,
      value: hashed,
    });

  if (error) {
    // Unique constraint (23505) means already claimed
    if (error.code === "23505") {
      return { ok: false, error: "Administrator passkey has already been configured." };
    }
    throw new Error("Failed to save administrator passkey.");
  }

  return { ok: true };
}

export async function createAdminSession(supabase: SupabaseClient): Promise<string> {
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

  // Prune expired sessions opportunistically
  await supabase
    .from("admin_sessions")
    .delete()
    .lt("expires_at", new Date().toISOString());

  const { error } = await supabase.from("admin_sessions").insert({
    token_hash: tokenHash,
    expires_at: expiresAt,
  });

  if (error) {
    throw new Error("Failed to persist admin session.");
  }

  return token;
}

export function extractBearerToken(req: IncomingMessage): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== "string") return null;
  const match = header.match(/^Bearer\s+([a-f0-9]{64})$/i);
  return match ? match[1] : null;
}

export async function verifyAdminRequest(
  req: IncomingMessage,
  supabase: SupabaseClient
): Promise<boolean> {
  const token = extractBearerToken(req);
  if (!token) return false;

  const tokenHash = hashToken(token);
  const { data, error } = await supabase
    .from("admin_sessions")
    .select("token_hash, expires_at")
    .eq("token_hash", tokenHash)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();

  if (error || !data) {
    return false;
  }

  return true;
}

export async function revokeAdminSession(
  req: IncomingMessage,
  supabase: SupabaseClient
): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) return;

  const tokenHash = hashToken(token);
  await supabase.from("admin_sessions").delete().eq("token_hash", tokenHash);
}
