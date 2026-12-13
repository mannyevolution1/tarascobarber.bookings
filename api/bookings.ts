import crypto from "crypto";
import type { ApiRequest, ApiResponse } from "./_lib/http.js";
import {
  getSupabaseAdmin,
  isSupabaseConfigured,
  formatSupabaseError,
  classifySupabaseError,
} from "./_lib/supabase.js";
import { getActiveServices } from "./_lib/servicesCatalog.js";
import {
  validateBookingPayload,
  isValidBookingId,
  isValidBookingStatus,
} from "./_lib/validation.js";
import {
  getClientIp,
  hashClientIp,
  checkMemoryRateLimit,
  checkDistributedBookingRateLimit,
} from "./_lib/rateLimit.js";
import { verifyAdminRequest } from "./_lib/auth.js";
import { availableTimes } from "./_lib/schedule.js";
import { sendBookingEmails, type SavedBookingRecord } from "./_lib/emails.js";

function mapRowToBooking(row: SavedBookingRecord) {
  return {
    id: row.id,
    experience: row.experience,
    serviceId: row.service_id,
    serviceName: row.service_name,
    date: row.booking_date,
    time: row.booking_time,
    fullName: row.full_name,
    phone: row.phone,
    email: row.email,
    notes: row.notes || undefined,
    address: row.address || undefined,
    city: row.city || undefined,
    zipCode: row.zip_code || undefined,
    createdAt: row.created_at,
    status: row.status,
    totalPrice: Number(row.total_price),
    travelFee: Number(row.travel_fee),
  };
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader("Cache-Control", "no-store");

  if (!isSupabaseConfigured()) {
    return res.status(503).json({
      error:
        "Booking database is not configured yet. Please set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your environment variables.",
    });
  }

  let supabase;
  try {
    supabase = getSupabaseAdmin();
  } catch (err) {
    console.error("[bookings] Supabase init error:", err);
    return res.status(503).json({
      error: "Unable to connect to the booking database.",
    });
  }

  // POST /api/bookings — Confirm a new appointment
  if (req.method === "POST") {
    try {
      const clientIp = getClientIp(req);
      const ipHash = hashClientIp(clientIp);

      const memRate = checkMemoryRateLimit("bookings-post", ipHash, 6, 10 * 60 * 1000);
      if (!memRate.allowed) {
        res.setHeader("Retry-After", String(memRate.retryAfterSec));
        return res.status(429).json({
          error: "Too many booking attempts. Please wait a few minutes before trying again.",
        });
      }

      const services = await getActiveServices(supabase);
      const validation = validateBookingPayload(req.body, services);
      if ("errors" in validation) {
        return res.status(400).json({
          error: validation.errors[0],
          errors: validation.errors,
        });
      }

      const input = validation.data;

      // Distributed Supabase rate-limit check across serverless instances
      const dbRate = await checkDistributedBookingRateLimit(supabase, ipHash, input.email);
      if (!dbRate.allowed) {
        res.setHeader("Retry-After", String(dbRate.retryAfterSec));
        return res.status(429).json({
          error: "Too many recent booking requests from your connection or email. Please try again later.",
        });
      }

      // Duplicate submission protection (idempotency key)
      if (input.idempotencyKey) {
        const { data: existingByKey, error: keyErr } = await supabase
          .from("bookings")
          .select("*")
          .eq("idempotency_key", input.idempotencyKey)
          .maybeSingle();

        if (keyErr) {
          console.error(`[bookings] Idempotency check error: ${formatSupabaseError(keyErr)}`);
          const mapped = classifySupabaseError(keyErr, "Failed to verify booking uniqueness.");
          return res.status(mapped.status).json({ error: mapped.message });
        }

        if (existingByKey) {
          return res.status(409).json({
            error: "This booking request has already been submitted.",
            duplicate: true,
          });
        }
      }

      // Duplicate submission protection (same customer email + date + time while active)
      const { data: existingCustomerSlot, error: dupErr } = await supabase
        .from("bookings")
        .select("id")
        .ilike("email", input.email)
        .eq("booking_date", input.date)
        .eq("booking_time", input.time)
        .in("status", ["pending", "approved"])
        .maybeSingle();

      if (dupErr) {
        console.error(`[bookings] Duplicate slot check error: ${formatSupabaseError(dupErr)}`);
        const mapped = classifySupabaseError(dupErr, "Failed to verify booking slot availability.");
        return res.status(mapped.status).json({ error: mapped.message });
      }

      if (existingCustomerSlot) {
        return res.status(409).json({
          error: "You already have an active booking request for this date and time slot.",
          duplicate: true,
        });
      }

      // Validate current Pacific time, shift boundaries and both travel legs.
      // PostgreSQL's exclusion constraint arbitrates competing writes atomically.
      if (!availableTimes(input.date, input.experience, input.service.durationMin, []).includes(input.time)) {
        return res.status(409).json({
          error: "That time no longer fits the schedule. Please choose a different time.",
          slotUnavailable: true,
        });
      }

      const bookingId = "BK-" + crypto.randomBytes(5).toString("hex").toUpperCase();

      const insertPayload = {
        id: bookingId,
        experience: input.experience,
        service_id: input.service.id,
        service_name: input.service.name,
        booking_date: input.date,
        booking_time: input.time,
        full_name: input.fullName,
        phone: input.phone,
        email: input.email,
        notes: input.notes,
        address: input.address,
        city: input.city,
        zip_code: input.zipCode,
        status: "approved" as const,
        duration_snapshot: input.service.durationMin,
        total_price: input.totalPrice,
        travel_fee: input.travelFee,
        idempotency_key: input.idempotencyKey,
        client_ip_hash: ipHash,
        barber_email_sent: false,
        customer_email_sent: false,
      };

      const { data: savedRow, error: insertError } = await supabase
        .from("bookings")
        .insert(insertPayload)
        .select("*")
        .single();

      if (insertError || !savedRow) {
        if (insertError?.code === "23P01" ||
            (insertError?.code === "23505" && insertError.message.includes("approved_slot"))) {
          return res.status(409).json({
            error: "That time is no longer available. Please choose another.",
            slotUnavailable: true,
          });
        }
        if (insertError?.code === "23505") {
          return res.status(409).json({
            error: "A duplicate booking request was detected for this date and time.",
            duplicate: true,
          });
        }
        console.error(`[bookings] Supabase insert failed: ${formatSupabaseError(insertError)}`);
        const mapped = classifySupabaseError(
          insertError,
          "Your booking could not be saved. Please try again."
        );
        return res.status(mapped.status).json({ error: mapped.message });
      }

      // Send transactional emails via Resend ONLY after the booking is safely stored
      // A mail outage must never turn a saved appointment into a failed submission.
      let emailResult = { barberEmailSent: false, customerEmailSent: false, warnings: [] as string[] };
      try {
        emailResult = await sendBookingEmails(savedRow as SavedBookingRecord, input.service.duration);
        if (emailResult.barberEmailSent || emailResult.customerEmailSent) {
          const { error } = await supabase.from("bookings").update({
            barber_email_sent: emailResult.barberEmailSent,
            customer_email_sent: emailResult.customerEmailSent,
          }).eq("id", bookingId);
          if (error) console.error("[bookings] Could not save email status", error.code);
        }
      } catch {
        console.error("[bookings] Email service unavailable after booking");
      }

      return res.status(201).json({
        success: true,
        booking: mapRowToBooking(savedRow as SavedBookingRecord),
        emailNotification: emailResult,
      });
    } catch (err) {
      console.error("[bookings] Unexpected POST error:", err);
      return res.status(500).json({
        error: "An unexpected server error occurred while submitting your booking.",
      });
    }
  }

  // GET /api/bookings — Admin-only listing of all bookings
  if (req.method === "GET") {
    try {
      const isAdmin = await verifyAdminRequest(req, supabase);
      if (!isAdmin) {
        return res.status(401).json({ error: "Unauthorized. Admin authentication required." });
      }

      const { data, error } = await supabase
        .from("bookings")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(250);

      if (error) {
        console.error("[bookings] Supabase GET error:", error);
        return res.status(500).json({ error: "Failed to load bookings from database." });
      }

      return res.status(200).json({
        bookings: data.map(row => ({
          ...mapRowToBooking(row as SavedBookingRecord),
          barberEmailSent: row.barber_email_sent,
          customerEmailSent: row.customer_email_sent,
        })),
      });
    } catch (err) {
      console.error("[bookings] Unexpected GET error:", err);
      return res.status(500).json({ error: "Failed to retrieve bookings." });
    }
  }

  // PATCH /api/bookings — Admin-only status update (pending / approved / declined)
  if (req.method === "PATCH") {
    try {
      const isAdmin = await verifyAdminRequest(req, supabase);
      if (!isAdmin) {
        return res.status(401).json({ error: "Unauthorized. Admin authentication required." });
      }

      const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<
        string,
        unknown
      >;
      const { id, status } = body;

      if (!isValidBookingId(id)) {
        return res.status(400).json({ error: "Invalid booking ID." });
      }
      if (!isValidBookingStatus(status)) {
        return res.status(400).json({ error: "Status must be 'pending', 'approved', or 'declined'." });
      }

      const { data: updated, error } = await supabase
        .from("bookings")
        .update({ status })
        .eq("id", id)
        .select("*")
        .maybeSingle();

      if (error) {
        if (error.code === "23505" || error.code === "23P01") {
          return res.status(409).json({
            error: "This appointment overlaps a confirmed service or its travel time.",
          });
        }
        console.error(`[bookings] Supabase PATCH error: ${formatSupabaseError(error)}`);
        return res.status(500).json({ error: "Failed to update booking status." });
      }

      if (!updated) {
        return res.status(404).json({ error: "Booking not found." });
      }

      return res.status(200).json({
        success: true,
        booking: mapRowToBooking(updated as SavedBookingRecord),
      });
    } catch (err) {
      console.error("[bookings] Unexpected PATCH error:", err);
      return res.status(500).json({ error: "Failed to update booking status." });
    }
  }

  res.setHeader("Allow", "GET, POST, PATCH");
  return res.status(405).json({ error: `Method ${req.method} not allowed.` });
}
