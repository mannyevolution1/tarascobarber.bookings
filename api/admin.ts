import type { ApiRequest, ApiResponse } from "./_lib/http.js";
import {
  getSupabaseAdmin,
  isSupabaseConfigured,
  classifySupabaseError,
  formatSupabaseError,
} from "./_lib/supabase.js";
import {
  getAdminAuthStatus,
  verifyAdminPassword,
  claimInitialAdminPassword,
  createAdminSession,
  verifyAdminRequest,
  revokeAdminSession,
  hasEnvAdminPassword,
} from "./_lib/auth.js";
import { isResendConfigured } from "./_lib/emails.js";
import { getClientIp, hashClientIp, checkMemoryRateLimit } from "./_lib/rateLimit.js";

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader("Cache-Control", "no-store");

  if (!isSupabaseConfigured()) {
    return res.status(200).json({
      supabaseConfigured: false,
      needsSetup: false,
      authenticated: false,
    });
  }

  let supabase;
  try {
    supabase = getSupabaseAdmin();
  } catch (err) {
    console.error("[admin] Supabase init error:", err);
    return res.status(503).json({
      error: "Database connection unavailable.",
    });
  }

  if (req.method === "GET") {
    try {
      const status = await getAdminAuthStatus(supabase);
      const authenticated = await verifyAdminRequest(req, supabase);
      const { error: schemaErr } = await supabase
        .from("bookings")
        .select("id, idempotency_key, scheduled_minutes, travel_buffer_snapshot")
        .limit(1);

      let schemaReady = true;
      let schemaIssue: string | undefined;
      if (schemaErr) {
        schemaReady = false;
        schemaIssue = classifySupabaseError(
          schemaErr,
          "Database schema check failed."
        ).message;
        console.error(`[admin] Schema check error: ${formatSupabaseError(schemaErr)}`);
      }

      return res.status(200).json({
        ...status,
        authenticated,
        schemaReady,
        schemaIssue,
        emailConfigured: isResendConfigured(),
        adminPasswordConfigured: hasEnvAdminPassword(),
      });
    } catch (err) {
      console.error(`[admin] GET status error: ${formatSupabaseError(err)}`);
      const mapped = classifySupabaseError(err, "Failed to check admin gateway status.");
      return res.status(mapped.status).json({ error: mapped.message });
    }
  }

  if (req.method === "POST") {
    try {
      const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<
        string,
        unknown
      >;
      const action = typeof body.action === "string" ? body.action : "login";

      if (action === "logout") {
        await revokeAdminSession(req, supabase);
        return res.status(200).json({ success: true });
      }

      const clientIp = getClientIp(req);
      const ipHash = hashClientIp(clientIp);
      const rate = checkMemoryRateLimit("admin-auth", ipHash, 10, 15 * 60 * 1000);
      if (!rate.allowed) {
        res.setHeader("Retry-After", String(rate.retryAfterSec));
        return res.status(429).json({
          error: "Too many authentication attempts. Please wait 15 minutes and try again.",
        });
      }

      const password = typeof body.password === "string" ? body.password : "";
      if (!password) {
        return res.status(400).json({ error: "Administrator passkey is required." });
      }

      if (action === "setup") {
        const setupResult = await claimInitialAdminPassword(supabase, password);
        if ("error" in setupResult) {
          return res.status(400).json({ error: setupResult.error });
        }
        const token = await createAdminSession(supabase);
        return res.status(201).json({ success: true, token });
      }

      const valid = await verifyAdminPassword(supabase, password);
      if (!valid) {
        return res.status(401).json({ error: "Invalid administrator passkey." });
      }

      const token = await createAdminSession(supabase);
      return res.status(200).json({ success: true, token });
    } catch (err) {
      console.error("[admin] POST auth error:", err);
      return res.status(500).json({ error: "Authentication service error." });
    }
  }

  if (req.method === "DELETE") {
    try {
      await revokeAdminSession(req, supabase);
      return res.status(200).json({ success: true });
    } catch (err) {
      console.error("[admin] DELETE logout error:", err);
      return res.status(500).json({ error: "Failed to terminate session." });
    }
  }

  res.setHeader("Allow", "GET, POST, DELETE");
  return res.status(405).json({ error: `Method ${req.method} not allowed.` });
}
