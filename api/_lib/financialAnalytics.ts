import type {
  AdditionalServiceItem,
  BookingStatus,
  ExperienceType,
  PaymentMethodType,
  PaymentStatus,
  TransactionRecord,
} from "../../src/types/business.js";
import { resolveAppointmentLocation } from "./settings.js";

export interface RawBookingForAnalytics {
  id: string;
  experience: ExperienceType;
  service_id: string;
  service_name: string;
  booking_date: string;
  booking_time: string;
  full_name: string;
  phone: string;
  email: string;
  address: string | null;
  city: string | null;
  zip_code: string | null;
  status: BookingStatus;
  total_price: number;
  requested_tip?: number;
  travel_fee: number;
  service_location?: string | null;
  service_city?: string | null;
  customer_id?: string | null;
  created_at: string;
}

export interface RawTransactionRow {
  id: string;
  booking_id: string | null;
  customer_id: string | null;
  customer_name: string;
  customer_email: string | null;
  customer_phone: string | null;
  appointment_date: string;
  transaction_date: string | null;
  appointment_time: string;
  service_booked_id: string;
  service_booked_name: string;
  actual_service_id: string;
  actual_service_name: string;
  additional_services: AdditionalServiceItem[] | null;
  experience: ExperienceType;
  service_location: string;
  service_city: string;
  original_price: number;
  final_service_price: number;
  travel_fee: number;
  discount_amount: number;
  tip_amount: number;
  gross_received: number;
  net_received: number;
  refund_amount: number;
  actual_payment_method: PaymentMethodType | null;
  payment_confirmation_ref: string | null;
  payment_status: PaymentStatus;
  payment_received_at: string | null;
  admin_notes: string | null;
  created_at: string;
  updated_at: string;
}

export function mapTransactionRow(row: RawTransactionRow): TransactionRecord {
  const addOns = Array.isArray(row.additional_services) ? row.additional_services : [];
  return {
    id: row.id,
    bookingId: row.booking_id,
    customerId: row.customer_id,
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    customerPhone: row.customer_phone,
    appointmentDate: row.appointment_date,
    transactionDate: row.transaction_date || row.appointment_date,
    appointmentTime: row.appointment_time,
    serviceBookedId: row.service_booked_id,
    serviceBookedName: row.service_booked_name,
    actualServiceId: row.actual_service_id,
    actualServiceName: row.actual_service_name,
    additionalServices: addOns.map((a) => ({
      id: String(a.id || ""),
      name: String(a.name || ""),
      price: Number(a.price || 0),
    })),
    experience: row.experience,
    serviceLocation: row.service_location,
    serviceCity: row.service_city,
    originalPrice: Number(row.original_price || 0),
    finalServicePrice: Number(row.final_service_price || 0),
    travelFee: Number(row.travel_fee || 0),
    discountAmount: Number(row.discount_amount || 0),
    tipAmount: Number(row.tip_amount || 0),
    grossReceived: Number(row.gross_received || 0),
    netReceived: Number(row.net_received || 0),
    refundAmount: Number(row.refund_amount || 0),
    actualPaymentMethod: row.actual_payment_method,
    paymentConfirmationRef: row.payment_confirmation_ref,
    paymentStatus: row.payment_status,
    paymentReceivedAt: row.payment_received_at,
    adminNotes: row.admin_notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function synthesizeTransactionFromLegacyBooking(
  b: RawBookingForAnalytics
): TransactionRecord {
  const loc = resolveAppointmentLocation({
    dateIso: b.booking_date,
    experience: b.experience,
    address: b.address,
    city: b.city,
    zipCode: b.zip_code,
  });
  const travelFee = Number(b.travel_fee || 0);
  const total = Number(b.total_price || 0);
  const baseService = Math.max(0, Math.round((total - travelFee) * 100) / 100);

  return {
    id: `LEGACY-${b.id}`,
    bookingId: b.id,
    customerId: b.customer_id ?? null,
    customerName: b.full_name,
    customerEmail: b.email,
    customerPhone: b.phone,
    appointmentDate: b.booking_date,
    transactionDate: b.booking_date,
    appointmentTime: b.booking_time,
    serviceBookedId: b.service_id,
    serviceBookedName: b.service_name || b.service_id,
    actualServiceId: b.service_id,
    actualServiceName: b.service_name || b.service_id,
    additionalServices: [],
    experience: b.experience,
    serviceLocation: b.service_location || loc.serviceLocation,
    serviceCity: b.service_city || loc.serviceCity,
    originalPrice: total,
    finalServicePrice: baseService,
    travelFee,
    discountAmount: 0,
    tipAmount: Number(b.requested_tip ?? 0),
    grossReceived: 0,
    netReceived: 0,
    refundAmount: 0,
    actualPaymentMethod: null,
    paymentConfirmationRef: null,
    paymentStatus: "unpaid",
    paymentReceivedAt: null,
    adminNotes: null,
    createdAt: b.created_at,
    updatedAt: b.created_at,
  };
}

export interface FinancialSummaryMetrics {
  projectedRevenue: number;
  completedServiceRevenue: number;
  grossCollectedRevenue: number;
  totalTips: number;
  totalTravelFeesCollected: number;
  totalDiscounts: number;
  totalRefunds: number;
  netCollections: number;
  outstandingBalance: number;
  byPaymentMethod: Record<PaymentMethodType, number>;
  byExperience: { studio: number; mobile: number };
}

export function roundCurrency(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

export function getTransactionExpectedTotal(t: TransactionRecord): number {
  const addOnSum = t.additionalServices.reduce((s, a) => s + Number(a.price || 0), 0);
  return Math.max(
    0,
    roundCurrency(t.finalServicePrice + addOnSum + t.travelFee - t.discountAmount)
  );
}

/**
 * Computes strictly separated financial buckets with zero double-counting.
 * Only actual paid/partially_paid transactions contribute to collected revenue.
 */
export function computeFinancialSummary(
  transactions: TransactionRecord[],
  bookingStatusById: Map<string, BookingStatus>
): FinancialSummaryMetrics {
  let projectedRevenue = 0;
  let completedServiceRevenue = 0;
  let grossCollectedRevenue = 0;
  let totalTips = 0;
  let totalTravelFeesCollected = 0;
  let totalDiscounts = 0;
  let totalRefunds = 0;
  let netCollections = 0;
  let outstandingBalance = 0;

  const byPaymentMethod: Record<PaymentMethodType, number> = {
    apple_pay: 0,
    zelle: 0,
    cash_app: 0,
  };
  const byExperience = { studio: 0, mobile: 0 };

  const seenTxnIds = new Set<string>();

  for (const t of transactions) {
    if (seenTxnIds.has(t.id)) continue;
    seenTxnIds.add(t.id);

    const bStatus = t.bookingId ? bookingStatusById.get(t.bookingId) : undefined;
    const isCancelled =
      bStatus === "cancelled" || bStatus === "declined" || bStatus === "no_show";

    const expected = getTransactionExpectedTotal(t);

    if (!isCancelled) {
      projectedRevenue += expected;
    }

    if (bStatus === "completed") {
      completedServiceRevenue += expected;
    }

    totalDiscounts += t.discountAmount;
    totalRefunds += t.refundAmount;

    const isCollected =
      t.paymentStatus === "paid" ||
      t.paymentStatus === "partially_paid" ||
      (t.paymentStatus === "refunded" && t.grossReceived > 0);

    if (isCollected) {
      grossCollectedRevenue += t.grossReceived;
      netCollections += t.netReceived;
      totalTips += t.tipAmount;

      if (t.experience === "mobile") {
        totalTravelFeesCollected += t.travelFee;
        byExperience.mobile += t.netReceived;
      } else {
        byExperience.studio += t.netReceived;
      }

      if (t.actualPaymentMethod && t.actualPaymentMethod in byPaymentMethod) {
        byPaymentMethod[t.actualPaymentMethod] += t.netReceived;
      }
    }

    if (!isCancelled && (t.paymentStatus === "unpaid" || t.paymentStatus === "partially_paid")) {
      const remaining = Math.max(0, expected + t.tipAmount - t.grossReceived);
      outstandingBalance += remaining;
    }
  }

  return {
    projectedRevenue: roundCurrency(projectedRevenue),
    completedServiceRevenue: roundCurrency(completedServiceRevenue),
    grossCollectedRevenue: roundCurrency(grossCollectedRevenue),
    totalTips: roundCurrency(totalTips),
    totalTravelFeesCollected: roundCurrency(totalTravelFeesCollected),
    totalDiscounts: roundCurrency(totalDiscounts),
    totalRefunds: roundCurrency(totalRefunds),
    netCollections: roundCurrency(netCollections),
    outstandingBalance: roundCurrency(outstandingBalance),
    byPaymentMethod: {
      apple_pay: roundCurrency(byPaymentMethod.apple_pay),
      zelle: roundCurrency(byPaymentMethod.zelle),
      cash_app: roundCurrency(byPaymentMethod.cash_app),
    },
    byExperience: {
      studio: roundCurrency(byExperience.studio),
      mobile: roundCurrency(byExperience.mobile),
    },
  };
}

export interface LocationBreakdownItem {
  locationKey: string;
  appointments: number;
  completedAppointments: number;
  projectedRevenue: number;
  collectedRevenue: number;
  travelFeesCollected: number;
  tipsCollected: number;
}

export function computeLocationAnalytics(
  transactions: TransactionRecord[],
  bookingStatusById: Map<string, BookingStatus>
): LocationBreakdownItem[] {
  const map = new Map<string, LocationBreakdownItem>();

  for (const t of transactions) {
    const bStatus = t.bookingId ? bookingStatusById.get(t.bookingId) : undefined;
    const isCancelled =
      bStatus === "cancelled" || bStatus === "declined" || bStatus === "no_show";

    const loc = resolveAppointmentLocation({
      dateIso: t.appointmentDate,
      experience: t.experience,
      city: t.serviceCity,
      address: t.serviceLocation,
    });
    const key = loc.locationCategory;

    const current = map.get(key) ?? {
      locationKey: key,
      appointments: 0,
      completedAppointments: 0,
      projectedRevenue: 0,
      collectedRevenue: 0,
      travelFeesCollected: 0,
      tipsCollected: 0,
    };

    current.appointments += 1;
    if (bStatus === "completed") {
      current.completedAppointments += 1;
    }

    const expected = getTransactionExpectedTotal(t);
    if (!isCancelled) {
      current.projectedRevenue = roundCurrency(current.projectedRevenue + expected);
    }

    if (t.paymentStatus !== "unpaid") {
      current.collectedRevenue = roundCurrency(current.collectedRevenue + t.netReceived);
      current.travelFeesCollected = roundCurrency(current.travelFeesCollected + t.travelFee);
      current.tipsCollected = roundCurrency(current.tipsCollected + t.tipAmount);
    }

    map.set(key, current);
  }

  return Array.from(map.values()).sort((a, b) => b.collectedRevenue - a.collectedRevenue);
}
