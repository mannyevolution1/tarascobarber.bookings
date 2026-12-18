import { mobilePrice } from "../src/pricing.js";
import type { ApiRequest, ApiResponse } from "./_lib/http.js";
import { getSupabaseAdmin, isSupabaseConfigured } from "./_lib/supabase.js";
import { DEFAULT_SERVICES, getActiveServices } from "./_lib/servicesCatalog.js";
import { verifyAdminRequest } from "./_lib/auth.js";

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "GET") {
    if (!isSupabaseConfigured()) {
      return res.status(200).json({ services: DEFAULT_SERVICES, source: "defaults" });
    }

    try {
      const supabase = getSupabaseAdmin();
      const services = await getActiveServices(supabase);
      return res.status(200).json({ services, source: "database" });
    } catch {
      return res.status(200).json({ services: DEFAULT_SERVICES, source: "defaults" });
    }
  }

  if (!isSupabaseConfigured()) {
    return res.status(503).json({
      error: "Supabase must be configured before updating live pricing.",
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
      if (!Array.isArray(body.services)) {
        return res.status(400).json({ error: "Services array is required." });
      }

      const defaultById = new Map(DEFAULT_SERVICES.map((s, idx) => [s.id, { s, idx }]));
      const rowsToUpsert = [];

      for (const item of body.services) {
        if (!item || typeof item !== "object") {
          return res.status(400).json({ error: "Invalid service entry." });
        }
        const entry = item as Record<string, unknown>;
        const id = typeof entry.id === "string" ? entry.id : "";
        const base = defaultById.get(id);
        if (!base) {
          return res.status(400).json({ error: `Unknown service id: ${id}` });
        }

        const priceComeToMe = Number(entry.priceComeToMe);
        const priceMobile = mobilePrice(priceComeToMe);
        const durationMin =
          entry.durationMin !== undefined ? Number(entry.durationMin) : base.s.durationMin;

        if (
          !Number.isFinite(priceComeToMe) ||
          !Number.isFinite(priceMobile) ||
          priceComeToMe < 0 ||
          priceMobile < 0 ||
          priceComeToMe > 10000 ||
          priceMobile > 10000 ||
          !Number.isInteger(durationMin) ||
          durationMin < 15 ||
          durationMin > 240
        ) {
          return res.status(400).json({
            error: `Invalid pricing or duration values for ${base.s.name}.`,
          });
        }

        rowsToUpsert.push({
          id: base.s.id,
          name: base.s.name,
          duration: `${durationMin} min`,
          duration_min: durationMin,
          price_come_to_me: Math.round(priceComeToMe * 100) / 100,
          price_mobile: Math.round(priceMobile * 100) / 100,
          sort_order: base.idx,
          updated_at: new Date().toISOString(),
        });
      }

      if (rowsToUpsert.length !== DEFAULT_SERVICES.length) {
        return res.status(400).json({ error: "Complete service catalog is required." });
      }

      const { error } = await supabase
        .from("services_pricing")
        .upsert(rowsToUpsert, { onConflict: "id" });

      if (error) {
        console.error("[services] Upsert error:", error);
        return res.status(500).json({ error: "Failed to save service pricing to database." });
      }

      const updated = await getActiveServices(supabase);
      return res.status(200).json({ success: true, services: updated });
    } catch (err) {
      console.error("[services] PUT error:", err);
      return res.status(500).json({ error: "Failed to update service pricing." });
    }
  }

  if (req.method === "DELETE") {
    try {
      const { error } = await supabase
        .from("services_pricing")
        .delete()
        .neq("id", "__none__");

      if (error) {
        console.error("[services] Reset error:", error);
        return res.status(500).json({ error: "Failed to reset pricing in database." });
      }

      return res.status(200).json({ success: true, services: DEFAULT_SERVICES });
    } catch (err) {
      console.error("[services] DELETE error:", err);
      return res.status(500).json({ error: "Failed to reset service pricing." });
    }
  }

  res.setHeader("Allow", "GET, PUT, DELETE");
  return res.status(405).json({ error: `Method ${req.method} not allowed.` });
}
