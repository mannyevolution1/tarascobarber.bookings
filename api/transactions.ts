import crypto from "crypto";
import type { ApiRequest, ApiResponse } from "./_lib/http.js";
import { readHistory, getSupabaseAdmin, isSupabaseConfigured, classifySupabaseError } from "./_lib/supabase.js";
import { verifyAdminRequest } from "./_lib/auth.js";
import {
  computeTransactionTotals,
} from "./_lib/customersAndLedger.js";
import { getActiveServices } from "./_lib/servicesCatalog.js";
import {
  computeFinancialSummary,
  computeLocationAnalytics,
  mapTransactionRow,
  synthesizeTransactionFromLegacyBooking,
  type RawBookingForAnalytics,
  type RawTransactionRow,
} from "./_lib/financialAnalytics.js";
import type {
  AdditionalServiceItem,
  AuditLogEntry,
  BookingStatus,
  PaymentMethodType,
  PaymentStatus,
  TransactionRecord,
} from "../src/types/business.js";

const VALID_PAYMENT_STATUSES: PaymentStatus[] = [
  "unpaid",
  "paid",
  "partially_paid",
  "refunded",
];

const VALID_PAYMENT_METHODS: PaymentMethodType[] = ["apple_pay", "zelle", "cash_app"];

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader("Cache-Control", "no-store");

  if (!isSupabaseConfigured()) {
    return res.status(503).json({
      error: "Supabase must be configured before accessing financial transactions.",
    });
  }

  const supabase = getSupabaseAdmin();
  const isAdmin = await verifyAdminRequest(req, supabase);
  if (!isAdmin) {
    return res.status(401).json({ error: "Unauthorized. Admin authentication required." });
  }

  if (req.method === "GET") {
    try {
      const [bookingsRes, txnsRes, logsRes] = await Promise.all([
        readHistory(supabase, "bookings", "booking_date"),
        readHistory(supabase, "transactions", "transaction_date"),
        readHistory(supabase, "transaction_audit_logs", "created_at"),
      ]);

      if (bookingsRes.error) {
        const mapped = classifySupabaseError(bookingsRes.error, "Failed to load bookings.");
        return res.status(mapped.status).json({ error: mapped.message });
      }

      const migrationMissing =
        txnsRes.error?.code === "PGRST205" || txnsRes.error?.code === "42P01";

      if (!migrationMissing && (txnsRes.error || logsRes.error)) {
        return res.status(503).json({ error: "Payment history could not be loaded. Please refresh." });
      }
      const bookings = (bookingsRes.data ?? []) as unknown as RawBookingForAnalytics[];
      const bookingStatusById = new Map<string, BookingStatus>();
      for (const b of bookings) {
        bookingStatusById.set(b.id, b.status);
      }

      const txnRows = (!txnsRes.error && Array.isArray(txnsRes.data)
        ? txnsRes.data
        : []) as unknown as RawTransactionRow[];

      const transactions: TransactionRecord[] = txnRows.map(mapTransactionRow);
      const trackedBookingIds = new Set(
        transactions.map((t) => t.bookingId).filter((id): id is string => Boolean(id))
      );

      // Include read-only synthetic projections for legacy bookings not yet backfilled
      for (const b of bookings) {
        if (!trackedBookingIds.has(b.id)) {
          transactions.push(synthesizeTransactionFromLegacyBooking(b));
        }
      }

      transactions.sort((a, b) =>
        (b.transactionDate || b.appointmentDate).localeCompare(a.transactionDate || a.appointmentDate)
      );

      const auditLogs: AuditLogEntry[] = (
        !logsRes.error && Array.isArray(logsRes.data) ? logsRes.data : []
      ).map((l: Record<string, unknown>) => ({
        id: String(l.id),
        transactionId: l.transaction_id ? String(l.transaction_id) : null,
        bookingId: l.booking_id ? String(l.booking_id) : null,
        entityType: String(l.entity_type || ""),
        entityId: String(l.entity_id || ""),
        actionType: String(l.action_type || ""),
        actor: String(l.actor || "admin"),
        previousValues: (l.previous_values as Record<string, unknown>) ?? null,
        newValues: (l.new_values as Record<string, unknown>) ?? null,
        note: l.note ? String(l.note) : null,
        createdAt: String(l.created_at || ""),
      }));

      const financialSummary = computeFinancialSummary(transactions, bookingStatusById);
      const locationAnalytics = computeLocationAnalytics(transactions, bookingStatusById);

      return res.status(200).json({
        transactions,
        auditLogs,
        financialSummary,
        locationAnalytics,
        migrationMissing,
      });
    } catch (err) {
      console.error("[transactions] GET error:", err);
      return res.status(500).json({ error: "Failed to load transactions." });
    }
  }

  // PATCH or POST /api/transactions — Record manual payment method, amount, service, tip, status, date, and location
  if (req.method === "PATCH" || req.method === "POST") {
    try {
      const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<
        string,
        unknown
      >;

      const rawId = typeof body.id === "string" ? body.id.trim() : "";
      const bookingId =
        typeof body.bookingId === "string" ? body.bookingId.trim() : "";

      let existingRow: RawTransactionRow | null = null;

      if (rawId && !rawId.startsWith("LEGACY-")) {
        const { data, error } = await supabase
          .from("transactions")
          .select("*")
          .eq("id", rawId)
          .maybeSingle();
        if (error) {
          const mapped = classifySupabaseError(error, "Failed to look up transaction.");
          return res.status(mapped.status).json({ error: mapped.message });
        }
        existingRow = data as RawTransactionRow | null;
      }

      if (!existingRow && bookingId) {
        const { data, error } = await supabase
          .from("transactions")
          .select("*")
          .eq("booking_id", bookingId)
          .maybeSingle();
        if (error) {
          const mapped = classifySupabaseError(error, "Failed to look up transaction.");
          return res.status(mapped.status).json({ error: mapped.message });
        }
        existingRow = data as RawTransactionRow | null;

        if (!existingRow) {
          const { data: bk } = await supabase
            .from("bookings")
            .select("*")
            .eq("id", bookingId)
            .maybeSingle();
          if (bk) {
            const synth = synthesizeTransactionFromLegacyBooking(bk as RawBookingForAnalytics);
            const newId = "TXN-" + crypto.randomBytes(5).toString("hex").toUpperCase();
            const { data: inserted, error: insErr } = await supabase
              .from("transactions")
              .insert({
                id: newId,
                booking_id: synth.bookingId,
                customer_id: synth.customerId,
                customer_name: synth.customerName,
                customer_email: synth.customerEmail,
                customer_phone: synth.customerPhone,
                appointment_date: synth.appointmentDate,
                transaction_date: synth.transactionDate,
                appointment_time: synth.appointmentTime,
                service_booked_id: synth.serviceBookedId,
                service_booked_name: synth.serviceBookedName,
                actual_service_id: synth.actualServiceId,
                actual_service_name: synth.actualServiceName,
                additional_services: [],
                experience: synth.experience,
                service_location: synth.serviceLocation,
                service_city: synth.serviceCity,
                original_price: synth.originalPrice,
                final_service_price: synth.finalServicePrice,
                travel_fee: synth.travelFee,
                discount_amount: 0,
                tip_amount: synth.tipAmount,
                gross_received: 0,
                net_received: 0,
                refund_amount: 0,
                actual_payment_method: null,
                payment_status: "unpaid",
              })
              .select("*")
              .single();

            if (insErr) {
              const mapped = classifySupabaseError(
                insErr,
                "Failed to initialize transaction record."
              );
              return res.status(mapped.status).json({ error: mapped.message });
            }
            existingRow = inserted as RawTransactionRow;
          }
        }
      }

      if (!existingRow) {
        return res.status(404).json({ error: "Transaction record not found." });
      }

      if (body.expectedUpdatedAt && body.expectedUpdatedAt !== existingRow.updated_at) {
        return res.status(409).json({ error: "Payment changed. Refresh and review before saving again." });
      }
      const services = await getActiveServices(supabase);

      let nextActualServiceId = existingRow.actual_service_id;
      let nextActualServiceName = existingRow.actual_service_name;
      let nextFinalServicePrice = Number(existingRow.final_service_price);

      if (typeof body.actualServiceId === "string" && body.actualServiceId.trim()) {
        const svc = services.find((s) => s.id === body.actualServiceId);
        if (svc) {
          nextActualServiceId = svc.id;
          nextActualServiceName = svc.name;
          if (body.finalServicePrice === undefined) {
            nextFinalServicePrice = svc.priceComeToMe;
          }
        } else if (typeof body.actualServiceName === "string" && body.actualServiceName.trim()) {
          nextActualServiceId = body.actualServiceId.trim().slice(0, 64);
          nextActualServiceName = body.actualServiceName.trim().slice(0, 120);
        }
      }

      if (body.finalServicePrice !== undefined) {
        const p = Number(body.finalServicePrice);
        if (!Number.isFinite(p) || p < 0 || p > 50000) {
          return res.status(400).json({ error: "Invalid final service price." });
        }
        nextFinalServicePrice = Math.round(p * 100) / 100;
      }

      let nextAdditionalServices: AdditionalServiceItem[] = Array.isArray(
        existingRow.additional_services
      )
        ? existingRow.additional_services
        : [];
      if (Array.isArray(body.additionalServices)) {
        nextAdditionalServices = body.additionalServices
          .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === "object"))
          .map((x, idx) => ({
            id: typeof x.id === "string" && x.id.trim() ? x.id.trim().slice(0, 64) : `addon-${idx}`,
            name: typeof x.name === "string" ? x.name.trim().slice(0, 100) : "Add-on",
            price: Math.max(0, Math.round(Number(x.price || 0) * 100) / 100),
          }))
          .filter((x) => x.name.length > 0 && Number.isFinite(x.price));
      }

      const nextTravelFee =
        body.travelFee !== undefined
          ? Math.max(0, Math.round(Number(body.travelFee) * 100) / 100)
          : Number(existingRow.travel_fee || 0);
      const nextDiscount =
        body.discountAmount !== undefined
          ? Math.max(0, Math.round(Number(body.discountAmount) * 100) / 100)
          : Number(existingRow.discount_amount || 0);
      const nextTip =
        body.tipAmount !== undefined
          ? Math.max(0, Math.round(Number(body.tipAmount) * 100) / 100)
          : Number(existingRow.tip_amount || 0);
      const nextRefundAmount =
        body.refundAmount !== undefined
          ? Math.max(0, Math.round(Number(body.refundAmount) * 100) / 100)
          : Number(existingRow.refund_amount || 0);

      let nextPaymentStatus: PaymentStatus = existingRow.payment_status;
      if (body.paymentStatus !== undefined) {
        if (!VALID_PAYMENT_STATUSES.includes(body.paymentStatus as PaymentStatus)) {
          return res.status(400).json({ error: "Invalid payment status." });
        }
        nextPaymentStatus = body.paymentStatus as PaymentStatus;
      }

      const inputGross =
        body.grossReceived !== undefined
          ? Number(body.grossReceived)
          : nextPaymentStatus === "paid" && existingRow.payment_status === "unpaid"
          ? 0
          : Number(existingRow.gross_received || 0);

      const amounts = [inputGross, nextTravelFee, nextDiscount, nextTip, nextRefundAmount];
      if (amounts.some(value => !Number.isFinite(value) || value < 0 || value >= 100000000)) {
        return res.status(400).json({ error: "Use valid nonnegative payment amounts." });
      }

      const totals = computeTransactionTotals({
        finalServicePrice: nextFinalServicePrice,
        additionalServices: nextAdditionalServices,
        travelFee: nextTravelFee,
        discountAmount: nextDiscount,
        tipAmount: nextTip,
        refundAmount: nextRefundAmount,
        grossReceived: inputGross,
        paymentStatus: nextPaymentStatus,
      });

      let nextActualMethod = existingRow.actual_payment_method;
      if (body.actualPaymentMethod !== undefined) {
        if (
          body.actualPaymentMethod === null ||
          body.actualPaymentMethod === ""
        ) {
          nextActualMethod = null;
        } else if (VALID_PAYMENT_METHODS.includes(body.actualPaymentMethod as PaymentMethodType)) {
          nextActualMethod = body.actualPaymentMethod as PaymentMethodType;
        } else {
          return res.status(400).json({ error: "Payment method must be Apple Pay, Zelle, or Cash App." });
        }
      }

      const due = Math.round((totals.expectedServiceTotal + nextTip) * 100);
      const received = Math.round(totals.grossReceived * 100);
      if (received > 0 && !nextActualMethod) {
        return res.status(400).json({ error: "Choose the payment method used." });
      }
      if (nextPaymentStatus === "paid" && received !== due) {
        return res.status(400).json({ error: "Enter the full total including tips, or choose Partially Paid." });
      }
      if (nextPaymentStatus === "partially_paid" && (received <= 0 || received >= due)) {
        return res.status(400).json({ error: "A partial payment must be above zero and below the total due." });
      }
      if (nextRefundAmount > totals.grossReceived ||
          (nextPaymentStatus === "refunded") !== (nextRefundAmount > 0)) {
        return res.status(400).json({ error: "Select Refunded and enter a refund up to the amount received." });
      }

      let nextTransactionDate = existingRow.transaction_date || existingRow.appointment_date;
      if (typeof body.transactionDate === "string" && body.transactionDate.trim()) {
        const cleanDate = body.transactionDate.trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
          return res.status(400).json({ error: "Transaction date must be in YYYY-MM-DD format." });
        }
        nextTransactionDate = cleanDate;
      }

      const nextServiceLocation =
        typeof body.serviceLocation === "string" && body.serviceLocation.trim()
          ? body.serviceLocation.trim().slice(0, 200)
          : existingRow.service_location;

      const nextServiceCity =
        typeof body.serviceCity === "string" && body.serviceCity.trim()
          ? body.serviceCity.trim().slice(0, 120)
          : existingRow.service_city;

      const nextConfRef =
        body.paymentConfirmationRef !== undefined
          ? typeof body.paymentConfirmationRef === "string"
            ? body.paymentConfirmationRef.trim().slice(0, 120) || null
            : null
          : existingRow.payment_confirmation_ref;

      const nextPaymentReceivedAt =
        typeof body.paymentReceivedAt === "string" && body.paymentReceivedAt.trim()
          ? body.paymentReceivedAt.trim()
          : (nextPaymentStatus === "paid" || nextPaymentStatus === "partially_paid") &&
            !existingRow.payment_received_at
          ? new Date().toISOString()
          : nextPaymentStatus === "unpaid"
          ? null
          : existingRow.payment_received_at;

      const nextAdminNotes =
        body.adminNotes !== undefined
          ? typeof body.adminNotes === "string"
            ? body.adminNotes.trim().slice(0, 2000) || null
            : null
          : existingRow.admin_notes;

      const updatePayload = {
        transaction_date: nextTransactionDate,
        service_location: nextServiceLocation,
        service_city: nextServiceCity,
        actual_service_id: nextActualServiceId,
        actual_service_name: nextActualServiceName,
        additional_services: nextAdditionalServices,
        final_service_price: nextFinalServicePrice,
        travel_fee: nextTravelFee,
        discount_amount: nextDiscount,
        tip_amount: nextTip,
        refund_amount: nextRefundAmount,
        gross_received: totals.grossReceived,
        net_received: totals.netReceived,
        actual_payment_method: nextActualMethod,
        payment_confirmation_ref: nextConfRef,
        payment_status: nextPaymentStatus,
        payment_received_at: nextPaymentReceivedAt,
        admin_notes: nextAdminNotes,
        audit_note: typeof body.auditNote === "string" && body.auditNote.trim()
          ? body.auditNote.trim().slice(0, 300)
          : "Manual payment record updated by administrator.",
      };

      const { data: updated, error: updateErr } = await supabase
        .from("transactions")
        .update(updatePayload)
        .eq("id", existingRow.id)
        .eq("updated_at", existingRow.updated_at)
        .select("*")
        .maybeSingle();

      if (!updateErr && !updated) {
        return res.status(409).json({ error: "Payment changed. Refresh and review before saving again." });
      }

      if (updateErr || !updated) {
        const mapped = classifySupabaseError(updateErr, "Failed to update transaction.");
        return res.status(mapped.status).json({ error: mapped.message });
      }

      return res.status(200).json({
        success: true,
        transaction: mapTransactionRow(updated as RawTransactionRow),
      });
    } catch (err) {
      console.error("[transactions] PATCH error:", err);
      return res.status(500).json({ error: "Failed to update transaction." });
    }
  }

  res.setHeader("Allow", "GET, POST, PATCH");
  return res.status(405).json({ error: `Method ${req.method} not allowed.` });
}
