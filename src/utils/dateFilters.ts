export type DateRangePreset = "today" | "week" | "month" | "year" | "all" | "custom";

export function getPacificTodayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function getDateRangeBounds(
  preset: DateRangePreset,
  customStart?: string,
  customEnd?: string,
  now: Date = new Date()
): { startIso: string; endIso: string } {
  const today = getPacificTodayIso(now);

  if (preset === "today") {
    return { startIso: today, endIso: today };
  }

  if (preset === "week") {
    const dt = new Date(`${today}T12:00:00Z`);
    const day = dt.getUTCDay(); // 0=Sun
    const startIso = addDaysIso(today, -day);
    const endIso = addDaysIso(startIso, 6);
    return { startIso, endIso };
  }

  if (preset === "month") {
    const [y, m] = today.split("-");
    const lastDay = new Date(Date.UTC(Number(y), Number(m), 0)).getUTCDate();
    return {
      startIso: `${y}-${m}-01`,
      endIso: `${y}-${m}-${String(lastDay).padStart(2, "0")}`,
    };
  }

  if (preset === "year") {
    const y = today.slice(0, 4);
    return {
      startIso: `${y}-01-01`,
      endIso: `${y}-12-31`,
    };
  }

  if (preset === "custom") {
    return {
      startIso: customStart && /^\d{4}-\d{2}-\d{2}$/.test(customStart) ? customStart : "2000-01-01",
      endIso: customEnd && /^\d{4}-\d{2}-\d{2}$/.test(customEnd) ? customEnd : "2099-12-31",
    };
  }

  return { startIso: "2000-01-01", endIso: "2099-12-31" };
}

export function isDateInRange(dateIso: string, startIso: string, endIso: string): boolean {
  if (!dateIso) return false;
  return dateIso >= startIso && dateIso <= endIso;
}
