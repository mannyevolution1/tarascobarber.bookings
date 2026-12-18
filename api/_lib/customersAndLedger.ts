import crypto from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  AdditionalServiceItem,
  PaymentStatus,
} from "../../src/types/business.js";

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("1")) {
    return digits.slice(1);
  }
  return digits;
}

export function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Finds or creates a customer profile while preventing false merges across distinct people
 * (e.g., family members sharing a phone number).
 * Match order:
 * 1) Exact normalized email match
 * 2) Exact normalized phone + normalized name match
 * Otherwise creates a new customer record safely.
 */
export async function upsertCustomerFromBooking(
  supabase: SupabaseClient,
  params: {
    fullName: string;
    phone: string;
    email: string;
  }
): Promise<string | null> {
  try {
    const normEmail = normalizeEmail(params.email);
    const normPhone = normalizePhone(params.phone);
    const normName = normalizeName(params.fullName);

    // 1. Exact email match
    const { data: byEmail, error: emailErr } = await supabase
      .from("customers")
      .select("id")
      .eq("normalized_email", normEmail)
      .maybeSingle();

    if (emailErr) {
      return null;
    }

    if (byEmail?.id) {
      await supabase
        .from("customers")
        .update({
          full_name: params.fullName,
          normalized_name: normName,
          phone: params.phone,
          normalized_phone: normPhone,
        })
        .eq("id", byEmail.id);
      return String(byEmail.id);
    }

    // 2. Match phone ONLY when normalized full name also matches
    if (normPhone.length >= 10) {
      const { data: byPhoneList } = await supabase
        .from("customers")
        .select("id, normalized_name")
        .eq("normalized_phone", normPhone);

      const exactNameMatch = (byPhoneList ?? []).find(
        (c) => String(c.normalized_name) === normName
      );
      if (exactNameMatch?.id) {
        return String(exactNameMatch.id);
      }
    }

    const customerId = "CUS-" + crypto.randomBytes(5).toString("hex").toUpperCase();
    const { error: insertErr } = await supabase.from("customers").insert({
      id: customerId,
      full_name: params.fullName,
      normalized_name: normName,
      phone: params.phone,
      normalized_phone: normPhone,
      email: params.email,
      normalized_email: normEmail,
    });

    if (insertErr) {
      if (insertErr.code === "23505") {
        const { data: retry } = await supabase
          .from("customers")
          .select("id")
          .eq("normalized_email", normEmail)
          .maybeSingle();
        return retry?.id ? String(retry.id) : null;
      }
      return null;
    }

    return customerId;
  } catch {
    return null;
  }
}

export async function appendFinancialAuditLog(
  supabase: SupabaseClient,
  entry: {
    transactionId?: string | null;
    bookingId?: string | null;
    entityType: string;
    entityId: string;
    actionType: string;
    actor?: string;
    previousValues?: Record<string, unknown> | null;
    newValues?: Record<string, unknown> | null;
    note?: string | null;
  }
): Promise<void> {
  try {
    const id = "AUD-" + crypto.randomBytes(6).toString("hex").toUpperCase();
    await supabase.from("transaction_audit_logs").insert({
      id,
      transaction_id: entry.transactionId ?? null,
      booking_id: entry.bookingId ?? null,
      entity_type: entry.entityType,
      entity_id: entry.entityId,
      action_type: entry.actionType,
      actor: entry.actor || "admin",
      previous_values: entry.previousValues ?? null,
      new_values: entry.newValues ?? null,
      note: entry.note ?? null,
    });
  } catch {
    // Graceful no-op if migration not yet applied
  }
}

export function computeTransactionTotals(params: {
  finalServicePrice: number;
  additionalServices: AdditionalServiceItem[];
  travelFee: number;
  discountAmount: number;
  tipAmount: number;
  refundAmount: number;
  grossReceived: number;
  paymentStatus: PaymentStatus;
}): { expectedServiceTotal: number; grossReceived: number; netReceived: number } {
  const addOnsTotal = params.additionalServices.reduce(
    (sum, item) => sum + (Number.isFinite(item.price) ? Math.max(0, item.price) : 0),
    0
  );
  const expectedServiceTotal = Math.max(
    0,
    Math.round(
      (params.finalServicePrice + addOnsTotal + params.travelFee - params.discountAmount) * 100
    ) / 100
  );

  let gross = Math.max(0, Math.round(params.grossReceived * 100) / 100);
  if (params.paymentStatus === "paid" && gross === 0) {
    gross = Math.round((expectedServiceTotal + params.tipAmount) * 100) / 100;
  }
  if (params.paymentStatus === "unpaid") {
    gross = 0;
  }

  const net = Math.round((gross - params.refundAmount) * 100) / 100;

  return {
    expectedServiceTotal,
    grossReceived: gross,
    netReceived: net,
  };
}

export async function createInitialTransactionForBooking(
  supabase: SupabaseClient,
  params: {
    bookingId: string;
    customerId: string | null;
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    appointmentDate: string;
    appointmentTime: string;
    serviceId: string;
    serviceName: string;
    experience: "studio" | "mobile";
    serviceLocation: string;
    serviceCity: string;
    totalPrice: number;
    tipAmount: number;
    travelFee: number;
  }
): Promise<string | null> {
  try {
    const { data: existing, error: existErr } = await supabase
      .from("transactions")
      .select("id")
      .eq("booking_id", params.bookingId)
      .maybeSingle();

    if (existErr) {
      return null;
    }
    if (existing?.id) {
      return String(existing.id);
    }

    const txnId = "TXN-" + crypto.randomBytes(5).toString("hex").toUpperCase();
    const baseServicePrice = Math.max(
      0,
      Math.round((params.totalPrice - params.travelFee) * 100) / 100
    );

    const { error: insertErr } = await supabase.from("transactions").insert({
      id: txnId,
      booking_id: params.bookingId,
      customer_id: params.customerId,
      customer_name: params.customerName,
      customer_email: params.customerEmail,
      customer_phone: params.customerPhone,
      appointment_date: params.appointmentDate,
      transaction_date: params.appointmentDate,
      appointment_time: params.appointmentTime,
      service_booked_id: params.serviceId,
      service_booked_name: params.serviceName,
      actual_service_id: params.serviceId,
      actual_service_name: params.serviceName,
      additional_services: [],
      experience: params.experience,
      service_location: params.serviceLocation,
      service_city: params.serviceCity,
      original_price: params.totalPrice,
      final_service_price: baseServicePrice,
      travel_fee: params.travelFee,
      discount_amount: 0,
      tip_amount: params.tipAmount,
      gross_received: 0,
      net_received: 0,
      refund_amount: 0,
      actual_payment_method: null,
      payment_status: "unpaid" as PaymentStatus,
    });

    if (insertErr) {
      return null;
    }

    await appendFinancialAuditLog(supabase, {
      transactionId: txnId,
      bookingId: params.bookingId,
      entityType: "transaction",
      entityId: txnId,
      actionType: "transaction_created",
      actor: "system",
      previousValues: null,
      newValues: {
        bookingId: params.bookingId,
        originalPrice: params.totalPrice,
        requestedTip: params.tipAmount,
        paymentStatus: "unpaid",
      },
      note: "Initial unpaid ledger record created upon confirmed reservation.",
    });

    return txnId;
  } catch {
    return null;
  }
}
