import { useState, useMemo } from "react";
import {
  DollarSign,
  Download,
  History,
  RefreshCw,
} from "lucide-react";
import {
  formatPaymentMethodLabel,
  type AuditLogEntry,
  type TransactionRecord,
} from "../../types/business";
import {
  downloadCsvReport,
  downloadJsonBackup,
  downloadPdfReport,
} from "../../utils/exports";

interface AdminPaymentsProps {
  transactions: TransactionRecord[];
  auditLogs: AuditLogEntry[];
  loading: boolean;
  onRefresh: () => void;
  onOpenPaymentModal: (txn: TransactionRecord) => void;
  fullBackupPayload: unknown;
}

export default function AdminPayments({
  transactions,
  auditLogs,
  loading,
  onRefresh,
  onOpenPaymentModal,
  fullBackupPayload,
}: AdminPaymentsProps) {
  const [subTab, setSubTab] = useState<"ledger" | "audit">("ledger");

  // Ledger Filters
  const [search, setSearch] = useState("");
  const [payStatusFilter, setPayStatusFilter] = useState("all");
  const [methodFilter, setMethodFilter] = useState("all");

  const filteredTxns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (payStatusFilter !== "all" && t.paymentStatus !== payStatusFilter) return false;
      if (methodFilter !== "all") {
        const m = t.actualPaymentMethod || "";
        if (m !== methodFilter) return false;
      }
      if (q) {
        const hay = `${t.id} ${t.bookingId || ""} ${t.customerName} ${t.actualServiceName} ${
          t.paymentConfirmationRef || ""
        } ${t.serviceLocation} ${t.serviceCity}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, search, payStatusFilter, methodFilter]);

  const exportLedgerCsv = () => {
    downloadCsvReport(
      `tarasco-transaction-history-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        "Txn ID",
        "Booking ID",
        "Transaction Date",
        "Appointment Date",
        "Time",
        "Customer",
        "Service Booked",
        "Service Performed",
        "Experience",
        "Service Location",
        "Original Quote",
        "Final Service Price",
        "Travel Fee",
        "Discount",
        "Tip",
        "Refund",
        "Amount Received",
        "Net Received",
        "Payment Method",
        "Confirmation Ref",
        "Payment Status",
      ],
      filteredTxns.map((t) => [
        t.id,
        t.bookingId || "",
        t.transactionDate || t.appointmentDate,
        t.appointmentDate,
        t.appointmentTime,
        t.customerName,
        t.serviceBookedName,
        t.actualServiceName,
        t.experience,
        t.serviceLocation,
        t.originalPrice.toFixed(2),
        t.finalServicePrice.toFixed(2),
        t.travelFee.toFixed(2),
        t.discountAmount.toFixed(2),
        t.tipAmount.toFixed(2),
        t.refundAmount.toFixed(2),
        t.grossReceived.toFixed(2),
        t.netReceived.toFixed(2),
        formatPaymentMethodLabel(t.actualPaymentMethod),
        t.paymentConfirmationRef || "",
        t.paymentStatus,
      ])
    );
  };

  const exportLedgerPdf = () => {
    const netTotal = filteredTxns
      .filter((t) => t.paymentStatus === "paid" || t.paymentStatus === "partially_paid")
      .reduce((s, t) => s + t.netReceived, 0);
    const tipsTotal = filteredTxns
      .filter((t) => t.paymentStatus === "paid" || t.paymentStatus === "partially_paid")
      .reduce((s, t) => s + t.tipAmount, 0);

    downloadPdfReport({
      filename: `tarasco-financial-report-${new Date().toISOString().slice(0, 10)}.pdf`,
      title: "Transaction History & Financial Report",
      subtitle: `${filteredTxns.length} transactions`,
      metrics: [
        { label: "Total Net Collected", value: `$${netTotal.toFixed(2)}` },
        { label: "Tips Recorded", value: `$${tipsTotal.toFixed(2)}` },
        { label: "Records Exported", value: String(filteredTxns.length) },
      ],
      columns: [
        { header: "Date", widthChars: 11 },
        { header: "Customer", widthChars: 16 },
        { header: "Service", widthChars: 16 },
        { header: "Location", widthChars: 14 },
        { header: "Method", widthChars: 10 },
        { header: "Status", widthChars: 9 },
        { header: "Net", widthChars: 9 },
      ],
      rows: filteredTxns.map((t) => [
        t.transactionDate || t.appointmentDate,
        t.customerName,
        t.actualServiceName,
        t.serviceCity,
        formatPaymentMethodLabel(t.actualPaymentMethod),
        t.paymentStatus,
        `$${t.netReceived.toFixed(2)}`,
      ]),
    });
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex overflow-x-auto border-b border-white/10 gap-2">
        {[
          { id: "ledger", label: "Manual Payment Ledger", icon: DollarSign },
          { id: "audit", label: "Audit Log & Backups", icon: History },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as typeof subTab)}
              className={`px-4 py-3 text-xs font-mono uppercase tracking-wider border-b-2 whitespace-nowrap flex items-center gap-2 transition-colors min-h-[42px] ${
                active
                  ? "border-[#B11226] text-white font-bold"
                  : "border-transparent text-white/50 hover:text-white"
              }`}
            >
              <Icon className="w-3.5 h-3.5 text-[#B11226]" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* SUBTAB 1: MANUAL PAYMENT LEDGER */}
      {subTab === "ledger" && (
        <div className="space-y-5">
          <div className="bg-[#0B0B0B] border border-white/5 p-4 sm:p-5 space-y-3">
            <div className="flex flex-col lg:flex-row gap-3 justify-between">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer, service, location, booking ID, or confirmation code..."
                className="flex-1 bg-[#111111] border border-white/10 focus:border-[#B11226] text-white px-4 py-2.5 text-xs outline-none"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={exportLedgerCsv}
                  className="px-3.5 py-2 bg-[#111111] hover:bg-white/5 border border-white/10 text-white text-[11px] font-mono uppercase flex items-center gap-1.5 min-h-[40px]"
                >
                  <Download className="w-3.5 h-3.5 text-[#B11226]" />
                  History CSV
                </button>
                <button
                  type="button"
                  onClick={exportLedgerPdf}
                  className="px-3.5 py-2 bg-[#111111] hover:bg-white/5 border border-white/10 text-white text-[11px] font-mono uppercase flex items-center gap-1.5 min-h-[40px]"
                >
                  <Download className="w-3.5 h-3.5 text-[#B11226]" />
                  Report PDF
                </button>
                <button
                  type="button"
                  onClick={onRefresh}
                  disabled={loading}
                  className="px-3.5 py-2 bg-[#111111] hover:bg-white/5 border border-white/10 text-white text-[11px] font-mono uppercase flex items-center gap-1.5 min-h-[40px]"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                  Sync
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <select
                value={payStatusFilter}
                onChange={(e) => setPayStatusFilter(e.target.value)}
                className="bg-[#111111] border border-white/10 text-white px-3 py-2 text-xs outline-none"
              >
                <option value="all">All Payment Statuses</option>
                <option value="unpaid">Unpaid</option>
                <option value="paid">Paid</option>
                <option value="partially_paid">Partially Paid</option>
                <option value="refunded">Refunded</option>
              </select>
              <select
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value)}
                className="bg-[#111111] border border-white/10 text-white px-3 py-2 text-xs outline-none"
              >
                <option value="all">All Payment Methods</option>
                <option value="apple_pay">Apple Pay</option>
                <option value="zelle">Zelle</option>
                <option value="cash_app">Cash App</option>
              </select>
            </div>
          </div>

          <div className="bg-[#0B0B0B] border border-white/5 overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[800px]">
              <thead>
                <tr className="border-b border-white/10 bg-[#111111] text-[10px] font-mono uppercase tracking-widest text-white/50">
                  <th className="py-3.5 px-4">Transaction Date &amp; Ref</th>
                  <th className="py-3.5 px-4">Customer &amp; Service Performed</th>
                  <th className="py-3.5 px-4">Service Location</th>
                  <th className="py-3.5 px-4">Payment Method</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Amount Received</th>
                  <th className="py-3.5 px-4 text-right">Record / Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-xs">
                {filteredTxns.map((t) => (
                  <tr key={t.id} className="hover:bg-white/[0.02]">
                    <td className="py-3.5 px-4 font-mono">
                      <span className="text-white block">
                        {t.transactionDate || t.appointmentDate}
                      </span>
                      <span className="text-[10px] text-[#B11226]">
                        {t.bookingId || t.id}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="font-bold text-white block">{t.customerName}</span>
                      <span className="text-[11px] text-white/65">
                        {t.actualServiceName}
                        {t.actualServiceName !== t.serviceBookedName && (
                          <span className="text-amber-400"> (booked {t.serviceBookedName})</span>
                        )}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="text-white/85 block">{t.serviceCity}</span>
                      <span className="text-[10px] text-white/45 line-clamp-1">
                        {t.serviceLocation}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="text-white font-semibold block">
                        {formatPaymentMethodLabel(t.actualPaymentMethod)}
                      </span>
                      {t.paymentConfirmationRef && (
                        <span className="text-[10px] font-mono text-white/45">
                          #{t.paymentConfirmationRef}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[10px] uppercase">
                      <span
                        className={`inline-block px-2 py-0.5 border ${
                          t.paymentStatus === "paid"
                            ? "border-emerald-500/30 text-emerald-400 bg-emerald-500/10"
                            : t.paymentStatus === "partially_paid"
                            ? "border-yellow-500/30 text-yellow-400 bg-yellow-500/10"
                            : t.paymentStatus === "refunded"
                            ? "border-red-500/30 text-red-400 bg-red-500/10"
                            : "border-white/10 text-white/50 bg-white/5"
                        }`}
                      >
                        {t.paymentStatus.replace("_", " ")}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                      <span className="text-base font-black text-white block">
                        ${t.netReceived.toFixed(2)}
                      </span>
                      {t.tipAmount > 0 && (
                        <span className="text-[10px] text-emerald-400">
                          {t.paymentStatus === "unpaid" ? "Selected" : "Recorded"} tip · ${t.tipAmount.toFixed(2)}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenPaymentModal(t)}
                        className="px-3 py-2 bg-[#B11226] hover:bg-[#D11A2A] text-white text-[10px] font-mono uppercase font-bold min-h-[36px]"
                      >
                        Record / Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBTAB 2: AUDIT LOG & BACKUPS */}
      {subTab === "audit" && (
        <div className="space-y-6">
          <div className="bg-[#0B0B0B] border border-white/5 p-5 flex flex-col sm:flex-row justify-between sm:items-center gap-4">
            <div>
              <h3 className="text-base font-bold text-white uppercase tracking-wider">
                Permanent Audit Trail &amp; Database Backup
              </h3>
              <p className="text-xs text-[#A1A1A1] mt-1">
                Every manual payment recording, tip update, service change, and schedule adjustment is permanently logged.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                downloadJsonBackup(
                  `tarasco-full-backup-${new Date().toISOString().slice(0, 10)}.json`,
                  fullBackupPayload
                )
              }
              className="px-5 py-3 bg-[#B11226] hover:bg-[#D11A2A] text-white text-xs font-mono uppercase font-bold flex items-center gap-2 min-h-[42px]"
            >
              <Download className="w-4 h-4" />
              Export Complete JSON Backup
            </button>
          </div>

          <div className="bg-[#0B0B0B] border border-white/5 divide-y divide-white/5">
            {auditLogs.length === 0 ? (
              <p className="p-6 text-xs text-white/50">
                No audit log records available yet.
              </p>
            ) : (
              auditLogs.map((log) => (
                <div key={log.id} className="p-4 text-xs space-y-1.5">
                  <div className="flex flex-wrap justify-between gap-2 font-mono">
                    <span className="text-[#B11226] font-bold uppercase">
                      {log.actionType.replace(/_/g, " ")}
                    </span>
                    <span className="text-white/40">
                      {new Date(log.createdAt).toLocaleString()} · {log.actor}
                    </span>
                  </div>
                  <p className="text-white/85">{log.note || log.entityId}</p>
                  <div className="text-[10px] font-mono text-white/45">
                    Entity: {log.entityType} ({log.entityId})
                    {log.bookingId ? ` · Booking ${log.bookingId}` : ""}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
