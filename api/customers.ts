import type { ApiRequest, ApiResponse } from "./_lib/http.js";
import { readHistory, getSupabaseAdmin, isSupabaseConfigured, classifySupabaseError } from "./_lib/supabase.js";
import { verifyAdminRequest } from "./_lib/auth.js";
import { getPacificNow } from "./_lib/schedule.js";
import {
  normalizeEmail,
  normalizeName,
  normalizePhone,
} from "./_lib/customersAndLedger.js";
import { isValidPaymentMethod } from "./_lib/validation.js";
import type { CustomerProfile } from "../src/types/business.js";
import {
  getTransactionExpectedTotal,
  mapTransactionRow,
  roundCurrency,
  type RawBookingForAnalytics,
  type RawTransactionRow,
} from "./_lib/financialAnalytics.js";

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader("Cache-Control", "no-store");

  if (!isSupabaseConfigured()) {
    return res.status(503).json({
      error: "Supabase must be configured before accessing customer records.",
    });
  }

  const supabase = getSupabaseAdmin();
  const isAdmin = await verifyAdminRequest(req, supabase);
  if (!isAdmin) {
    return res.status(401).json({ error: "Unauthorized. Admin authentication required." });
  }

  if (req.method === "GET") {
    try {
      const [bookingsRes, customersRes, txnsRes] = await Promise.all([
        readHistory(supabase, "bookings", "booking_date"),
        readHistory(supabase, "customers", "created_at"),
        readHistory(supabase, "transactions", "transaction_date"),
      ]);

      if (bookingsRes.error) {
        const mapped = classifySupabaseError(bookingsRes.error, "Failed to load bookings.");
        return res.status(mapped.status).json({ error: mapped.message });
      }

      const migrationMissing =
        customersRes.error?.code === "PGRST205" ||
        customersRes.error?.code === "42P01";

      const bookings = (bookingsRes.data ?? []) as unknown as RawBookingForAnalytics[];
      const customerRows = (!customersRes.error && customersRes.data ? customersRes.data : []) as Array<{
        id: string;
        full_name: string;
        normalized_name: string;
        phone: string;
        normalized_phone: string;
        email: string;
        normalized_email: string;
        preferred_payment_method: CustomerProfile["preferredPaymentMethod"];
        private_notes: string | null;
        created_at: string;
        updated_at: string;
      }>;

      const txnByBookingId = new Map<string, ReturnType<typeof mapTransactionRow>>();
      if (!txnsRes.error && Array.isArray(txnsRes.data)) {
        for (const row of txnsRes.data as unknown as RawTransactionRow[]) {
          if (row.booking_id) {
            txnByBookingId.set(row.booking_id, mapTransactionRow(row));
          }
        }
      }

      const pacificToday = getPacificNow().dateIso;
      const profileMap = new Map<string, CustomerProfile>();
      const emailToId = new Map<string, string>();

      for (const c of customerRows) {
        emailToId.set(c.normalized_email, c.id);
        profileMap.set(c.id, {
          id: c.id,
          fullName: c.full_name,
          phone: c.phone,
          email: c.email,
          preferredPaymentMethod: c.preferred_payment_method ?? null,
          privateNotes: c.private_notes ?? null,
          totalVisits: 0,
          completedVisits: 0,
          upcomingVisits: 0,
          cancelledVisits: 0,
          totalSpent: 0,
          totalTips: 0,
          outstandingBalance: 0,
          preferredServices: [],
          lastAppointmentDate: null,
          upcomingAppointmentDate: null,
          createdAt: c.created_at,
          updatedAt: c.updated_at,
        });
      }

      const serviceCountsByCust = new Map<string, Map<string, number>>();

      for (const b of bookings) {
        const normEmail = normalizeEmail(b.email);
        let custId =
          (b.customer_id && profileMap.has(b.customer_id) ? b.customer_id : undefined) ??
          emailToId.get(normEmail);

        if (!custId) {
          custId = `LEG-${normEmail}`;
          emailToId.set(normEmail, custId);
          profileMap.set(custId, {
            id: custId,
            fullName: b.full_name,
            phone: b.phone,
            email: b.email,
            preferredPaymentMethod: null,
            privateNotes: null,
            totalVisits: 0,
            completedVisits: 0,
            upcomingVisits: 0,
            cancelledVisits: 0,
            totalSpent: 0,
            totalTips: 0,
            outstandingBalance: 0,
            preferredServices: [],
            lastAppointmentDate: null,
            upcomingAppointmentDate: null,
            createdAt: b.created_at,
            updatedAt: b.created_at,
          });
        }

        const profile = profileMap.get(custId)!;
        profile.totalVisits += 1;

        const isCancelled =
          b.status === "cancelled" || b.status === "declined" || b.status === "no_show";

        if (isCancelled) {
          profile.cancelledVisits += 1;
        } else {
          if (b.status === "completed") {
            profile.completedVisits += 1;
          }
          if (b.booking_date >= pacificToday && (b.status === "approved" || b.status === "pending")) {
            profile.upcomingVisits += 1;
            if (
              !profile.upcomingAppointmentDate ||
              b.booking_date < profile.upcomingAppointmentDate
            ) {
              profile.upcomingAppointmentDate = b.booking_date;
            }
          }
          if (b.booking_date <= pacificToday) {
            if (!profile.lastAppointmentDate || b.booking_date > profile.lastAppointmentDate) {
              profile.lastAppointmentDate = b.booking_date;
            }
          }

          const svcMap = serviceCountsByCust.get(custId) ?? new Map<string, number>();
          const svcLabel = b.service_name || b.service_id;
          svcMap.set(svcLabel, (svcMap.get(svcLabel) ?? 0) + 1);
          serviceCountsByCust.set(custId, svcMap);
        }

        const txn = txnByBookingId.get(b.id);
        if (txn) {
          if (!profile.preferredPaymentMethod && txn.actualPaymentMethod) {
            profile.preferredPaymentMethod = txn.actualPaymentMethod;
          }
          if (txn.paymentStatus !== "unpaid") {
            profile.totalSpent = roundCurrency(profile.totalSpent + txn.netReceived);
            profile.totalTips = roundCurrency(profile.totalTips + txn.tipAmount);
          }
          if (
            !isCancelled &&
            (txn.paymentStatus === "unpaid" || txn.paymentStatus === "partially_paid")
          ) {
            const rem = Math.max(
              0,
              getTransactionExpectedTotal(txn) + txn.tipAmount - txn.grossReceived
            );
            profile.outstandingBalance = roundCurrency(profile.outstandingBalance + rem);
          }
        } else if (!isCancelled) {
          profile.outstandingBalance = roundCurrency(
            profile.outstandingBalance + Number(b.total_price || 0)
          );
        }
      }

      for (const [custId, svcMap] of serviceCountsByCust.entries()) {
        const p = profileMap.get(custId);
        if (!p) continue;
        p.preferredServices = Array.from(svcMap.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([name]) => name);
      }

      const customers = Array.from(profileMap.values()).sort(
        (a, b) => b.totalVisits - a.totalVisits || b.totalSpent - a.totalSpent
      );

      return res.status(200).json({
        customers,
        migrationMissing,
      });
    } catch (err) {
      console.error("[customers] GET error:", err);
      return res.status(500).json({ error: "Failed to load customer profiles." });
    }
  }

  if (req.method === "PATCH") {
    try {
      const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<
        string,
        unknown
      >;
      const id = typeof body.id === "string" ? body.id.trim() : "";
      if (!id) {
        return res.status(400).json({ error: "Customer ID is required." });
      }

      const updates: Record<string, unknown> = {};
      if (typeof body.privateNotes === "string") {
        updates.private_notes = body.privateNotes.trim().slice(0, 2000) || null;
      }
      if (typeof body.fullName === "string" && body.fullName.trim().length >= 2) {
        updates.full_name = body.fullName.trim().slice(0, 100);
        updates.normalized_name = normalizeName(body.fullName);
      }
      if (typeof body.phone === "string" && body.phone.trim().length >= 7) {
        updates.phone = body.phone.trim().slice(0, 25);
        updates.normalized_phone = normalizePhone(body.phone);
      }
      if (body.preferredPaymentMethod !== undefined) {
        if (
          body.preferredPaymentMethod === null ||
          isValidPaymentMethod(body.preferredPaymentMethod)
        ) {
          updates.preferred_payment_method = body.preferredPaymentMethod;
        }
      }

      if (id.startsWith("LEG-")) {
        return res.status(400).json({
          error:
            "Run migration 002 in Supabase SQL Editor first to persist customer notes for legacy bookings.",
        });
      }

      const { data, error } = await supabase
        .from("customers")
        .update(updates)
        .eq("id", id)
        .select("*")
        .maybeSingle();

      if (error) {
        const mapped = classifySupabaseError(error, "Failed to update customer profile.");
        return res.status(mapped.status).json({ error: mapped.message });
      }
      if (!data) {
        return res.status(404).json({ error: "Customer not found." });
      }

      return res.status(200).json({ success: true, customer: data });
    } catch (err) {
      console.error("[customers] PATCH error:", err);
      return res.status(500).json({ error: "Failed to update customer." });
    }
  }

  res.setHeader("Allow", "GET, PATCH");
  return res.status(405).json({ error: `Method ${req.method} not allowed.` });
}
