export type ExperienceType = "studio" | "mobile";

export type PaymentMethodType = "apple_pay" | "zelle" | "cash_app";

export type BookingStatus =
  | "pending"
  | "approved"
  | "declined"
  | "completed"
  | "cancelled"
  | "no_show";

export type PaymentStatus = "unpaid" | "paid" | "partially_paid" | "refunded";

export interface VacationRange {
  id: string;
  startDate: string;
  endDate: string;
  label: string;
}

export interface UnavailableSlotRule {
  id: string;
  date: string;
  time: string;
  reason?: string;
}

export interface TimeBlockConfig {
  startMin: number;
  endMin: number;
}

export interface BusinessSettings {
  weekdayStudioLocation: string;
  weekendStudioLocation: string;
  weekdayStudioLabel: string;
  weekendStudioLabel: string;
  weekdayHoursLabel: string;
  weekendHoursLabel: string;
  weekendUnavailableLabel: string;
  weekdayBlocks: TimeBlockConfig[];
  weekendBlocks: TimeBlockConfig[];
  mobileServiceAreas: string[];
  mobileTravelBufferMin: number;
  defaultMobileTravelFee: number;
  blockedDates: string[];
  vacationRanges: VacationRange[];
  unavailableTimeSlots: UnavailableSlotRule[];
}

export interface AdditionalServiceItem {
  id: string;
  name: string;
  price: number;
}

export interface TransactionRecord {
  id: string;
  bookingId: string | null;
  customerId: string | null;
  customerName: string;
  customerEmail: string | null;
  customerPhone: string | null;
  appointmentDate: string;
  transactionDate: string;
  appointmentTime: string;
  serviceBookedId: string;
  serviceBookedName: string;
  actualServiceId: string;
  actualServiceName: string;
  additionalServices: AdditionalServiceItem[];
  experience: ExperienceType;
  serviceLocation: string;
  serviceCity: string;
  originalPrice: number;
  finalServicePrice: number;
  travelFee: number;
  discountAmount: number;
  tipAmount: number;
  grossReceived: number;
  netReceived: number;
  refundAmount: number;
  actualPaymentMethod: PaymentMethodType | null;
  paymentConfirmationRef: string | null;
  paymentStatus: PaymentStatus;
  paymentReceivedAt: string | null;
  adminNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerProfile {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  preferredPaymentMethod: PaymentMethodType | null;
  privateNotes: string | null;
  totalVisits: number;
  completedVisits: number;
  upcomingVisits: number;
  cancelledVisits: number;
  totalSpent: number;
  totalTips: number;
  outstandingBalance: number;
  preferredServices: string[];
  lastAppointmentDate: string | null;
  upcomingAppointmentDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  transactionId: string | null;
  bookingId: string | null;
  entityType: string;
  entityId: string;
  actionType: string;
  actor: string;
  previousValues: Record<string, unknown> | null;
  newValues: Record<string, unknown> | null;
  note: string | null;
  createdAt: string;
}

export const ACCEPTED_PAYMENT_METHODS: Array<{
  id: PaymentMethodType;
  label: string;
}> = [
  { id: "apple_pay", label: "Apple Pay" },
  { id: "zelle", label: "Zelle" },
  { id: "cash_app", label: "Cash App" },
];

export function formatPaymentMethodLabel(method: string | null | undefined): string {
  if (!method) return "Not Recorded";
  if (method === "apple_pay") return "Apple Pay";
  if (method === "zelle") return "Zelle";
  if (method === "cash_app") return "Cash App";
  return method;
}
