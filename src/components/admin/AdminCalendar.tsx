import { useState, useMemo } from "react";
import { ChevronLeft, ChevronRight, Clock, MapPin, DollarSign, Ban } from "lucide-react";
import type { Booking } from "../../data";
import type { BusinessSettings, TransactionRecord } from "../../types/business";
import { getPacificTodayIso } from "../../utils/dateFilters";

interface AdminCalendarProps {
  bookings: Booking[];
  transactions: TransactionRecord[];
  settings: BusinessSettings;
  onOpenPaymentModal: (txn: TransactionRecord) => void;
}

export default function AdminCalendar({
  bookings,
  transactions,
  settings,
  onOpenPaymentModal,
}: AdminCalendarProps) {
  const todayIso = getPacificTodayIso();
  const [viewMonth, setViewMonth] = useState(todayIso.slice(0, 7)); // YYYY-MM
  const [selectedDay, setSelectedDay] = useState(todayIso);

  const [yearNum, monthNum] = viewMonth.split("-").map(Number);

  const calendarDays = useMemo(() => {
    const firstDay = new Date(Date.UTC(yearNum, monthNum - 1, 1));
    const startWeekday = firstDay.getUTCDay();
    const daysInMonth = new Date(Date.UTC(yearNum, monthNum, 0)).getUTCDate();

    const cells: Array<{ iso: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < startWeekday; i++) {
      cells.push({ iso: null, dayNum: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${viewMonth}-${String(d).padStart(2, "0")}`;
      cells.push({ iso, dayNum: d });
    }
    return cells;
  }, [viewMonth, yearNum, monthNum]);

  const bookingsByDay = useMemo(() => {
    const map = new Map<string, Booking[]>();
    for (const b of bookings) {
      if (b.status === "cancelled" || b.status === "declined") continue;
      const list = map.get(b.date) ?? [];
      list.push(b);
      map.set(b.date, list);
    }
    return map;
  }, [bookings]);

  const txnByBooking = useMemo(() => {
    const map = new Map<string, TransactionRecord>();
    for (const t of transactions) {
      if (t.bookingId) map.set(t.bookingId, t);
    }
    return map;
  }, [transactions]);

  const shiftMonth = (delta: number) => {
    const d = new Date(Date.UTC(yearNum, monthNum - 1 + delta, 1));
    setViewMonth(d.toISOString().slice(0, 7));
  };

  const monthLabel = new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(new Date(Date.UTC(yearNum, monthNum - 1, 1)));

  const dayList = bookingsByDay.get(selectedDay) ?? [];
  const isBlocked = settings.blockedDates.includes(selectedDay);
  const vacation = settings.vacationRanges.find(
    (v) => selectedDay >= v.startDate && selectedDay <= v.endDate
  );

  return (
    <div className="grid lg:grid-cols-3 gap-6">
      {/* Monthly Grid */}
      <div className="lg:col-span-2 bg-[#0B0B0B] border border-white/5 p-5 sm:p-6">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-xl font-anton text-white uppercase tracking-wider">{monthLabel}</h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="p-2 bg-[#111111] border border-white/10 text-white hover:border-[#B11226] min-w-[40px] min-h-[40px] flex items-center justify-center"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMonth(todayIso.slice(0, 7));
                setSelectedDay(todayIso);
              }}
              className="px-3 py-2 bg-[#111111] border border-white/10 text-xs font-mono uppercase text-white hover:border-[#B11226] min-h-[40px]"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="p-2 bg-[#111111] border border-white/10 text-white hover:border-[#B11226] min-w-[40px] min-h-[40px] flex items-center justify-center"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5 text-center text-[10px] font-mono uppercase text-white/40 mb-2">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <div key={d} className="py-1">
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {calendarDays.map((cell, idx) => {
            if (!cell.iso) {
              return <div key={`empty-${idx}`} className="h-16 sm:h-20 bg-[#070707]/50" />;
            }
            const count = (bookingsByDay.get(cell.iso) ?? []).length;
            const blocked =
              settings.blockedDates.includes(cell.iso) ||
              settings.vacationRanges.some(
                (v) => cell.iso! >= v.startDate && cell.iso! <= v.endDate
              );
            const isSelected = selectedDay === cell.iso;
            const isToday = todayIso === cell.iso;

            return (
              <button
                type="button"
                key={cell.iso}
                onClick={() => setSelectedDay(cell.iso!)}
                className={`h-16 sm:h-20 p-2 border text-left flex flex-col justify-between transition-colors ${
                  isSelected
                    ? "border-[#B11226] bg-[#B11226]/10"
                    : blocked
                    ? "border-white/5 bg-[#120809] opacity-65"
                    : "border-white/5 bg-[#111111]/40 hover:border-white/20"
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      isToday ? "text-[#B11226] font-black" : "text-white/85"
                    }`}
                  >
                    {cell.dayNum}
                  </span>
                  {blocked && <Ban className="w-3 h-3 text-red-400" />}
                </div>
                {count > 0 && (
                  <span className="text-[10px] font-mono text-white bg-[#B11226] px-1.5 py-0.5 w-fit tabular-nums">
                    {count} {count === 1 ? "appt" : "appts"}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Day Agenda */}
      <div className="bg-[#0B0B0B] border border-white/5 p-5 sm:p-6 space-y-4">
        <div className="border-b border-white/10 pb-3">
          <span className="text-[10px] font-mono uppercase tracking-widest text-[#B11226] block">
            Pacific Time Agenda
          </span>
          <h4 className="text-lg font-bold text-white font-mono">{selectedDay}</h4>
          {(isBlocked || vacation) && (
            <p className="text-xs text-red-400 mt-1">
              Blocked: {vacation ? vacation.label : "Unavailable Day"}
            </p>
          )}
        </div>

        {dayList.length === 0 ? (
          <div className="py-12 text-center text-xs text-white/45 font-mono">
            No active appointments scheduled for {selectedDay}.
          </div>
        ) : (
          <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
            {dayList.map((b) => {
              const txn = txnByBooking.get(b.id);
              return (
                <div
                  key={b.id}
                  className="p-3.5 bg-[#111111] border border-white/5 space-y-2 text-xs"
                >
                  <div className="flex justify-between items-center">
                    <span className="font-mono font-bold text-[#B11226] flex items-center gap-1 tabular-nums">
                      <Clock className="w-3 h-3" /> {b.time}
                    </span>
                    <span className="font-mono text-[10px] uppercase text-white/50">
                      {b.status}
                    </span>
                  </div>
                  <p className="font-bold text-white text-sm">{b.fullName}</p>
                  <p className="text-white/75">{b.serviceName || b.serviceId}</p>
                  <p className="text-[11px] text-white/45 flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-[#B11226]" />
                    {b.serviceLocation || (b.experience === "studio" ? "Studio" : "Mobile")}
                  </p>
                  {txn && (
                    <button
                      type="button"
                      onClick={() => onOpenPaymentModal(txn)}
                      className="w-full mt-2 py-2 bg-[#0B0B0B] hover:bg-[#B11226] border border-white/10 text-white text-[10px] uppercase tracking-wider font-mono flex items-center justify-center gap-1"
                    >
                      <DollarSign className="w-3 h-3" />
                      {txn.paymentStatus === "paid" ? `Paid ($${txn.netReceived.toFixed(2)})` : "Record Payment"}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
