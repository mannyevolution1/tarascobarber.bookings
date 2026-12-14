import { useState } from "react";
import { Settings, Plus, Trash2, CheckCircle2, MapPin, CalendarOff, Clock } from "lucide-react";
import type { BusinessSettings } from "../../types/business";

interface AdminSettingsProps {
  settings: BusinessSettings;
  authToken: string;
  onSaved: (next: BusinessSettings) => void;
  onError: (msg: string) => void;
}

export default function AdminSettings({
  settings,
  authToken,
  onSaved,
  onError,
}: AdminSettingsProps) {
  const [draft, setDraft] = useState<BusinessSettings>(settings);
  const [newArea, setNewArea] = useState("");
  const [newBlockedDate, setNewBlockedDate] = useState("");
  const [vacLabel, setVacLabel] = useState("");
  const [vacStart, setVacStart] = useState("");
  const [vacEnd, setVacEnd] = useState("");
  const [slotDate, setSlotDate] = useState("");
  const [slotTime, setSlotTime] = useState("4:00 PM");
  const [slotReason, setSlotReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");

  function timeLabel(minutes: number) {
    const hour = Math.floor(minutes / 60);
    return `${hour % 12 || 12}:${minutes % 60 ? "30" : "00"} ${hour < 12 ? "AM" : "PM"}`;
  }

  function shiftEditor(key: "weekdayBlocks" | "weekendBlocks", index: number, label: string) {
    const block = draft[key][index];
    if (!block) return null;
    return (
      <fieldset className="grid grid-cols-2 gap-3">
        <legend className="mb-1 font-mono text-white/70">{label} · Pacific time</legend>
        {(["startMin", "endMin"] as const).map(field => (
          <select key={field} aria-label={label + (field === "startMin" ? " opening" : " closing")}
            className="bg-[#111111] border border-white/10 px-3 py-2 text-white"
            value={block[field]}
            onChange={event => {
              const minutes = Number(event.target.value);
              setDraft(current => ({
                ...current,
                [key]: current[key].map((shift, i) => i === index ? { ...shift, [field]: minutes } : shift),
              }));
            }}>
            {Array.from({ length: 48 }, (_, i) => (
              <option key={i} value={i * 30}>{timeLabel(i * 30)}</option>
            ))}
          </select>
        ))}
      </fieldset>
    );
  }

  const handleSave = async () => {
    if (saving) return;
    const [week] = draft.weekdayBlocks;
    const [first, last] = draft.weekendBlocks;
    if (!week || !first || !last || week.startMin >= week.endMin ||
        first.startMin >= first.endMin || last.startMin >= last.endMin || last.startMin <= first.endMin) {
      onError("Check opening and closing times. Leave a break between the two weekend shifts.");
      return;
    }
    const settings = {
      ...draft,
      weekdayHoursLabel: `${timeLabel(week.startMin)}–${timeLabel(week.endMin)}`,
      weekendHoursLabel: `${timeLabel(first.startMin)}–${timeLabel(last.endMin)}`,
      weekendUnavailableLabel: `Unavailable: ${timeLabel(first.endMin)}–${timeLabel(last.startMin)}`,
    };
    setSaving(true);
    setSavedMsg("");
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ settings }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.settings) {
        onError(data.error || "Failed to save business settings.");
        return;
      }
      setDraft(data.settings);
      onSaved(data.settings);
      window.dispatchEvent(new Event("settings_updated"));
      setSavedMsg("Business hours, locations & availability saved to database.");
      setTimeout(() => setSavedMsg(""), 3500);
    } catch {
      onError("Network error while saving business settings.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 pb-4 border-b border-white/10">
        <div>
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            <Settings className="w-5 h-5 text-[#B11226]" />
            Business Locations, Hours &amp; Availability
          </h3>
          <p className="text-xs text-[#A1A1A1] mt-1">
            Changes sync immediately to the booking flow, location cards, availability engine, and automated email confirmations.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="px-6 py-3 bg-[#B11226] hover:bg-[#D11A2A] disabled:opacity-50 text-white text-xs font-bold uppercase tracking-widest min-h-[44px]"
        >
          {saving ? "Saving Settings..." : "Save Business Settings"}
        </button>
      </div>

      {savedMsg && (
        <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-mono flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}

      {/* Locations & Hours */}
      <div className="grid lg:grid-cols-2 gap-6 text-xs">
        <div className="bg-[#0B0B0B] border border-white/5 p-5 space-y-4">
          <h4 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#B11226]" />
            In-Studio Locations &amp; Schedules
          </h4>

          <div>
            <label className="block text-[10px] font-mono uppercase text-white/50 mb-1">
              Weekday Studio City (Monday – Friday)
            </label>
            <input
              type="text"
              value={draft.weekdayStudioLocation}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  weekdayStudioLocation: e.target.value,
                  weekdayStudioLabel: `${e.target.value} (Weekday Studio)`,
                }))
              }
              className="w-full bg-[#111111] border border-white/10 text-white px-3 py-2.5 outline-none"
            />
          </div>

          {shiftEditor("weekdayBlocks", 0, "Weekday hours")}

          <div>
            <label className="block text-[10px] font-mono uppercase text-white/50 mb-1">
              Weekend Studio City (Saturday – Sunday)
            </label>
            <input
              type="text"
              value={draft.weekendStudioLocation}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  weekendStudioLocation: e.target.value,
                  weekendStudioLabel: `${e.target.value} (Weekend Studio)`,
                }))
              }
              className="w-full bg-[#111111] border border-white/10 text-white px-3 py-2.5 outline-none"
            />
          </div>

          {shiftEditor("weekendBlocks", 0, "Weekend first shift")}
          {shiftEditor("weekendBlocks", 1, "Weekend second shift")}
        </div>

        {/* Mobile Buffer, Travel Fee & Coverage Areas */}
        <div className="bg-[#0B0B0B] border border-white/5 p-5 space-y-4">
          <h4 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#B11226]" />
            Mobile Dispatch &amp; Coverage Areas
          </h4>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-mono uppercase text-white/50 mb-1">
                Mobile Travel Buffer (Minutes)
              </label>
              <input
                type="number"
                min={0}
                max={120}
                value={draft.mobileTravelBufferMin}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, mobileTravelBufferMin: Number(e.target.value) }))
                }
                className="w-full bg-[#111111] border border-white/10 text-white px-3 py-2.5 font-mono outline-none"
              />
            </div>
            <p className="self-center text-white/70">Set travel fees per service under Services &amp; Pricing using the mobile rate.</p>
          </div>

          <div className="p-3 bg-[#111111] border border-white/5 text-[11px] text-white/60 leading-relaxed">
            Customer-facing accepted payment methods are informational only (<span className="text-white font-semibold">Apple Pay, Zelle, Cash App</span>) and paid directly at time of service.
          </div>

          {/* Mobile Service Areas */}
          <div>
            <label className="block text-[10px] font-mono uppercase text-white/50 mb-2">
              Supported Mobile Coverage Areas
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2.5 max-h-28 overflow-y-auto">
              {draft.mobileServiceAreas.map((area) => (
                <span
                  key={area}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#111111] border border-white/10 text-[11px] text-white"
                >
                  {area}
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((p) => ({
                        ...p,
                        mobileServiceAreas: p.mobileServiceAreas.filter((a) => a !== area),
                      }))
                    }
                    className="text-white/40 hover:text-[#B11226]"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newArea}
                onChange={(e) => setNewArea(e.target.value)}
                placeholder="Add city or area (e.g. Buena Park, CA)"
                className="flex-1 bg-[#111111] border border-white/10 px-3 py-2 text-white outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newArea.trim()) return;
                  if (!draft.mobileServiceAreas.includes(newArea.trim())) {
                    setDraft((p) => ({
                      ...p,
                      mobileServiceAreas: [...p.mobileServiceAreas, newArea.trim()],
                    }));
                  }
                  setNewArea("");
                }}
                className="px-3 py-2 bg-[#1a1a1a] hover:bg-[#B11226] border border-white/10 text-white flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Blocked Dates, Vacations & Unavailable Slots */}
      <div className="grid lg:grid-cols-3 gap-6 text-xs">
        {/* Blocked Dates */}
        <div className="bg-[#0B0B0B] border border-white/5 p-5 space-y-4">
          <h4 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <CalendarOff className="w-4 h-4 text-[#B11226]" />
            Blocked Specific Dates
          </h4>
          <div className="flex gap-2">
            <input
              type="date"
              value={newBlockedDate}
              onChange={(e) => setNewBlockedDate(e.target.value)}
              className="flex-1 bg-[#111111] border border-white/10 px-3 py-2 text-white font-mono outline-none"
            />
            <button
              type="button"
              onClick={() => {
                if (!newBlockedDate) return;
                if (!draft.blockedDates.includes(newBlockedDate)) {
                  setDraft((p) => ({
                    ...p,
                    blockedDates: [...p.blockedDates, newBlockedDate].sort(),
                  }));
                }
                setNewBlockedDate("");
              }}
              className="px-3 py-2 bg-[#B11226] text-white font-bold uppercase"
            >
              Block
            </button>
          </div>
          <div className="space-y-2 max-h-44 overflow-y-auto">
            {draft.blockedDates.map((d) => (
              <div
                key={d}
                className="flex justify-between items-center bg-[#111111] border border-white/5 px-3 py-2 font-mono"
              >
                <span className="text-white">{d}</span>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((p) => ({
                      ...p,
                      blockedDates: p.blockedDates.filter((x) => x !== d),
                    }))
                  }
                  className="text-red-400 hover:text-red-300"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Vacation Ranges */}
        <div className="bg-[#0B0B0B] border border-white/5 p-5 space-y-4">
          <h4 className="text-sm font-bold text-white uppercase tracking-wider">
            Vacation / Closure Ranges
          </h4>
          <div className="space-y-2">
            <input
              type="text"
              placeholder="Reason (e.g. Holiday Break)"
              value={vacLabel}
              onChange={(e) => setVacLabel(e.target.value)}
              className="w-full bg-[#111111] border border-white/10 px-3 py-2 text-white outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={vacStart}
                onChange={(e) => setVacStart(e.target.value)}
                className="bg-[#111111] border border-white/10 px-2 py-2 text-white font-mono outline-none"
              />
              <input
                type="date"
                value={vacEnd}
                onChange={(e) => setVacEnd(e.target.value)}
                className="bg-[#111111] border border-white/10 px-2 py-2 text-white font-mono outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                if (!vacStart || !vacEnd) return;
                setDraft((p) => ({
                  ...p,
                  vacationRanges: [
                    ...p.vacationRanges,
                    {
                      id: `vac-${Date.now()}`,
                      startDate: vacStart,
                      endDate: vacEnd,
                      label: vacLabel.trim() || "Closed",
                    },
                  ],
                }));
                setVacLabel("");
                setVacStart("");
                setVacEnd("");
              }}
              className="w-full py-2 bg-[#1a1a1a] hover:bg-[#B11226] border border-white/10 text-white uppercase font-bold"
            >
              Add Closure Range
            </button>
          </div>
          <div className="space-y-2 max-h-36 overflow-y-auto">
            {draft.vacationRanges.map((v) => (
              <div
                key={v.id}
                className="flex justify-between items-center bg-[#111111] border border-white/5 px-3 py-2"
              >
                <div>
                  <span className="text-white font-semibold block">{v.label}</span>
                  <span className="text-[10px] font-mono text-white/50">
                    {v.startDate} → {v.endDate}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((p) => ({
                      ...p,
                      vacationRanges: p.vacationRanges.filter((x) => x.id !== v.id),
                    }))
                  }
                  className="text-red-400 hover:text-red-300"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Specific Unavailable Time Slots */}
        <div className="bg-[#0B0B0B] border border-white/5 p-5 space-y-4">
          <h4 className="text-sm font-bold text-white uppercase tracking-wider">
            Unavailable Time Slot Overrides
          </h4>
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={slotDate}
                onChange={(e) => setSlotDate(e.target.value)}
                className="bg-[#111111] border border-white/10 px-2 py-2 text-white font-mono outline-none"
              />
              <input
                type="text"
                value={slotTime}
                onChange={(e) => setSlotTime(e.target.value)}
                placeholder="4:00 PM"
                className="bg-[#111111] border border-white/10 px-2 py-2 text-white font-mono outline-none"
              />
            </div>
            <input
              type="text"
              value={slotReason}
              onChange={(e) => setSlotReason(e.target.value)}
              placeholder="Optional note (e.g. Private Event)"
              className="w-full bg-[#111111] border border-white/10 px-3 py-2 text-white outline-none"
            />
            <button
              type="button"
              onClick={() => {
                if (!slotDate || !slotTime.trim()) return;
                setDraft((p) => ({
                  ...p,
                  unavailableTimeSlots: [
                    ...p.unavailableTimeSlots,
                    {
                      id: `slot-${Date.now()}`,
                      date: slotDate,
                      time: slotTime.trim(),
                      reason: slotReason.trim() || "Blocked by Barber",
                    },
                  ],
                }));
                setSlotDate("");
                setSlotReason("");
              }}
              className="w-full py-2 bg-[#1a1a1a] hover:bg-[#B11226] border border-white/10 text-white uppercase font-bold"
            >
              Block Time Slot
            </button>
          </div>
          <div className="space-y-2 max-h-36 overflow-y-auto">
            {draft.unavailableTimeSlots.map((u) => (
              <div
                key={u.id}
                className="flex justify-between items-center bg-[#111111] border border-white/5 px-3 py-2"
              >
                <div>
                  <span className="text-white font-mono block">
                    {u.date} @ {u.time}
                  </span>
                  {u.reason && <span className="text-[10px] text-white/45">{u.reason}</span>}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((p) => ({
                      ...p,
                      unavailableTimeSlots: p.unavailableTimeSlots.filter((x) => x.id !== u.id),
                    }))
                  }
                  className="text-red-400 hover:text-red-300"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
