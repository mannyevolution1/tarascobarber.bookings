import { getActiveBusinessSettings } from "./_lib/settings.js";
import type { ApiRequest, ApiResponse } from "./_lib/http.js";
import { getSupabaseAdmin } from "./_lib/supabase.js";
import { getActiveServices } from "./_lib/servicesCatalog.js";
import { availableTimes, validDay } from "./_lib/schedule.js";
import { getClientIp, checkMemoryRateLimit } from "./_lib/rateLimit.js";

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return res.status(405).json({ error: "Use GET." });
  if (!checkMemoryRateLimit("times", getClientIp(req), 60, 60000).allowed) {
    return res.status(429).json({ error: "Please wait a minute and try again." });
  }
  const { date, experience, serviceId } = req.query ?? {};
  if (typeof date !== "string" || !validDay(date) || typeof serviceId !== "string" ||
      (experience !== "studio" && experience !== "mobile")) {
    return res.status(400).json({ error: "Choose a service and a date within the next year." });
  }
  try {
    const db = getSupabaseAdmin();
    const [services, settings] = await Promise.all([getActiveServices(db), getActiveBusinessSettings(db)]);
    const service = services.find(s => s.id === serviceId);
    if (!service) return res.status(400).json({ error: "Choose another service." });
    const { data, error } = await db.from("bookings")
      .select("booking_time,experience,scheduled_minutes,travel_buffer_snapshot")
      .eq("booking_date", date).in("status", ["pending", "approved", "completed"]);
    if (error || !data) throw new Error("Schedule unavailable");
    return res.status(200).json({ times: availableTimes(date, experience, service.durationMin, data, new Date(), settings) });
  } catch {
    return res.status(503).json({ error: "Unable to check the schedule. Please try again." });
  }
}
