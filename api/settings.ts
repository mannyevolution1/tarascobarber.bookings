import type { ApiRequest, ApiResponse } from "./_lib/http.js";
import { getSupabaseAdmin, isSupabaseConfigured, classifySupabaseError } from "./_lib/supabase.js";
import {
  DEFAULT_BUSINESS_SETTINGS,
  getActiveBusinessSettings,
  normalizeBusinessSettings,
  toPublicBusinessSettings,
} from "./_lib/settings.js";
import { verifyAdminRequest } from "./_lib/auth.js";
import { appendFinancialAuditLog } from "./_lib/customersAndLedger.js";

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "GET") {
    if (!isSupabaseConfigured()) {
      return res.status(200).json({
        settings: toPublicBusinessSettings(DEFAULT_BUSINESS_SETTINGS),
        source: "defaults",
      });
    }

    try {
      const supabase = getSupabaseAdmin();
      const isAdmin = await verifyAdminRequest(req, supabase);
      const settings = await getActiveBusinessSettings(supabase);

      return res.status(200).json({
        settings: isAdmin ? settings : toPublicBusinessSettings(settings),
        source: "database",
      });
    } catch {
      return res.status(200).json({
        settings: toPublicBusinessSettings(DEFAULT_BUSINESS_SETTINGS),
        source: "defaults",
      });
    }
  }

  if (!isSupabaseConfigured()) {
    return res.status(503).json({
      error: "Supabase must be configured before saving business settings.",
    });
  }

  const supabase = getSupabaseAdmin();
  const isAdmin = await verifyAdminRequest(req, supabase);
  if (!isAdmin) {
    return res.status(401).json({ error: "Unauthorized. Admin authentication required." });
  }

  if (req.method === "PUT") {
    try {
      const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<
        string,
        unknown
      >;
      const rawSettings = body.settings ?? body;
      const previous = await getActiveBusinessSettings(supabase);
      const normalized = normalizeBusinessSettings(rawSettings);

      const { error } = await supabase.from("business_settings").upsert(
        {
          id: "default",
          settings: normalized,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "id" }
      );

      if (error) {
        const mapped = classifySupabaseError(
          error,
          "Failed to save business settings. Ensure migration 002 has been applied."
        );
        return res.status(mapped.status).json({ error: mapped.message });
      }

      await appendFinancialAuditLog(supabase, {
        entityType: "business_settings",
        entityId: "default",
        actionType: "settings_updated",
        actor: "admin",
        previousValues: {
          weekdayStudioLocation: previous.weekdayStudioLocation,
          weekendStudioLocation: previous.weekendStudioLocation,
          mobileTravelBufferMin: previous.mobileTravelBufferMin,
        },
        newValues: {
          weekdayStudioLocation: normalized.weekdayStudioLocation,
          weekendStudioLocation: normalized.weekendStudioLocation,
          mobileTravelBufferMin: normalized.mobileTravelBufferMin,
        },
        note: "Updated business locations, hours, and availability settings.",
      });

      return res.status(200).json({
        success: true,
        settings: normalized,
      });
    } catch (err) {
      console.error("[settings] PUT error:", err);
      return res.status(500).json({ error: "Failed to save business settings." });
    }
  }

  res.setHeader("Allow", "GET, PUT");
  return res.status(405).json({ error: `Method ${req.method} not allowed.` });
}
