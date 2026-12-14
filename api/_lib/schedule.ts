import type { ServiceRecord } from "./servicesCatalog.js";
import type { BusinessSettings } from "../../src/types/business.js";
import { DEFAULT_BUSINESS_SETTINGS } from "./settings.js";

export interface ExistingSlotBooking {
  id: string;
  experience: "studio" | "mobile";
  service_id: string;
  booking_date: string;
  booking_time: string;
  status: string;
  scheduled_minutes?: number;
  travel_buffer_snapshot?: number;
}

export interface TimeBlock {
  startMin: number;
  endMin: number;
}

export const MOBILE_TRAVEL_BUFFER_MIN = 30;

export const WEEKDAY_SLOTS = [
  "3:00 PM", "3:30 PM", "4:00 PM", "4:30 PM",
  "5:00 PM", "5:30 PM", "6:00 PM", "6:30 PM", "7:00 PM", "7:30 PM",
];

export const WEEKEND_SLOTS = [
  "10:00 AM", "10:30 AM", "11:00 AM", "11:30 AM",
  "12:00 PM", "12:30 PM", "1:00 PM", "1:30 PM", "2:00 PM", "2:30 PM",
  "5:00 PM", "5:30 PM", "6:00 PM", "6:30 PM", "7:00 PM", "7:30 PM",
];

export function formatMinutesToTimeStr(totalMinutes: number): string {
  const hrs24 = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  const period = hrs24 >= 12 ? "PM" : "AM";
  let hrs12 = hrs24 % 12;
  if (hrs12 === 0) hrs12 = 12;
  return `${hrs12}:${String(mins).padStart(2, "0")} ${period}`;
}

export function parseTimeToMinutes(timeStr: string): number | null {
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return null;

  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const period = match[3].toUpperCase();

  if (hours < 1 || hours > 12 || minutes < 0 || minutes > 59) return null;

  if (period === "AM") {
    if (hours === 12) hours = 0;
  } else {
    if (hours !== 12) hours += 12;
  }

  return hours * 60 + minutes;
}

export function getPacificNow(now: Date = new Date()): {
  dateIso: string;
  minutesFromMidnight: number;
} {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  const rawHour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");

  return {
    dateIso: `${year}-${month}-${day}`,
    minutesFromMidnight: hour * 60 + minute,
  };
}

export function isWeekendDate(dateIso: string): boolean {
  const dayOfWeek = new Date(`${dateIso}T12:00:00Z`).getUTCDay();
  return dayOfWeek === 0 || dayOfWeek === 6;
}

export function getBusinessBlocksForDate(
  dateIso: string,
  settings: BusinessSettings = DEFAULT_BUSINESS_SETTINGS
): TimeBlock[] {
  if (isWeekendDate(dateIso)) {
    return settings.weekendBlocks.length > 0
      ? settings.weekendBlocks
      : DEFAULT_BUSINESS_SETTINGS.weekendBlocks;
  }
  return settings.weekdayBlocks.length > 0
    ? settings.weekdayBlocks
    : DEFAULT_BUSINESS_SETTINGS.weekdayBlocks;
}

export function getCandidateSlotsForDate(
  dateIso: string,
  settings?: BusinessSettings
): string[] {
  if (!settings) {
    return isWeekendDate(dateIso) ? WEEKEND_SLOTS : WEEKDAY_SLOTS;
  }
  const blocks = getBusinessBlocksForDate(dateIso, settings);
  const slots: string[] = [];
  for (const block of blocks) {
    for (let m = block.startMin; m < block.endMin; m += 30) {
      slots.push(formatMinutesToTimeStr(m));
    }
  }
  return slots;
}

export function isDateBlockedBySettings(
  dateIso: string,
  settings: BusinessSettings = DEFAULT_BUSINESS_SETTINGS
): string | null {
  if (settings.blockedDates.includes(dateIso)) {
    return "This date is currently blocked on the studio calendar.";
  }
  const vac = settings.vacationRanges.find(
    (v) => dateIso >= v.startDate && dateIso <= v.endDate
  );
  if (vac) {
    return "The shop is closed on this date.";
  }
  return null;
}

export function fitsBusinessHours(
  dateIso: string,
  startMin: number,
  durationMin: number,
  settings: BusinessSettings = DEFAULT_BUSINESS_SETTINGS
): boolean {
  const endMin = startMin + durationMin;
  const blocks = getBusinessBlocksForDate(dateIso, settings);
  return blocks.some((b) => startMin >= b.startMin && endMin <= b.endMin);
}

export function intervalsOverlap(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number
): boolean {
  return aStart < bEnd && bStart < aEnd;
}

/**
 * Checks whether a candidate appointment overlaps an existing active booking.
 * Mobile appointments include a configurable travel buffer (default 30 min) before and after the service window.
 */
export function validDay(date: string, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const day = Date.parse(date + "T12:00:00Z");
  if (!Number.isFinite(day) || new Date(day).toISOString().slice(0, 10) !== date) return false;
  const delta = day - Date.parse(getPacificNow(now).dateIso + "T12:00:00Z");
  return delta >= 0 && delta <= 365 * 86400000;
}

export function isActiveSlotOccupyingStatus(status: string): boolean {
  return status === "pending" || status === "approved" || status === "completed";
}

export function evaluateSlotAvailability(params: {
  dateIso: string;
  timeStr: string;
  experience: "studio" | "mobile";
  durationMin: number;
  existingBookings: ExistingSlotBooking[];
  services: ServiceRecord[];
  settings?: BusinessSettings;
  now?: Date;
}): { available: boolean; reason?: string } {
  const {
    dateIso,
    timeStr,
    experience,
    durationMin,
    existingBookings,
    services,
    settings = DEFAULT_BUSINESS_SETTINGS,
    now,
  } = params;

  const dateBlocked = isDateBlockedBySettings(dateIso, settings);
  if (dateBlocked) {
    return { available: false, reason: dateBlocked };
  }

  const candidateSlots = getCandidateSlotsForDate(dateIso, settings);
  if (!candidateSlots.includes(timeStr)) {
    return { available: false, reason: "Selected time slot is outside business hours." };
  }

  const startMin = parseTimeToMinutes(timeStr);
  if (startMin === null) {
    return { available: false, reason: "Invalid time format." };
  }

  const bufferMin = experience === "mobile" ? settings.mobileTravelBufferMin : 0;
  const departure = startMin - bufferMin;
  const finish = startMin + durationMin + bufferMin;
  const blocked = settings.unavailableTimeSlots.some(slot => {
    if (slot.date !== dateIso) return false;
    const start = parseTimeToMinutes(slot.time);
    return start !== null && intervalsOverlap(departure, finish, start, start + 30);
  });
  if (blocked) return { available: false, reason: "This time is blocked on the calendar." };

  const pacificNow = getPacificNow(now);
  if (dateIso < pacificNow.dateIso) {
    return { available: false, reason: "Appointment date cannot be in the past." };
  }
  if (dateIso === pacificNow.dateIso && departure <= pacificNow.minutesFromMidnight) {
    return { available: false, reason: "Selected time slot has already passed today." };
  }

  if (!fitsBusinessHours(dateIso, departure, finish - departure, settings)) {
    return {
      available: false,
      reason: "This service duration extends past closing hours or into an unavailable break.",
    };
  }

  const durationByServiceId = new Map(services.map((s) => [s.id, s.durationMin]));


  for (const existing of existingBookings) {
    if (!isActiveSlotOccupyingStatus(existing.status)) continue;
    if (existing.booking_date !== dateIso) continue;

    const existingStart = parseTimeToMinutes(existing.booking_time);
    if (existingStart === null) continue;

    const existingDuration = existing.scheduled_minutes ?? durationByServiceId.get(existing.service_id) ?? 90;
    const travel = existing.experience === "mobile"
      ? existing.travel_buffer_snapshot ?? MOBILE_TRAVEL_BUFFER_MIN
      : 0;
    if (intervalsOverlap(departure, finish, existingStart - travel, existingStart + existingDuration + travel)) {
      return { available: false, reason: "This time overlaps another visit or its travel time." };
    }
  }

  return { available: true };
}

// Also serve the original /api/availability client with the current booking rules.
export function availableTimes(
  date: string,
  experience: "studio" | "mobile",
  durationMin: number,
  reserved: Pick<ExistingSlotBooking, "booking_time" | "experience" | "scheduled_minutes" | "travel_buffer_snapshot">[],
  now = new Date(),
  settings = DEFAULT_BUSINESS_SETTINGS
): string[] {
  if (!validDay(date, now)) return [];
  const existingBookings = reserved.map(row => ({
    ...row, booking_date: date, status: "approved", service_id: "", id: "",
  }));
  return getCandidateSlotsForDate(date, settings).filter(timeStr => evaluateSlotAvailability({
    dateIso: date, timeStr, experience, durationMin, existingBookings, services: [], settings, now,
  }).available);
}
