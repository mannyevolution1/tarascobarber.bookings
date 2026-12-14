import { useState, useMemo } from "react";
import { Search, Users, Download, X, StickyNote, RefreshCw, DollarSign, Calendar } from "lucide-react";
import type { Booking } from "../../data";
import {
  formatPaymentMethodLabel,
  type CustomerProfile,
  type TransactionRecord,
} from "../../types/business";
import { downloadCsvReport, downloadPdfReport } from "../../utils/exports";

interface AdminCustomersProps {
  customers: CustomerProfile[];
  bookings: Booking[];
  transactions: TransactionRecord[];
  authToken: string;
  loading: boolean;
  onRefresh: () => void;
  onError: (msg: string) => void;
  onOpenPaymentModal: (txn: TransactionRecord) => void;
}

export default function AdminCustomers({
  customers,
  bookings,
  transactions,
  authToken,
  loading,
  onRefresh,
  onError,
  onOpenPaymentModal,
}: AdminCustomersProps) {
  const [search, setSearch] = useState("");
  const [segment, setSegment] = useState<"all" | "returning" | "outstanding">("all");
  const [selected, setSelected] = useState<CustomerProfile | null>(null);
  const [notesDraft, setNotesDraft] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (segment === "returning" && c.totalVisits < 2) return false;
      if (segment === "outstanding" && c.outstandingBalance <= 0) return false;
      if (q) {
        const hay = `${c.fullName} ${c.phone} ${c.email} ${c.preferredServices.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [customers, search, segment]);

  const metrics = useMemo(() => {
    const totalCustomers = customers.length;
    const returningCount = customers.filter((c) => c.totalVisits >= 2).length;
    const totalCollected = customers.reduce((s, c) => s + c.totalSpent, 0);
    const totalOutstanding = customers.reduce((s, c) => s + c.outstandingBalance, 0);
    return { totalCustomers, returningCount, totalCollected, totalOutstanding };
  }, [customers]);

  const selectedBookings = useMemo(() => {
    if (!selected) return [];
    const emailLower = selected.email.toLowerCase();
    return bookings.filter(
      (b) => b.customerId === selected.id || b.email.toLowerCase() === emailLower
    );
  }, [selected, bookings]);

  const selectedTransactions = useMemo(() => {
    if (!selected) return [];
    const emailLower = selected.email.toLowerCase();
    const bookingIds = new Set(selectedBookings.map((b) => b.id));
    return transactions.filter(
      (t) =>
        t.customerId === selected.id ||
        (t.bookingId && bookingIds.has(t.bookingId)) ||
        (t.customerEmail && t.customerEmail.toLowerCase() === emailLower)
    );
  }, [selected, selectedBookings, transactions]);

  const handleSelectCustomer = (c: CustomerProfile) => {
    setSelected(c);
    setNotesDraft(c.privateNotes || "");
  };

  const handleSaveNotes = async () => {
    if (!selected || savingNotes) return;
    setSavingNotes(true);
    try {
      const res = await fetch("/api/customers", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          id: selected.id,
          privateNotes: notesDraft,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onError(data.error || "Failed to update customer notes.");
        return;
      }
      setSelected((prev) => (prev ? { ...prev, privateNotes: notesDraft } : null));
      onRefresh();
    } catch {
      onError("Network error while saving customer notes.");
    } finally {
      setSavingNotes(false);
    }
  };

  const handleExportCsv = () => {
    downloadCsvReport(
      `tarasco-customers-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        "Customer Name",
        "Phone",
        "Email",
        "Total Visits",
        "Completed",
        "Upcoming",
        "Cancelled",
        "Total Collected ($)",
        "Tips ($)",
        "Outstanding ($)",
        "Preferred Payment",
        "Preferred Services",
        "Last Visit",
        "Next Visit",
      ],
      filtered.map((c) => [
        c.fullName,
        c.phone,
        c.email,
        c.totalVisits,
        c.completedVisits,
        c.upcomingVisits,
        c.cancelledVisits,
        c.totalSpent.toFixed(2),
        c.totalTips.toFixed(2),
        c.outstandingBalance.toFixed(2),
        formatPaymentMethodLabel(c.preferredPaymentMethod),
        c.preferredServices.join("; "),
        c.lastAppointmentDate || "",
        c.upcomingAppointmentDate || "",
      ])
    );
  };

  const handleExportPdf = () => {
    downloadPdfReport({
      filename: `tarasco-customers-${new Date().toISOString().slice(0, 10)}.pdf`,
      title: "Customer Directory & History Report",
      subtitle: `${filtered.length} client profiles`,
      metrics: [
        { label: "Total Clients", value: String(metrics.totalCustomers) },
        { label: "Returning Clients", value: String(metrics.returningCount) },
        { label: "Collected Revenue", value: `$${metrics.totalCollected.toFixed(2)}` },
      ],
      columns: [
        { header: "Customer", widthChars: 20 },
        { header: "Phone", widthChars: 14 },
        { header: "Visits", widthChars: 7 },
        { header: "Paid", widthChars: 10 },
        { header: "Due", widthChars: 9 },
        { header: "Last Visit", widthChars: 12 },
      ],
      rows: filtered.map((c) => [
        c.fullName,
        c.phone,
        c.totalVisits,
        `$${c.totalSpent.toFixed(2)}`,
        `$${c.outstandingBalance.toFixed(2)}`,
        c.lastAppointmentDate || "-",
      ]),
    });
  };

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-[#0B0B0B] border border-white/5 p-4 sm:p-5">
          <span className="text-[10px] font-mono uppercase tracking-widest text-white/45 block mb-1">
            Total Customers
          </span>
          <span className="text-2xl sm:text-3xl font-black text-white font-mono tabular-nums">
            {metrics.totalCustomers}
          </span>
        </div>
        <div className="bg-[#0B0B0B] border border-white/5 p-4 sm:p-5">
          <span className="text-[10px] font-mono uppercase tracking-widest text-white/45 block mb-1">
            Returning Clients
          </span>
          <span className="text-2xl sm:text-3xl font-black text-emerald-400 font-mono tabular-nums">
            {metrics.returningCount}
          </span>
        </div>
        <div className="bg-[#0B0B0B] border border-white/5 p-4 sm:p-5">
          <span className="text-[10px] font-mono uppercase tracking-widest text-white/45 block mb-1">
            Collected Client Spend
          </span>
          <span className="text-2xl sm:text-3xl font-black text-white font-mono tabular-nums">
            ${metrics.totalCollected.toFixed(2)}
          </span>
        </div>
        <div className="bg-[#0B0B0B] border border-white/5 p-4 sm:p-5">
          <span className="text-[10px] font-mono uppercase tracking-widest text-[#B11226] block mb-1">
            Outstanding Balances
          </span>
          <span className="text-2xl sm:text-3xl font-black text-[#B11226] font-mono tabular-nums">
            ${metrics.totalOutstanding.toFixed(2)}
          </span>
        </div>
      </div>

      {/* Filter & Actions */}
      <div className="bg-[#0B0B0B] border border-white/5 p-4 sm:p-5 flex flex-col lg:flex-row gap-3 justify-between">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search client name, phone, email, or service..."
              className="w-full bg-[#111111] border border-white/10 focus:border-[#B11226] text-white pl-10 pr-4 py-2.5 text-xs outline-none"
            />
          </div>
          <select
            value={segment}
            onChange={(e) => setSegment(e.target.value as typeof segment)}
            className="bg-[#111111] border border-white/10 text-white px-3 py-2.5 text-xs outline-none"
          >
            <option value="all">All Clients ({customers.length})</option>
            <option value="returning">Returning (2+ Visits)</option>
            <option value="outstanding">Has Outstanding Balance</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2.5 bg-[#111111] hover:bg-white/5 border border-white/10 text-white text-[11px] font-mono uppercase flex items-center gap-1.5 min-h-[40px]"
          >
            <Download className="w-3.5 h-3.5 text-[#B11226]" />
            CSV
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="px-3.5 py-2.5 bg-[#111111] hover:bg-white/5 border border-white/10 text-white text-[11px] font-mono uppercase flex items-center gap-1.5 min-h-[40px]"
          >
            <Download className="w-3.5 h-3.5 text-[#B11226]" />
            PDF
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="px-3.5 py-2.5 bg-[#111111] hover:bg-white/5 border border-white/10 text-white text-[11px] font-mono uppercase flex items-center gap-1.5 min-h-[40px]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Sync
          </button>
        </div>
      </div>

      {/* Customer List */}
      {filtered.length === 0 ? (
        <div className="py-16 text-center bg-[#0B0B0B] border border-white/5 text-sm text-[#A1A1A1]">
          No customer profiles match your search.
        </div>
      ) : (
        <div className="bg-[#0B0B0B] border border-white/5 overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[720px]">
            <thead>
              <tr className="border-b border-white/10 bg-[#111111] text-[10px] font-mono uppercase tracking-widest text-white/50">
                <th className="py-3.5 px-4">Customer</th>
                <th className="py-3.5 px-4">Contact</th>
                <th className="py-3.5 px-4">Visits</th>
                <th className="py-3.5 px-4">Preferred</th>
                <th className="py-3.5 px-4 text-right">Collected</th>
                <th className="py-3.5 px-4 text-right">Balance Due</th>
                <th className="py-3.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-xs">
              {filtered.map((c) => (
                <tr key={c.id} className="hover:bg-white/[0.02] transition-colors">
                  <td className="py-3.5 px-4">
                    <div className="font-bold text-white flex items-center gap-2">
                      {c.fullName}
                      {c.totalVisits >= 2 && (
                        <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 bg-[#B11226]/20 text-[#B11226] border border-[#B11226]/30">
                          VIP / Repeat
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-white/45 mt-0.5">
                      {c.preferredServices.length > 0
                        ? c.preferredServices.join(" · ")
                        : "No completed services yet"}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-white/75">
                    <div className="font-mono">{c.phone}</div>
                    <div className="text-[11px] text-white/45">{c.email}</div>
                  </td>
                  <td className="py-3.5 px-4 font-mono tabular-nums">
                    <span className="text-white font-bold">{c.totalVisits}</span>
                    <span className="text-white/40 text-[11px] block">
                      {c.completedVisits} done · {c.upcomingVisits} upcoming
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-white/75">
                    {formatPaymentMethodLabel(c.preferredPaymentMethod)}
                    {c.lastAppointmentDate && (
                      <span className="block text-[10px] font-mono text-white/40">
                        Last: {c.lastAppointmentDate}
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono font-bold text-white tabular-nums">
                    ${c.totalSpent.toFixed(2)}
                    {c.totalTips > 0 && (
                      <span className="block text-[10px] text-emerald-400">
                        +${c.totalTips.toFixed(2)} tips
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                    <span
                      className={
                        c.outstandingBalance > 0 ? "text-[#B11226] font-bold" : "text-white/40"
                      }
                    >
                      ${c.outstandingBalance.toFixed(2)}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleSelectCustomer(c)}
                      className="px-3 py-2 bg-[#111111] hover:bg-[#B11226] border border-white/10 hover:border-transparent text-white text-[11px] font-mono uppercase transition-colors min-h-[36px]"
                    >
                      History &amp; Notes
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Customer Detail Drawer/Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-[#0B0B0B] border border-white/15 w-full max-w-2xl max-h-[90vh] overflow-y-auto my-auto">
            <div className="sticky top-0 z-10 bg-[#0B0B0B] border-b border-white/10 px-5 py-4 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-widest text-[#B11226] block">
                  Customer Profile
                </span>
                <h3 className="text-xl font-bold text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#B11226]" />
                  {selected.fullName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-2 text-white/50 hover:text-white min-w-[40px] min-h-[40px] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-6 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#111111] border border-white/5 p-4">
                <div>
                  <span className="text-[10px] font-mono text-white/40 uppercase block">Phone</span>
                  <span className="text-white font-mono">{selected.phone}</span>
                </div>
                <div>
                  <span className="text-[10px] font-mono text-white/40 uppercase block">Email</span>
                  <span className="text-white break-all">{selected.email}</span>
                </div>
                <div>
                  <span className="text-[10px] font-mono text-white/40 uppercase block">Total Paid</span>
                  <span className="text-emerald-400 font-mono font-bold">
                    ${selected.totalSpent.toFixed(2)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-mono text-white/40 uppercase block">
                    Balance Due
                  </span>
                  <span className="text-[#B11226] font-mono font-bold">
                    ${selected.outstandingBalance.toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Private Notes */}
              <div className="space-y-2">
                <label className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest text-white/60">
                  <StickyNote className="w-3.5 h-3.5 text-[#B11226]" />
                  Private Client Notes (Cut Preferences, Formula, Guard Sizes)
                </label>
                <textarea
                  rows={3}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder="e.g. #1.5 mid skin fade, shear trim on top, sensitive skin around neck..."
                  className="w-full bg-[#111111] border border-white/10 focus:border-[#B11226] text-white p-3 outline-none resize-none"
                />
                <div className="flex items-center justify-between gap-3">
                  {selected.id.startsWith("LEG-") ? (
                    <span className="text-[10px] text-amber-400/80 font-mono">
                      Legacy record — apply Migration 002 in Supabase to save notes.
                    </span>
                  ) : (
                    <span className="text-[10px] text-white/40 font-mono">
                      Stored securely in Supabase customers table.
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={savingNotes || selected.id.startsWith("LEG-")}
                    onClick={handleSaveNotes}
                    className="px-4 py-2 bg-[#B11226] hover:bg-[#D11A2A] disabled:opacity-40 text-white text-[11px] font-bold uppercase tracking-wider min-h-[38px]"
                  >
                    {savingNotes ? "Saving..." : "Save Notes"}
                  </button>
                </div>
              </div>

              {/* Appointment & Payment History */}
              <div className="space-y-2.5">
                <h4 className="text-[10px] font-mono uppercase tracking-widest text-white/60 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#B11226]" />
                  Appointment &amp; Payment History ({selectedBookings.length})
                </h4>
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {selectedBookings.map((b) => {
                    const txn = selectedTransactions.find((t) => t.bookingId === b.id);
                    return (
                      <div
                        key={b.id}
                        className="p-3.5 bg-[#111111] border border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center gap-2 font-mono text-[10px]">
                            <span className="text-[#B11226] font-bold">{b.id}</span>
                            <span className="text-white/50 uppercase">{b.status}</span>
                            <span className="text-white/30">·</span>
                            <span className="text-white/60">
                              {b.date} at {b.time}
                            </span>
                          </div>
                          <div className="text-white font-semibold mt-0.5">
                            {b.serviceName || b.serviceId}
                          </div>
                          <div className="text-[11px] text-white/45">
                            {b.serviceLocation || b.experience}
                          </div>
                        </div>

                        <div className="flex items-center gap-3 justify-between sm:justify-end">
                          <div className="text-right font-mono">
                            <span className="text-white font-bold block">
                              ${(txn ? txn.netReceived || b.totalPrice : b.totalPrice).toFixed(2)}
                            </span>
                            <span className="text-[10px] uppercase text-white/50">
                              {txn ? txn.paymentStatus.replace("_", " ") : "unpaid"}
                            </span>
                          </div>
                          {txn && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelected(null);
                                onOpenPaymentModal(txn);
                              }}
                              className="px-3 py-2 bg-[#0B0B0B] hover:bg-[#B11226] border border-white/10 text-white text-[10px] font-mono uppercase flex items-center gap-1"
                            >
                              <DollarSign className="w-3 h-3" />
                              Ledger
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
