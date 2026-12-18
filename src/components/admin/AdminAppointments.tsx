import { useState, useMemo } from "react";
import {
  Search, Check, X, Calendar, DollarSign, RefreshCw,
  Download, UserX, StickyNote, Clock, MapPin, CheckCircle2
} from "lucide-react";
import type { Booking, Service } from "../../data";
import {
  formatPaymentMethodLabel,
  type BookingStatus,
  type BusinessSettings,
  type TransactionRecord,
} from "../../types/business";
import { downloadCsvReport, downloadPdfReport } from "../../utils/exports";

interface AdminAppointmentsProps {
  bookings: Booking[];
  transactions: TransactionRecord[];
  services: Service[];
  settings: BusinessSettings;
  authToken: string;
  loading: boolean;
  onRefresh: () => void;
  onBookingUpdated: (b: Booking) => void;
  onOpenPaymentModal: (txn: TransactionRecord) => void;
  onError: (msg: string) => void;
}

export default function AdminAppointments({
  bookings,
  transactions,
  services,
  authToken,
  loading,
  onRefresh,
  onBookingUpdated,
  onOpenPaymentModal,
  onError,
}: AdminAppointmentsProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [expFilter, setExpFilter] = useState<string>("all");
  const [paymentFilter, setPaymentFilter] = useState<string>("all");
  const [dateFilter, setDateFilter] = useState<string>("");

  const [busyId, setBusyId] = useState<string | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<Booking | null>(null);
  const [newDate, setNewDate] = useState("");
  const [newTime, setNewTime] = useState("");
  const [newExperience, setNewExperience] = useState<"studio" | "mobile">("studio");
  const [newServiceId, setNewServiceId] = useState("");
  const [availSlots, setAvailSlots] = useState<Array<{ time: string; available: boolean; reason?: string }>>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);

  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");

  const txnByBookingId = useMemo(() => {
    const map = new Map<string, TransactionRecord>();
    for (const t of transactions) {
      if (t.bookingId) map.set(t.bookingId, t);
    }
    return map;
  }, [transactions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookings.filter((b) => {
      const txn = txnByBookingId.get(b.id);
      if (statusFilter !== "all") {
        if (statusFilter === "cancelled") {
          if (b.status !== "cancelled" && b.status !== "declined") return false;
        } else if (b.status !== statusFilter) {
          return false;
        }
      }
      if (expFilter !== "all" && b.experience !== expFilter) return false;
      if (dateFilter && b.date !== dateFilter) return false;
      if (paymentFilter !== "all") {
        if (paymentFilter === "unpaid" || paymentFilter === "paid" || paymentFilter === "partially_paid" || paymentFilter === "refunded") {
          if ((txn?.paymentStatus || "unpaid") !== paymentFilter) return false;
        } else {
          const method = txn?.actualPaymentMethod || "";
          if (method !== paymentFilter) return false;
        }
      }
      if (q) {
        const hay = `${b.id} ${b.fullName} ${b.phone} ${b.email} ${b.serviceName || ""} ${b.city || ""} ${b.serviceLocation || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bookings, txnByBookingId, search, statusFilter, expFilter, paymentFilter, dateFilter]);

  const updateBooking = async (id: string, payload: Record<string, unknown>) => {
    setBusyId(id);
    try {
      const res = await fetch("/api/bookings", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ id, ...payload }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.booking) {
        onError(data.error || "Failed to update appointment.");
        return false;
      }
      onBookingUpdated(data.booking as Booking);
      onRefresh();
      return true;
    } catch {
      onError("Network error while updating appointment.");
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const openReschedule = async (b: Booking) => {
    setRescheduleTarget(b);
    setNewDate(b.date);
    setNewTime(b.time);
    setNewExperience(b.experience);
    setNewServiceId(b.serviceId);
    await loadSlotsForReschedule(b.date, b.experience, b.serviceId, b.id);
  };

  const loadSlotsForReschedule = async (
    date: string,
    exp: "studio" | "mobile",
    svcId: string,
    excludeId: string
  ) => {
    if (!date) return;
    setLoadingSlots(true);
    try {
      const params = new URLSearchParams({
        availability: "1",
        date,
        experience: exp,
        serviceId: svcId,
        excludeId,
      });
      const res = await fetch(`/api/bookings?${params.toString()}`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json().catch(() => ({}));
      if (Array.isArray(data.slots)) {
        setAvailSlots(data.slots);
      }
    } catch {
      setAvailSlots([]);
    } finally {
      setLoadingSlots(false);
    }
  };

  const handleSaveReschedule = async () => {
    if (!rescheduleTarget || !newDate || !newTime) return;
    const ok = await updateBooking(rescheduleTarget.id, {
      date: newDate,
      time: newTime,
      experience: newExperience,
      serviceId: newServiceId,
    });
    if (ok) {
      setRescheduleTarget(null);
    }
  };

  const exportCsv = () => {
    downloadCsvReport(
      `tarasco-appointments-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        "Booking ID",
        "Status",
        "Date",
        "Time",
        "Customer",
        "Phone",
        "Email",
        "Experience",
        "Location",
        "Service",
        "Payment Method",
        "Payment Status",
        "Total Price",
        "Net Received",
      ],
      filtered.map((b) => {
        const txn = txnByBookingId.get(b.id);
        return [
          b.id,
          b.status,
          b.date,
          b.time,
          b.fullName,
          b.phone,
          b.email,
          b.experience,
          b.serviceLocation || "",
          b.serviceName || b.serviceId,
          formatPaymentMethodLabel(txn?.actualPaymentMethod),
          txn?.paymentStatus || "unpaid",
          b.totalPrice.toFixed(2),
          txn ? txn.netReceived.toFixed(2) : "0.00",
        ];
      })
    );
  };

  const exportPdf = () => {
    downloadPdfReport({
      filename: `tarasco-appointments-${new Date().toISOString().slice(0, 10)}.pdf`,
      title: "Appointment History Report",
      subtitle: `Showing ${filtered.length} appointment records`,
      columns: [
        { header: "Date", widthChars: 11 },
        { header: "Time", widthChars: 9 },
        { header: "Customer", widthChars: 18 },
        { header: "Service", widthChars: 18 },
        { header: "Status", widthChars: 10 },
        { header: "Pay", widthChars: 10 },
        { header: "Total", widthChars: 8 },
      ],
      rows: filtered.map((b) => {
        const txn = txnByBookingId.get(b.id);
        return [
          b.date,
          b.time,
          b.fullName,
          b.serviceName || b.serviceId,
          b.status,
          txn?.paymentStatus || "unpaid",
          `$${b.totalPrice.toFixed(2)}`,
        ];
      }),
    });
  };

  const statusBadgeClass = (status: BookingStatus) => {
    if (status === "completed") return "bg-emerald-500/15 text-emerald-400 border-emerald-500/30";
    if (status === "approved") return "bg-green-500/10 text-green-400 border-green-500/20";
    if (status === "pending") return "bg-yellow-500/10 text-yellow-400 border-yellow-500/20";
    if (status === "no_show") return "bg-orange-500/10 text-orange-400 border-orange-500/20";
    return "bg-red-500/10 text-red-400 border-red-500/20";
  };

  return (
    <div className="space-y-6">
      {/* Search, Filters & Export Bar */}
      <div className="bg-[#0B0B0B] border border-white/5 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row gap-3 justify-between">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer, phone, email, ID, or city..."
              className="w-full bg-[#111111] border border-white/10 focus:border-[#B11226] text-white pl-10 pr-4 py-2.5 text-xs outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={exportCsv}
              className="px-3.5 py-2.5 bg-[#111111] hover:bg-white/5 border border-white/10 text-white text-[11px] uppercase tracking-wider font-mono flex items-center gap-1.5 min-h-[40px]"
            >
              <Download className="w-3.5 h-3.5 text-[#B11226]" />
              CSV
            </button>
            <button
              type="button"
              onClick={exportPdf}
              className="px-3.5 py-2.5 bg-[#111111] hover:bg-white/5 border border-white/10 text-white text-[11px] uppercase tracking-wider font-mono flex items-center gap-1.5 min-h-[40px]"
            >
              <Download className="w-3.5 h-3.5 text-[#B11226]" />
              PDF
            </button>
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="px-3.5 py-2.5 bg-[#111111] hover:bg-white/5 border border-white/10 text-white text-[11px] uppercase tracking-wider font-mono flex items-center gap-1.5 min-h-[40px]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Sync
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-[#111111] border border-white/10 text-white px-3 py-2 text-xs outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="approved">Approved</option>
            <option value="completed">Completed</option>
            <option value="pending">Pending</option>
            <option value="no_show">No-Show</option>
            <option value="cancelled">Cancelled / Declined</option>
          </select>

          <select
            value={expFilter}
            onChange={(e) => setExpFilter(e.target.value)}
            className="bg-[#111111] border border-white/10 text-white px-3 py-2 text-xs outline-none"
          >
            <option value="all">Studio &amp; Mobile</option>
            <option value="studio">In-Studio Only</option>
            <option value="mobile">Mobile Only</option>
          </select>

          <select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            className="bg-[#111111] border border-white/10 text-white px-3 py-2 text-xs outline-none"
          >
            <option value="all">All Payments</option>
            <option value="unpaid">Unpaid</option>
            <option value="paid">Paid</option>
            <option value="partially_paid">Partially Paid</option>
            <option value="refunded">Refunded</option>
            <option value="apple_pay">Apple Pay</option>
            <option value="zelle">Zelle</option>
            <option value="cash_app">Cash App</option>
          </select>

          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="bg-[#111111] border border-white/10 text-white px-3 py-2 text-xs outline-none font-mono"
          />
        </div>
      </div>

      {/* Appointments List */}
      {filtered.length === 0 ? (
        <div className="py-16 text-center bg-[#0B0B0B] border border-white/5 text-sm text-[#A1A1A1]">
          No appointments match your current filters.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((b) => {
            const txn = txnByBookingId.get(b.id);
            const isBusy = busyId === b.id;
            const payStatus = txn?.paymentStatus || "unpaid";

            return (
              <div
                key={b.id}
                className="bg-[#0B0B0B] border border-white/5 hover:border-white/15 p-5 sm:p-6 transition-colors space-y-4"
              >
                <div className="flex flex-col lg:flex-row justify-between gap-5">
                  <div className="space-y-2 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono">
                      <span className="text-[#B11226] font-bold">{b.id}</span>
                      <span className="text-white/25">·</span>
                      <span className={`px-2 py-0.5 uppercase border ${statusBadgeClass(b.status)}`}>
                        {b.status === "declined" ? "cancelled" : b.status.replace("_", "-")}
                      </span>
                      <span className="text-white/25">·</span>
                      <span
                        className={`px-2 py-0.5 uppercase border ${
                          payStatus === "paid"
                            ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                            : payStatus === "partially_paid"
                            ? "bg-yellow-500/10 text-yellow-400 border-yellow-500/20"
                            : payStatus === "refunded"
                            ? "bg-red-500/10 text-red-400 border-red-500/20"
                            : "bg-white/5 text-white/60 border-white/10"
                        }`}
                      >
                        {payStatus.replace("_", " ")}
                      </span>
                      <span className="text-white/25">·</span>
                      <span className="text-white/60">
                        {formatPaymentMethodLabel(txn?.actualPaymentMethod)}
                      </span>
                    </div>

                    <h4 className="text-lg sm:text-xl font-bold text-white">{b.fullName}</h4>
                    <p className="text-xs text-white/65">
                      Barber email {b.barberEmailSent ? "sent" : "not sent"} · Customer email {b.customerEmailSent ? "sent" : "not sent"}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/85">
                      <span className="font-semibold">{b.serviceName || b.serviceId}</span>
                      <span className="text-[#B11226] font-mono font-bold flex items-center gap-1 tabular-nums">
                        <Clock className="w-3.5 h-3.5" />
                        {b.date} at {b.time}
                      </span>
                      <span className="text-white/60 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[#B11226]" />
                        {b.serviceLocation || (b.experience === "studio" ? "Studio" : "Mobile")}
                      </span>
                    </div>

                    <div className="text-xs text-white/55 pt-1">
                      {b.phone} · {b.email}
                      {b.notes && (
                        <p className="mt-1 text-white/70">Client note: "{b.notes}"</p>
                      )}
                      {b.privateNotes && (
                        <p className="mt-1 text-amber-300/80 font-mono text-[11px]">
                          Private Barber Note: {b.privateNotes}
                        </p>
                      )}
                    </div>

                    {editingNoteId === b.id && (
                      <div className="pt-2 flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={noteDraft}
                          onChange={(e) => setNoteDraft(e.target.value)}
                          placeholder="Private barber note for this appointment..."
                          className="flex-1 bg-[#111111] border border-white/15 px-3 py-2 text-xs text-white outline-none"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            await updateBooking(b.id, { privateNotes: noteDraft });
                            setEditingNoteId(null);
                          }}
                          className="px-4 py-2 bg-[#B11226] text-white text-xs uppercase font-bold"
                        >
                          Save Note
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Right Actions & Totals */}
                  <div className="flex flex-col justify-between items-start lg:items-end gap-4 shrink-0">
                    <div className="lg:text-right">
                      <span className="text-[10px] font-mono text-white/40 uppercase block">
                        {txn && txn.netReceived > 0 ? "Net Collected" : "Booked Total"}
                      </span>
                      <span className="text-2xl font-black font-mono text-white tabular-nums">
                        ${(txn && txn.netReceived > 0 ? txn.netReceived : b.totalPrice).toFixed(2)}
                      </span>
                      {b.tipAmount > 0 && (
                        <span className="block text-xs text-white/70">
                          Tip selected at booking · ${b.tipAmount.toFixed(2)}
                        </span>
                      )}
                      {b.travelFee > 0 && (
                        <span className="block text-[10px] font-mono text-[#B11226]">
                          includes ${b.travelFee} travel
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {txn && (
                        <button
                          type="button"
                          onClick={() => onOpenPaymentModal(txn)}
                          className="px-3.5 py-2 bg-[#B11226] hover:bg-[#D11A2A] text-white text-[11px] uppercase tracking-wider font-bold flex items-center gap-1.5 min-h-[40px]"
                        >
                          <DollarSign className="w-3.5 h-3.5" />
                          {payStatus === "paid" ? "Edit Payment" : "Record Payment"}
                        </button>
                      )}

                      {b.status !== "completed" && b.status !== "cancelled" && b.status !== "declined" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => updateBooking(b.id, { status: "completed" })}
                          className="px-3 py-2 bg-emerald-700/80 hover:bg-emerald-600 text-white text-[11px] uppercase tracking-wider font-semibold flex items-center gap-1 min-h-[40px]"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Complete
                        </button>
                      )}

                      {b.status !== "cancelled" && b.status !== "declined" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openReschedule(b)}
                          className="px-3 py-2 bg-[#111111] hover:bg-white/10 border border-white/10 text-white text-[11px] uppercase tracking-wider font-semibold flex items-center gap-1 min-h-[40px]"
                        >
                          <Calendar className="w-3.5 h-3.5" />
                          Reschedule
                        </button>
                      )}

                      {b.status === "approved" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => updateBooking(b.id, { status: "no_show" })}
                          className="px-3 py-2 bg-[#111111] hover:bg-orange-950/60 border border-orange-500/25 text-orange-400 text-[11px] uppercase tracking-wider font-semibold flex items-center gap-1 min-h-[40px]"
                        >
                          <UserX className="w-3.5 h-3.5" />
                          No-Show
                        </button>
                      )}

                      {(b.status === "pending" || b.status === "approved") && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => updateBooking(b.id, { status: "cancelled" })}
                          className="px-3 py-2 bg-[#111111] hover:bg-red-950/60 border border-red-500/25 text-red-400 text-[11px] uppercase tracking-wider font-semibold flex items-center gap-1 min-h-[40px]"
                        >
                          <X className="w-3.5 h-3.5" />
                          Cancel
                        </button>
                      )}

                      {(b.status === "cancelled" || b.status === "declined" || b.status === "no_show") && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => updateBooking(b.id, { status: "approved" })}
                          className="px-3 py-2 bg-[#111111] hover:bg-green-950/60 border border-green-500/25 text-green-400 text-[11px] uppercase tracking-wider font-semibold flex items-center gap-1 min-h-[40px]"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Restore
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          if (editingNoteId === b.id) {
                            setEditingNoteId(null);
                          } else {
                            setEditingNoteId(b.id);
                            setNoteDraft(b.privateNotes || "");
                          }
                        }}
                        className="px-3 py-2 bg-[#111111] hover:bg-white/10 border border-white/10 text-white/70 hover:text-white text-[11px] uppercase tracking-wider font-semibold flex items-center gap-1 min-h-[40px]"
                      >
                        <StickyNote className="w-3.5 h-3.5" />
                        Note
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Reschedule Modal */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0B0B0B] border border-white/15 w-full max-w-lg p-6 space-y-5">
            <div className="flex justify-between items-center border-b border-white/10 pb-3">
              <div>
                <span className="text-[10px] font-mono text-[#B11226] uppercase block">
                  {rescheduleTarget.id}
                </span>
                <h3 className="text-lg font-bold text-white">
                  Reschedule — {rescheduleTarget.fullName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="text-white/50 hover:text-white p-2"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[10px] font-mono text-white/50 uppercase mb-1">
                  Experience
                </label>
                <select
                  value={newExperience}
                  onChange={(e) => {
                    const next = e.target.value as "studio" | "mobile";
                    setNewExperience(next);
                    loadSlotsForReschedule(newDate, next, newServiceId, rescheduleTarget.id);
                  }}
                  className="w-full bg-[#111111] border border-white/10 px-3 py-2.5 text-white outline-none"
                >
                  <option value="studio">In-Studio</option>
                  <option value="mobile">Mobile Service</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-mono text-white/50 uppercase mb-1">
                  Service
                </label>
                <select
                  value={newServiceId}
                  onChange={(e) => {
                    const next = e.target.value;
                    setNewServiceId(next);
                    loadSlotsForReschedule(newDate, newExperience, next, rescheduleTarget.id);
                  }}
                  className="w-full bg-[#111111] border border-white/10 px-3 py-2.5 text-white outline-none"
                >
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.duration})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="text-xs">
              <label className="block text-[10px] font-mono text-white/50 uppercase mb-1">
                New Date
              </label>
              <input
                type="date"
                value={newDate}
                onChange={(e) => {
                  const d = e.target.value;
                  setNewDate(d);
                  loadSlotsForReschedule(d, newExperience, newServiceId, rescheduleTarget.id);
                }}
                className="w-full bg-[#111111] border border-white/10 px-3 py-2.5 text-white font-mono outline-none"
              />
            </div>

            <div>
              <label className="block text-[10px] font-mono text-white/50 uppercase mb-2">
                Available Slots {loadingSlots && "(Checking...)"}
              </label>
              <div className="grid grid-cols-3 gap-2 max-h-48 overflow-y-auto">
                {availSlots.map((slot) => (
                  <button
                    type="button"
                    key={slot.time}
                    disabled={!slot.available}
                    title={slot.reason}
                    onClick={() => setNewTime(slot.time)}
                    className={`py-2 px-2 text-xs font-mono border ${
                      !slot.available
                        ? "border-white/5 bg-[#090909] text-white/25 line-through cursor-not-allowed"
                        : newTime === slot.time
                        ? "border-[#B11226] bg-[#B11226]/20 text-white font-bold"
                        : "border-white/10 bg-[#111111] text-white/80 hover:border-white/25"
                    }`}
                  >
                    {slot.time}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="px-4 py-2.5 bg-[#111111] border border-white/10 text-white/70 text-xs uppercase font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === rescheduleTarget.id || !newDate || !newTime}
                onClick={handleSaveReschedule}
                className="px-5 py-2.5 bg-[#B11226] hover:bg-[#D11A2A] disabled:opacity-50 text-white text-xs uppercase font-bold"
              >
                Confirm Reschedule
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
