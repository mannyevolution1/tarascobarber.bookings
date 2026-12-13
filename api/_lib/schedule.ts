type Visit = "studio" | "mobile";
type Reserved = { booking_time: string; experience: Visit; scheduled_minutes: number };

function pacificClock(now: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).formatToParts(now);
  const value = (name: string) => parts.find(p => p.type === name)!.value;
  return {
    date: [value("year"), value("month"), value("day")].join("-"),
    minutes: Number(value("hour")) * 60 + Number(value("minute")),
  };
}

export function validDay(date: string, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const day = Date.parse(date + "T12:00:00Z");
  if (!Number.isFinite(day) || new Date(day).toISOString().slice(0,10) !== date) return false;
  const delta = day - Date.parse(pacificClock(now).date + "T12:00:00Z");
  return delta >= 0 && delta <= 365 * 86400000;
}

function windowFor(start: number, kind: Visit, duration: number) {
  if (!Number.isInteger(duration) || duration < 1 || duration > 600) throw new Error("Invalid service duration");
  const travel = kind === "mobile" ? 30 : 0;
  return { start: start - travel, end: start + duration + travel };
}

export function availableTimes(date: string, kind: Visit, duration: number,
                               reserved: Reserved[], now = new Date()): string[] {
  if (!validDay(date, now)) return [];
  const clock = pacificClock(now);
  const day = new Date(date + "T12:00:00Z").getUTCDay();
  const shifts = day === 0 || day === 6 ? [[600, 900], [1020, 1200]] : [[900, 1200]];
  const busy = reserved.map(row => {
    const parts = /^(1[012]|[1-9]):(00|30) (AM|PM)$/.exec(row.booking_time);
    if (!parts) throw new Error("Invalid stored booking time");
    const minutes = (Number(parts[1]) % 12) * 60 + Number(parts[2]) + (parts[3] === "PM" ? 720 : 0);
    return windowFor(minutes, row.experience, row.scheduled_minutes);
  });
  const times: string[] = [];
  for (const [open, close] of shifts) {
    for (let minute = open; minute < close; minute += 30) {
      const slot = windowFor(minute, kind, duration);
      if (slot.start < open || slot.end > close) continue;
      if (date === clock.date && slot.start <= clock.minutes) continue;
      if (busy.some(b => slot.start < b.end && b.start < slot.end)) continue;
      const hour = Math.floor(minute / 60);
      times.push((hour % 12 || 12) + (minute % 60 ? ":30" : ":00") + (hour < 12 ? " AM" : " PM"));
    }
  }
  return times;
}
