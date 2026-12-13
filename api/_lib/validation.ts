import { ServiceRecord } from "./servicesCatalog.js";

export type ExperienceType = "studio" | "mobile";
export type BookingStatus = "pending" | "approved" | "declined";

export interface ValidatedBookingInput {
  experience: ExperienceType;
  service: ServiceRecord;
  date: string;
  time: string;
  fullName: string;
  phone: string;
  email: string;
  notes: string | null;
  address: string | null;
  city: string | null;
  zipCode: string | null;
  idempotencyKey: string | null;
  totalPrice: number;
  travelFee: number;
}

const WEEKDAY_SLOTS = new Set([
  "3:00 PM", "3:30 PM", "4:00 PM", "4:30 PM",
  "5:00 PM", "5:30 PM", "6:00 PM", "6:30 PM", "7:00 PM", "7:30 PM",
]);

const WEEKEND_SLOTS = new Set([
  "10:00 AM", "10:30 AM", "11:00 AM", "11:30 AM",
  "12:00 PM", "12:30 PM", "1:00 PM", "1:30 PM", "2:00 PM", "2:30 PM",
  "5:00 PM", "5:30 PM", "6:00 PM", "6:30 PM", "7:00 PM", "7:30 PM",
]);

function getPacificTodayIso(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

function cleanString(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, maxLen);
}

function cleanMultilineString(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim()
    .slice(0, maxLen);
}

export function validateBookingPayload(
  rawBody: unknown,
  services: ServiceRecord[]
): { ok: true; data: ValidatedBookingInput } | { ok: false; errors: string[] } {
  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return { ok: false, errors: ["Invalid request payload."] };
  }

  const body = rawBody as Record<string, unknown>;
  const errors: string[] = [];

  const experience = body.experience;
  if (experience !== "studio" && experience !== "mobile") {
    errors.push("Experience style must be 'studio' or 'mobile'.");
  }

  const serviceId = cleanString(body.serviceId, 64);
  const service = services.find((s) => s.id === serviceId);
  if (!service) {
    errors.push("Selected barbering service is invalid.");
  }

  const date = cleanString(body.date, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    errors.push("Appointment date must be in YYYY-MM-DD format.");
  } else {
    const parsed = new Date(`${date}T12:00:00Z`);
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
      errors.push("Appointment date is not a valid calendar date.");
    } else {
      const todayIso = getPacificTodayIso();
      if (date < todayIso) {
        errors.push("Appointment date cannot be in the past.");
      }
      const maxDate = new Date(`${todayIso}T12:00:00Z`);
      maxDate.setUTCDate(maxDate.getUTCDate() + 365);
      if (parsed > maxDate) {
        errors.push("Appointment date must be within the next 12 months.");
      }
    }
  }

  const time = cleanString(body.time, 16);
  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const dayOfWeek = new Date(`${date}T12:00:00Z`).getUTCDay();
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
    const allowedSlots = isWeekend ? WEEKEND_SLOTS : WEEKDAY_SLOTS;
    if (!allowedSlots.has(time)) {
      errors.push("Selected time slot is unavailable for the chosen date.");
    }
  } else if (!time) {
    errors.push("Time slot is required.");
  }

  const fullName = cleanString(body.fullName, 100);
  if (fullName.length < 2) {
    errors.push("Full Name must be at least 2 characters.");
  }

  const phone = cleanString(body.phone, 25);
  const phoneDigits = phone.replace(/\D/g, "");
  if (phoneDigits.length < 10 || phoneDigits.length > 15) {
    errors.push("Please provide a valid 10-digit phone number.");
  }

  const emailRaw = cleanString(body.email, 254).toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!emailRaw || !emailRegex.test(emailRaw) || /[\r\n]/.test(emailRaw)) {
    errors.push("Please provide a valid email address.");
  }

  const notesClean = cleanMultilineString(body.notes, 1000);

  let address: string | null = null;
  let city: string | null = null;
  let zipCode: string | null = null;

  if (experience === "mobile") {
    address = cleanString(body.address, 200);
    city = cleanString(body.city, 100);
    zipCode = cleanString(body.zipCode, 10);

    if (address.length < 3) {
      errors.push("Street Address is required for mobile appointments.");
    }
    if (city.length < 2) {
      errors.push("City is required for mobile appointments.");
    }
    if (!/^\d{5}(-\d{4})?$/.test(zipCode)) {
      errors.push("A valid 5-digit ZIP Code is required for mobile appointments.");
    }
  }

  let idempotencyKey: string | null = null;
  if (typeof body.idempotencyKey === "string" && body.idempotencyKey.trim()) {
    const key = body.idempotencyKey.trim();
    if (/^[a-zA-Z0-9_-]{8,128}$/.test(key)) {
      idempotencyKey = key;
    } else {
      errors.push("Invalid idempotency key format.");
    }
  }

  if (errors.length > 0 || !service || (experience !== "studio" && experience !== "mobile")) {
    return { ok: false, errors };
  }

  const travelFee =
    experience === "mobile"
      ? Math.max(0, Number((service.priceMobile - service.priceComeToMe).toFixed(2)))
      : 0;
  const totalPrice =
    experience === "mobile" ? service.priceMobile : service.priceComeToMe;

  return {
    ok: true,
    data: {
      experience,
      service,
      date,
      time,
      fullName,
      phone,
      email: emailRaw,
      notes: notesClean || null,
      address,
      city,
      zipCode,
      idempotencyKey,
      totalPrice,
      travelFee,
    },
  };
}

export function isValidBookingId(id: unknown): id is string {
  return typeof id === "string" && /^BK-[A-Z0-9]{4,24}$/.test(id);
}

export function isValidBookingStatus(status: unknown): status is BookingStatus {
  return status === "pending" || status === "approved" || status === "declined";
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
