import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  BusinessSettings,
  ExperienceType,
  TimeBlockConfig,
  UnavailableSlotRule,
  VacationRange,
} from "../../src/types/business.js";

export const DEFAULT_BUSINESS_SETTINGS: BusinessSettings = {
  weekdayStudioLocation: "Long Beach, California",
  weekendStudioLocation: "Costa Mesa, California",
  weekdayStudioLabel: "Mon–Fri Studio · Long Beach, CA",
  weekendStudioLabel: "Sat–Sun Studio · Costa Mesa, CA",
  weekdayHoursLabel: "3:00 PM–8:00 PM",
  weekendHoursLabel: "10:00 AM–8:00 PM",
  weekendUnavailableLabel: "Unavailable: 3:00 PM–5:00 PM",
  weekdayBlocks: [{ startMin: 15 * 60, endMin: 20 * 60 }],
  weekendBlocks: [
    { startMin: 10 * 60, endMin: 15 * 60 },
    { startMin: 17 * 60, endMin: 20 * 60 },
  ],
  mobileServiceAreas: [
    "Orange County, CA",
    "Whittier, CA",
    "Norwalk, CA",
    "Long Beach, CA",
    "Costa Mesa, CA",
    "East Long Beach",
    "North Long Beach",
    "Downtown Long Beach",
    "Lakewood",
    "Bellflower",
    "Cerritos",
    "Downey",
    "Surrounding Areas",
  ],
  mobileTravelBufferMin: 30,
  defaultMobileTravelFee: 15,
  blockedDates: [],
  vacationRanges: [],
  unavailableTimeSlots: [],
};

export function isWeekendDateIso(dateIso: string): boolean {
  const dayOfWeek = new Date(`${dateIso}T12:00:00Z`).getUTCDay();
  return dayOfWeek === 0 || dayOfWeek === 6;
}

export function resolveAppointmentLocation(params: {
  dateIso: string;
  experience: ExperienceType;
  settings?: BusinessSettings;
  city?: string | null;
  address?: string | null;
  zipCode?: string | null;
}): { serviceLocation: string; serviceCity: string; locationCategory: string } {
  const settings = params.settings ?? DEFAULT_BUSINESS_SETTINGS;

  if (params.experience === "studio") {
    const weekend = isWeekendDateIso(params.dateIso);
    const location = weekend
      ? settings.weekendStudioLocation
      : settings.weekdayStudioLocation;
    return {
      serviceLocation: `Private Barber Studio (${location})`,
      serviceCity: location,
      locationCategory: weekend ? "Weekend Studio (Costa Mesa)" : "Weekday Studio (Long Beach)",
    };
  }

  const cityClean = (params.city || "").trim();
  const addressClean = (params.address || "").trim();
  const zipClean = (params.zipCode || "").trim();

  const parts = [addressClean, cityClean, zipClean].filter(Boolean);
  const fullDestination =
    parts.length > 0 ? parts.join(", ") : "Mobile Barber Service (Client Location)";

  const lowerCity = cityClean.toLowerCase();
  let locationCategory = "Mobile — Surrounding Areas";
  if (lowerCity.includes("long beach")) {
    locationCategory = "Mobile — Long Beach, CA";
  } else if (lowerCity.includes("whittier")) {
    locationCategory = "Mobile — Whittier, CA";
  } else if (lowerCity.includes("norwalk")) {
    locationCategory = "Mobile — Norwalk, CA";
  } else if (
    lowerCity.includes("costa mesa") ||
    lowerCity.includes("orange county") ||
    lowerCity.includes("santa ana") ||
    lowerCity.includes("irvine") ||
    lowerCity.includes("huntington") ||
    lowerCity.includes("newport") ||
    lowerCity.includes("anaheim") ||
    lowerCity.includes("garden grove") ||
    lowerCity.includes("fullerton") ||
    lowerCity.includes("fountain valley") ||
    lowerCity.includes("tustin") ||
    lowerCity.includes("westminster") ||
    lowerCity.includes("buena park") ||
    lowerCity.includes("cypress") ||
    lowerCity.includes("seal beach")
  ) {
    locationCategory = "Mobile — Orange County, CA";
  }

  return {
    serviceLocation: fullDestination,
    serviceCity: cityClean || "Mobile Service Area",
    locationCategory,
  };
}

function sanitizeTimeBlocks(
  raw: unknown,
  fallback: TimeBlockConfig[]
): TimeBlockConfig[] {
  if (!Array.isArray(raw) || raw.length === 0) return fallback;
  const cleaned: TimeBlockConfig[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const startMin = Number(obj.startMin);
    const endMin = Number(obj.endMin);
    if (
      Number.isInteger(startMin) &&
      Number.isInteger(endMin) &&
      startMin % 30 === 0 && endMin % 30 === 0 &&
      startMin >= 0 &&
      endMin <= 24 * 60 &&
      endMin > startMin
    ) {
      cleaned.push({ startMin, endMin });
    }
  }
  return cleaned.length > 0 ? cleaned : fallback;
}

export function normalizeBusinessSettings(raw: unknown): BusinessSettings {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return DEFAULT_BUSINESS_SETTINGS;
  }
  const obj = raw as Record<string, unknown>;

  const mobileServiceAreas = Array.isArray(obj.mobileServiceAreas)
    ? obj.mobileServiceAreas
        .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
        .map((s) => s.trim().slice(0, 80))
    : DEFAULT_BUSINESS_SETTINGS.mobileServiceAreas;

  const blockedDates = Array.isArray(obj.blockedDates)
    ? Array.from(
        new Set(
          obj.blockedDates.filter(
            (d): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)
          )
        )
      )
    : [];

  const vacationRanges: VacationRange[] = Array.isArray(obj.vacationRanges)
    ? obj.vacationRanges
        .filter((v): v is Record<string, unknown> => Boolean(v && typeof v === "object"))
        .map((v, idx) => ({
          id:
            typeof v.id === "string" && v.id.trim()
              ? v.id.trim().slice(0, 64)
              : `vac-${idx}`,
          startDate: typeof v.startDate === "string" ? v.startDate.trim() : "",
          endDate: typeof v.endDate === "string" ? v.endDate.trim() : "",
          label:
            typeof v.label === "string" && v.label.trim()
              ? v.label.trim().slice(0, 80)
              : "Vacation / Closed",
        }))
        .filter(
          (v) =>
            /^\d{4}-\d{2}-\d{2}$/.test(v.startDate) &&
            /^\d{4}-\d{2}-\d{2}$/.test(v.endDate) &&
            v.endDate >= v.startDate
        )
    : [];

  const unavailableTimeSlots: UnavailableSlotRule[] = Array.isArray(obj.unavailableTimeSlots)
    ? obj.unavailableTimeSlots
        .filter((u): u is Record<string, unknown> => Boolean(u && typeof u === "object"))
        .map((u, idx) => ({
          id:
            typeof u.id === "string" && u.id.trim()
              ? u.id.trim().slice(0, 64)
              : `slot-${idx}`,
          date: typeof u.date === "string" ? u.date.trim() : "",
          time: typeof u.time === "string" ? u.time.trim() : "",
          reason:
            typeof u.reason === "string" && u.reason.trim()
              ? u.reason.trim().slice(0, 120)
              : undefined,
        }))
        .filter((u) => /^\d{4}-\d{2}-\d{2}$/.test(u.date) && u.time.length > 0)
    : [];

  const bufferNum = Number(obj.mobileTravelBufferMin);
  const feeNum = Number(obj.defaultMobileTravelFee);

  return {
    weekdayStudioLocation:
      typeof obj.weekdayStudioLocation === "string" && obj.weekdayStudioLocation.trim()
        ? obj.weekdayStudioLocation.trim().slice(0, 120)
        : DEFAULT_BUSINESS_SETTINGS.weekdayStudioLocation,
    weekendStudioLocation:
      typeof obj.weekendStudioLocation === "string" && obj.weekendStudioLocation.trim()
        ? obj.weekendStudioLocation.trim().slice(0, 120)
        : DEFAULT_BUSINESS_SETTINGS.weekendStudioLocation,
    weekdayStudioLabel:
      typeof obj.weekdayStudioLabel === "string" && obj.weekdayStudioLabel.trim()
        ? obj.weekdayStudioLabel.trim().slice(0, 120)
        : DEFAULT_BUSINESS_SETTINGS.weekdayStudioLabel,
    weekendStudioLabel:
      typeof obj.weekendStudioLabel === "string" && obj.weekendStudioLabel.trim()
        ? obj.weekendStudioLabel.trim().slice(0, 120)
        : DEFAULT_BUSINESS_SETTINGS.weekendStudioLabel,
    weekdayHoursLabel:
      typeof obj.weekdayHoursLabel === "string" && obj.weekdayHoursLabel.trim()
        ? obj.weekdayHoursLabel.trim().slice(0, 80)
        : DEFAULT_BUSINESS_SETTINGS.weekdayHoursLabel,
    weekendHoursLabel:
      typeof obj.weekendHoursLabel === "string" && obj.weekendHoursLabel.trim()
        ? obj.weekendHoursLabel.trim().slice(0, 80)
        : DEFAULT_BUSINESS_SETTINGS.weekendHoursLabel,
    weekendUnavailableLabel:
      typeof obj.weekendUnavailableLabel === "string" && obj.weekendUnavailableLabel.trim()
        ? obj.weekendUnavailableLabel.trim().slice(0, 100)
        : DEFAULT_BUSINESS_SETTINGS.weekendUnavailableLabel,
    weekdayBlocks: sanitizeTimeBlocks(
      obj.weekdayBlocks,
      DEFAULT_BUSINESS_SETTINGS.weekdayBlocks
    ),
    weekendBlocks: sanitizeTimeBlocks(
      obj.weekendBlocks,
      DEFAULT_BUSINESS_SETTINGS.weekendBlocks
    ),
    mobileServiceAreas:
      mobileServiceAreas.length > 0
        ? mobileServiceAreas
        : DEFAULT_BUSINESS_SETTINGS.mobileServiceAreas,
    mobileTravelBufferMin:
      Number.isFinite(bufferNum) && bufferNum >= 0 && bufferNum <= 180
        ? Math.round(bufferNum)
        : DEFAULT_BUSINESS_SETTINGS.mobileTravelBufferMin,
    defaultMobileTravelFee:
      Number.isFinite(feeNum) && feeNum >= 0 && feeNum <= 500
        ? Math.round(feeNum * 100) / 100
        : DEFAULT_BUSINESS_SETTINGS.defaultMobileTravelFee,
    blockedDates,
    vacationRanges,
    unavailableTimeSlots,
  };
}

export function toPublicBusinessSettings(settings: BusinessSettings): BusinessSettings {
  return {
    ...settings,
    vacationRanges: settings.vacationRanges.map(range => ({ ...range, label: "Closed" })),
    unavailableTimeSlots: settings.unavailableTimeSlots.map(({ id, date, time }) => ({ id, date, time })),
  };
}

export async function getActiveBusinessSettings(
  supabase: SupabaseClient | null
): Promise<BusinessSettings> {
  if (!supabase) return DEFAULT_BUSINESS_SETTINGS;

  try {
    const { data, error } = await supabase
      .from("business_settings")
      .select("settings")
      .eq("id", "default")
      .maybeSingle();

    if (error || !data?.settings) {
      return DEFAULT_BUSINESS_SETTINGS;
    }

    return normalizeBusinessSettings(data.settings);
  } catch {
    return DEFAULT_BUSINESS_SETTINGS;
  }
}
