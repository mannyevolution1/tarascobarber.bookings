import { withTip } from "../../src/pricing.js";
import crypto from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ApiRequest, ApiResponse } from "./http.js";
import {
  getSupabaseAdmin,
  readHistory,
  isSupabaseConfigured,
  formatSupabaseError,
  classifySupabaseError,
} from "./supabase.js";
import { getActiveServices, ServiceRecord } from "./servicesCatalog.js";
import {
  validateBookingPayload,
  isValidBookingId,
  isValidBookingStatus,
} from "./validation.js";
import {
  validDay,
  getCandidateSlotsForDate,
  evaluateSlotAvailability,
  ExistingSlotBooking,
  parseTimeToMinutes,
  fitsBusinessHours,
  isDateBlockedBySettings,
} from "./schedule.js";
import {
  getActiveBusinessSettings,
  resolveAppointmentLocation,
} from "./settings.js";
import {
  upsertCustomerFromBooking,
  createInitialTransactionForBooking,
  appendFinancialAuditLog,
} from "./customersAndLedger.js";
import {
  getClientIp,
  hashClientIp,
  checkMemoryRateLimit,
  checkDistributedBookingRateLimit,
} from "./rateLimit.js";
import { verifyAdminRequest } from "./auth.js";
import { sendBookingEmails, SavedBookingRecord, EmailSender } from "./emails.js";

export interface BookingsDeps {
  supabase?: SupabaseClient;
  emailSender?: EmailSender;
  now?: () => Date;
  bypassRateLimit?: boolean;
  verifyAdmin?: (req: ApiRequest, supabase: SupabaseClient) => Promise<boolean>;
}

export function mapRowToBooking(row: SavedBookingRecord) {
  const resolved = resolveAppointmentLocation({
    dateIso: row.booking_date,
    experience: row.experience,
    address: row.address,
    city: row.city,
    zipCode: row.zip_code,
  });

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
    privateNotes: row.private_notes || undefined,
    address: row.address || undefined,
    city: row.city || undefined,
    zipCode: row.zip_code || undefined,
    serviceLocation: row.service_location || resolved.serviceLocation,
    serviceCity: row.service_city || resolved.serviceCity,
    customerId: row.customer_id || undefined,
    rescheduledFrom: row.rescheduled_from || undefined,
    createdAt: row.created_at,
    status: row.status,
    barberEmailSent: row.barber_email_sent,
    customerEmailSent: row.customer_email_sent,
    totalPrice: withTip(Number(row.total_price), Number(row.requested_tip ?? 0)),
    tipAmount: Number(row.requested_tip ?? 0),
    travelFee: Number(row.travel_fee),
  };
}

export async function handleBookingsRequest(
  req: ApiRequest,
  res: ApiResponse,
  deps: BookingsDeps = {}
) {
  res.setHeader("Cache-Control", "no-store");

  let supabase: SupabaseClient;
  if (deps.supabase) {
    supabase = deps.supabase;
  } else {
    if (!isSupabaseConfigured()) {
      return res.status(503).json({
        error:
          "Booking database is not configured yet. Please set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your environment variables.",
      });
    }
    try {
      supabase = getSupabaseAdmin();
    } catch (err) {
      console.error("[bookings] Supabase init error:", err);
      return res.status(503).json({
        error: "Unable to connect to the booking database.",
      });
    }
  }

  const nowDate = deps.now ? deps.now() : new Date();
  const checkAdmin = deps.verifyAdmin ?? verifyAdminRequest;

  // POST /api/bookings — Create and automatically approve a valid non-overlapping booking
  if (req.method === "POST") {
    try {
      const clientIp = getClientIp(req);
      const ipHash = hashClientIp(clientIp);

      if (!deps.bypassRateLimit) {
        const memRate = checkMemoryRateLimit("bookings-post", ipHash, 6, 10 * 60 * 1000);
        if (!memRate.allowed) {
          res.setHeader("Retry-After", String(memRate.retryAfterSec));
          return res.status(429).json({
            error: "Too many booking attempts. Please wait a few minutes before trying again.",
          });
        }
      }

      const [services, settings] = await Promise.all([
        getActiveServices(supabase),
        getActiveBusinessSettings(supabase),
      ]);

      const validation = validateBookingPayload(req.body, services, nowDate, settings);
      if ("errors" in validation) {
        return res.status(400).json({
          error: validation.errors[0],
          errors: validation.errors,
        });
      }

      const input = validation.data;

      if (!deps.bypassRateLimit) {
        const dbRate = await checkDistributedBookingRateLimit(supabase, ipHash, input.email);
        if (!dbRate.allowed) {
          res.setHeader("Retry-After", String(dbRate.retryAfterSec));
          return res.status(429).json({
            error:
              "Too many recent booking requests from your connection or email. Please try again later.",
          });
        }
      }

      // Duplicate submission protection (idempotency key)
      if (input.idempotencyKey) {
        const { data: existingByKey, error: keyErr } = await supabase
          .from("bookings")
          .select("id")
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
          error: "You already have an active booking for this date and time slot.",
          duplicate: true,
        });
      }

      // Fetch active/completed bookings for the requested date to enforce duration & travel buffers
      const { data: dayBookings, error: dayErr } = await supabase
        .from("bookings")
        .select("id, experience, service_id, booking_date, booking_time, status, scheduled_minutes, travel_buffer_snapshot")
        .eq("booking_date", input.date)
        .in("status", ["pending", "approved", "completed"]);

      if (dayErr) {
        console.error(`[bookings] Slot overlap check error: ${formatSupabaseError(dayErr)}`);
        const mapped = classifySupabaseError(dayErr, "Failed to verify slot availability.");
        return res.status(mapped.status).json({ error: mapped.message });
      }

      const slotCheck = evaluateSlotAvailability({
        dateIso: input.date,
        timeStr: input.time,
        experience: input.experience,
        durationMin: input.service.durationMin,
        existingBookings: (dayBookings ?? []) as ExistingSlotBooking[],
        services,
        settings,
        now: nowDate,
      });

      if (!slotCheck.available) {
        return res.status(409).json({
          error:
            slotCheck.reason ||
            "This time slot conflicts with an existing appointment. Please choose another time.",
          slotUnavailable: true,
        });
      }

      const bookingId = "BK-" + crypto.randomBytes(5).toString("hex").toUpperCase();
      const resolvedLocation = resolveAppointmentLocation({
        dateIso: input.date,
        experience: input.experience,
        settings,
        address: input.address,
        city: input.city,
        zipCode: input.zipCode,
      });

      // Auto-create/link customer record (tolerant if migration 002 not yet applied)
      const customerId = await upsertCustomerFromBooking(supabase, {
        fullName: input.fullName,
        phone: input.phone,
        email: input.email,
      });

      const insertPayload = {
        id: bookingId,
        experience: input.experience,
        service_id: input.service.id,
        duration_snapshot: input.service.durationMin,
        travel_buffer_snapshot: input.experience === "mobile" ? settings.mobileTravelBufferMin : 0,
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
        total_price: input.totalPrice,
        travel_fee: input.travelFee,
        requested_tip: input.tipAmount,
        idempotency_key: input.idempotencyKey,
        client_ip_hash: ipHash,
        barber_email_sent: false,
        customer_email_sent: false,

        service_location: resolvedLocation.serviceLocation,
        service_city: resolvedLocation.serviceCity,
        customer_id: customerId,
      };

      const { data: savedRow, error: insertError } = await supabase
        .from("bookings")
        .insert(insertPayload)
        .select("*")
        .single();

      if (insertError || !savedRow) {
        if (insertError?.code === "23505" || insertError?.code === "23P01") {
          return res.status(409).json({
            error: "A duplicate or conflicting booking was detected for this date and time.",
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

      const savedRecord = {
        ...(savedRow as SavedBookingRecord),
        service_location:
          (savedRow as SavedBookingRecord).service_location ??
          resolvedLocation.serviceLocation,
        service_city:
          (savedRow as SavedBookingRecord).service_city ??
          resolvedLocation.serviceCity,
      };

      // Create initial unpaid transaction ledger entry (graceful if migration 002 not yet applied)
      await createInitialTransactionForBooking(supabase, {
        bookingId,
        customerId,
        customerName: input.fullName,
        customerEmail: input.email,
        customerPhone: input.phone,
        appointmentDate: input.date,
        appointmentTime: input.time,
        serviceId: input.service.id,
        serviceName: input.service.name,
        experience: input.experience,
        serviceLocation: resolvedLocation.serviceLocation,
        serviceCity: resolvedLocation.serviceCity,
        totalPrice: input.totalPrice,
        travelFee: input.travelFee,
        tipAmount: input.tipAmount,
      });

      // Send transactional emails via Resend ONLY after the booking is safely stored
      const emailResult = await sendBookingEmails(
        savedRecord,
        input.service.duration,
        deps.emailSender,
        settings
      );

      if (emailResult.barberEmailSent || emailResult.customerEmailSent) {
        const { error: flagsError } = await supabase
          .from("bookings")
          .update({
            barber_email_sent: emailResult.barberEmailSent,
            customer_email_sent: emailResult.customerEmailSent,
          })
          .eq("id", bookingId);
        if (flagsError) console.error("Failed to record notification status", flagsError.code);
        savedRecord.barber_email_sent = emailResult.barberEmailSent;
        savedRecord.customer_email_sent = emailResult.customerEmailSent;
      }

      return res.status(201).json({
        success: true,
        booking: mapRowToBooking(savedRecord),
        emailNotification: emailResult,
      });
    } catch (err) {
      console.error("[bookings] Unexpected POST error:", err);
      return res.status(500).json({
        error: "An unexpected server error occurred while submitting your booking.",
      });
    }
  }

  // GET /api/bookings — Either public non-PII slot availability OR admin-only full listing
  if (req.method === "GET") {
    const query = req.query ?? {};
    const availabilityParam = Array.isArray(query.availability)
      ? query.availability[0]
      : query.availability;

    if (availabilityParam === "1" || availabilityParam === "true") {
      try {
        if (!deps.bypassRateLimit && !checkMemoryRateLimit("times", getClientIp(req), 60, 60000).allowed) {
          return res.status(429).json({ error: "Please wait a minute and try again." });
        }
        const rawDate = Array.isArray(query.date) ? query.date[0] : query.date;
        const date = typeof rawDate === "string" ? rawDate.trim() : "";
        if (!validDay(date, nowDate)) {
          return res.status(400).json({ error: "Valid date (YYYY-MM-DD) is required." });
        }

        const rawExp = Array.isArray(query.experience) ? query.experience[0] : query.experience;
        const experience: "studio" | "mobile" = rawExp === "mobile" ? "mobile" : "studio";

        const rawSvc = Array.isArray(query.serviceId) ? query.serviceId[0] : query.serviceId;
        const rawExcludeId = Array.isArray(query.excludeId)
          ? query.excludeId[0]
          : query.excludeId;

        const [services, settings] = await Promise.all([
          getActiveServices(supabase),
          getActiveBusinessSettings(supabase),
        ]);
        const svc = services.find((s) => s.id === rawSvc);
        if (!svc || (rawExp !== "mobile" && rawExp !== "studio")) {
          return res.status(400).json({ error: "Select a valid service and location." });
        }
        const durationMin = svc.durationMin;

        const { data: dayBookings, error } = await supabase
          .from("bookings")
          .select("id, experience, service_id, booking_date, booking_time, status, scheduled_minutes, travel_buffer_snapshot")
          .eq("booking_date", date)
          .in("status", ["pending", "approved", "completed"]);

        if (error) {
          console.error(`[bookings] Availability check error: ${formatSupabaseError(error)}`);
          const mapped = classifySupabaseError(error, "Failed to check slot availability.");
          return res.status(mapped.status).json({ error: mapped.message });
        }

        const canExclude = rawExcludeId && await checkAdmin(req, supabase);
        const filteredBookings = ((dayBookings ?? []) as ExistingSlotBooking[]).filter(
          (b) => !canExclude || b.id !== rawExcludeId
        );

        const candidateSlots = getCandidateSlotsForDate(date, settings);
        const slots = candidateSlots.map((time) => {
          const check = evaluateSlotAvailability({
            dateIso: date,
            timeStr: time,
            experience,
            durationMin,
            existingBookings: filteredBookings,
            services,
            settings,
            now: nowDate,
          });
          return {
            time,
            available: check.available,
            reason: check.reason,
          };
        });

        const resolvedLoc = resolveAppointmentLocation({
          dateIso: date,
          experience,
          settings,
        });

        return res.status(200).json({
          date,
          dateBlockedReason: isDateBlockedBySettings(date, settings),
          locationLabel: resolvedLoc.serviceLocation,
          slots,
          unavailableSlots: slots.filter((s) => !s.available).map((s) => s.time),
        });
      } catch (err) {
        console.error("[bookings] Unexpected availability error:", err);
        return res.status(500).json({ error: "Failed to check availability." });
      }
    }

    try {
      const isAdmin = await checkAdmin(req, supabase);
      if (!isAdmin) {
        return res.status(401).json({ error: "Unauthorized. Admin authentication required." });
      }

      const { data, error } = await readHistory(supabase, "bookings", "booking_date");

      if (error) {
        console.error(`[bookings] Supabase GET error: ${formatSupabaseError(error)}`);
        return res.status(500).json({ error: "Failed to load bookings from database." });
      }

      return res.status(200).json({
        bookings: (data as unknown as SavedBookingRecord[]).map(mapRowToBooking),
      });
    } catch (err) {
      console.error("[bookings] Unexpected GET error:", err);
      return res.status(500).json({ error: "Failed to retrieve bookings." });
    }
  }

  // PATCH /api/bookings — Admin-only status update, rescheduling, & private notes
  if (req.method === "PATCH") {
    try {
      const isAdmin = await checkAdmin(req, supabase);
      if (!isAdmin) {
        return res.status(401).json({ error: "Unauthorized. Admin authentication required." });
      }

      const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<
        string,
        unknown
      >;
      const { id, status, date, time, experience, serviceId, privateNotes, address, city, zipCode } =
        body;

      if (!isValidBookingId(id)) {
        return res.status(400).json({ error: "Invalid booking ID." });
      }

      const { data: target, error: targetErr } = await supabase
        .from("bookings")
        .select("*")
        .eq("id", id)
        .maybeSingle();

      if (targetErr) {
        console.error(`[bookings] PATCH target fetch error: ${formatSupabaseError(targetErr)}`);
        return res.status(500).json({ error: "Failed to load booking." });
      }
      if (!target) {
        return res.status(404).json({ error: "Booking not found." });
      }

      const record = target as SavedBookingRecord;
      const [services, settings] = await Promise.all([
        getActiveServices(supabase),
        getActiveBusinessSettings(supabase),
      ]);

      const nextStatus = status !== undefined ? status : record.status;
      if (!isValidBookingStatus(nextStatus)) {
        return res.status(400).json({
          error:
            "Status must be 'pending', 'approved', 'completed', 'cancelled', 'declined', or 'no_show'.",
        });
      }

      const nextDate = typeof date === "string" && date.trim() ? date.trim() : record.booking_date;
      const nextTime = typeof time === "string" && time.trim() ? time.trim() : record.booking_time;
      const nextExperience: "studio" | "mobile" =
        experience === "studio" || experience === "mobile" ? experience : record.experience;
      const nextServiceId =
        typeof serviceId === "string" && serviceId.trim() ? serviceId.trim() : record.service_id;

      const svc = services.find((s) => s.id === nextServiceId);
      if (!svc) {
        return res.status(400).json({ error: "Selected service is invalid." });
      }

      const isRescheduling =
        nextDate !== record.booking_date ||
        nextTime !== record.booking_time ||
        nextExperience !== record.experience ||
        nextServiceId !== record.service_id;

      if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
        return res.status(400).json({ error: "Date must be YYYY-MM-DD." });
      }
      const startMin = parseTimeToMinutes(nextTime);
      if (startMin === null) {
        return res.status(400).json({ error: "Invalid appointment time format." });
      }

      if (isRescheduling && !fitsBusinessHours(nextDate, startMin, svc.durationMin, settings)) {
        return res.status(400).json({
          error: `The ${svc.name} (${svc.duration}) does not fit business hours on ${nextDate}.`,
        });
      }

      // Check schedule overlap whenever approving or rescheduling into an active slot
      const reopening = nextStatus === "approved" && record.status !== "approved";
      if (isRescheduling || reopening) {
        if (!validDay(nextDate, nowDate)) {
          return res.status(400).json({ error: "Choose a date within the next year." });
        }
        const { data: dayBookings, error: dayError } = await supabase
          .from("bookings")
          .select("id, experience, service_id, booking_date, booking_time, status, scheduled_minutes, travel_buffer_snapshot")
          .eq("booking_date", nextDate)
          .in("status", ["pending", "approved", "completed"]);

        if (dayError) return res.status(503).json({ error: "Unable to verify availability." });
        const others = ((dayBookings ?? []) as ExistingSlotBooking[]).filter(
          (b) => b.id !== id
        );

        const conflictCheck = evaluateSlotAvailability({
          dateIso: nextDate,
          timeStr: nextTime,
          experience: nextExperience,
          durationMin: svc.durationMin,
          existingBookings: others,
          services,
          settings,
          now: nowDate,
        });

        if (!conflictCheck.available) {
          return res.status(409).json({
            error:
              conflictCheck.reason ||
              "Cannot update: this slot conflicts with another appointment or travel buffer.",
          });
        }
      }

      const nextAddress =
        nextExperience === "mobile"
          ? typeof address === "string"
            ? address.trim()
            : record.address
          : null;
      const nextCity =
        nextExperience === "mobile"
          ? typeof city === "string"
            ? city.trim()
            : record.city
          : null;
      const nextZip =
        nextExperience === "mobile"
          ? typeof zipCode === "string"
            ? zipCode.trim()
            : record.zip_code
          : null;

      if (nextExperience === "mobile" && isRescheduling && (!nextAddress || !nextCity || !nextZip)) {
        return res.status(400).json({ error: "A complete mobile address is required." });
      }
      const resolvedLocation = resolveAppointmentLocation({
        dateIso: nextDate,
        experience: nextExperience,
        settings,
        address: nextAddress,
        city: nextCity,
        zipCode: nextZip,
      });

      const nextTravelFee =
        nextExperience === "mobile"
          ? Math.max(0, Number((svc.priceMobile - svc.priceComeToMe).toFixed(2)))
          : 0;
      const nextTotalPrice =
        nextExperience === "mobile" ? svc.priceMobile : svc.priceComeToMe;

      const updateFields: Record<string, unknown> = {
        status: nextStatus,
        booking_date: nextDate,
        booking_time: nextTime,
        experience: nextExperience,
        service_id: svc.id,
        service_name: svc.name,
        address: nextAddress,
        city: nextCity,
        zip_code: nextZip,
        service_location: isRescheduling ? resolvedLocation.serviceLocation : record.service_location,
        service_city: isRescheduling ? resolvedLocation.serviceCity : record.service_city,
      };
      if (isRescheduling || reopening) {
        updateFields.duration_snapshot = svc.durationMin;
        updateFields.travel_buffer_snapshot = nextExperience === "mobile" ? settings.mobileTravelBufferMin : 0;
      }

      if (isRescheduling) {
        updateFields.rescheduled_from = `${record.booking_date} ${record.booking_time}`;
        // Moving an existing appointment alone must preserve the agreed price.
        if (svc.id !== record.service_id || nextExperience !== record.experience) {
          updateFields.total_price = nextTotalPrice;
          updateFields.travel_fee = nextTravelFee;
        }
      }

      if (typeof privateNotes === "string") {
        updateFields.private_notes = privateNotes.trim().slice(0, 2000) || null;
      }
      if (nextStatus === "completed" && record.status !== "completed") {
        updateFields.completed_at = new Date().toISOString();
      }
      if (
        (nextStatus === "cancelled" || nextStatus === "declined" || nextStatus === "no_show") &&
        record.status !== nextStatus
      ) {
        updateFields.cancelled_at = new Date().toISOString();
      }

      const { data: updated, error } = await supabase
        .from("bookings")
        .update(updateFields)
        .eq("id", id)
        .select("*")
        .maybeSingle();

      if (error) {
        if (error.code === "23505" || error.code === "23P01") {
          return res.status(409).json({
            error: "Another appointment is already approved for this date and time slot.",
          });
        }
        console.error(`[bookings] Supabase PATCH error: ${formatSupabaseError(error)}`);
        return res.status(500).json({ error: "Failed to update booking." });
      }

      if (!updated) {
        return res.status(404).json({ error: "Booking not found." });
      }

      // The database updates the linked ledger row in the same transaction.
      if (nextStatus !== record.status || isRescheduling) {
        await appendFinancialAuditLog(supabase, {
          bookingId: id,
          entityType: "booking",
          entityId: id,
          actionType: isRescheduling ? "appointment_rescheduled" : "appointment_status_changed",
          actor: "admin",
          previousValues: {
            status: record.status,
            date: record.booking_date,
            time: record.booking_time,
            experience: record.experience,
          },
          newValues: {
            status: nextStatus,
            date: nextDate,
            time: nextTime,
            experience: nextExperience,
          },
          note: isRescheduling
            ? `Rescheduled from ${record.booking_date} ${record.booking_time} to ${nextDate} ${nextTime}`
            : `Status updated from ${record.status} to ${nextStatus}`,
        });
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
