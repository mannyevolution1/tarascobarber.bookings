import { useState, useEffect } from "react";
import type { BusinessSettings } from "../types/business";

export const DEFAULT_PUBLIC_SETTINGS: BusinessSettings = {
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

export function useBusinessSettings() {
  const [settings, setSettings] = useState<BusinessSettings>(DEFAULT_PUBLIC_SETTINGS);

  useEffect(() => {
    let active = true;
    const loadSettings = async () => {
      try {
        const res = await fetch("/api/settings");
        if (!res.ok) return;
        const data = await res.json();
        if (active && data.settings) {
          setSettings(data.settings as BusinessSettings);
        }
      } catch {
        // Keep defaults on transient network issue
      }
    };

    loadSettings();
    window.addEventListener("settings_updated", loadSettings);
    return () => {
      active = false;
      window.removeEventListener("settings_updated", loadSettings);
    };
  }, []);

  return settings;
}
