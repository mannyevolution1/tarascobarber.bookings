import { getPacificTodayIso } from "../../utils/dateFilters";
import { useState, type FormEvent } from "react";
import { X, Plus, Trash2, Download, DollarSign } from "lucide-react";
import type { Service } from "../../data";
import {
  formatPaymentMethodLabel,
  type AdditionalServiceItem,
  type PaymentMethodType,
  type PaymentStatus,
  type TransactionRecord,
} from "../../types/business";
import { downloadPdfReport } from "../../utils/exports";

interface PaymentEditorModalProps {
  transaction: TransactionRecord;
  services: Service[];
  authToken: string;
  onClose: () => void;
  onSaved: (updated: TransactionRecord) => void;
  onError: (msg: string) => void;
}

export default function PaymentEditorModal({
  transaction,
  services,
  authToken,
  onClose,
  onSaved,
  onError,
}: PaymentEditorModalProps) {
  const [actualServiceId, setActualServiceId] = useState(transaction.actualServiceId);
  const [finalServicePrice, setFinalServicePrice] = useState(transaction.finalServicePrice);
  const [additionalServices, setAdditionalServices] = useState<AdditionalServiceItem[]>(
    transaction.additionalServices || []
  );
  const [newAddOnName, setNewAddOnName] = useState("");
  const [newAddOnPrice, setNewAddOnPrice] = useState("");

  const [transactionDate, setTransactionDate] = useState(
    transaction.transactionDate || transaction.appointmentDate
  );
  const [serviceLocation, setServiceLocation] = useState(transaction.serviceLocation);
  const [serviceCity, setServiceCity] = useState(transaction.serviceCity);

  const [travelFee, setTravelFee] = useState(transaction.travelFee);
  const [discountAmount, setDiscountAmount] = useState(transaction.discountAmount);
  const [tipAmount, setTipAmount] = useState(transaction.tipAmount);
  const [refundAmount, setRefundAmount] = useState(transaction.refundAmount);

  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>(transaction.paymentStatus);
  const [actualPaymentMethod, setActualPaymentMethod] = useState<PaymentMethodType | "">(
    transaction.actualPaymentMethod || ""
  );
  const [paymentConfirmationRef, setPaymentConfirmationRef] = useState(
    transaction.paymentConfirmationRef || ""
  );
  const [manualGross, setManualGross] = useState<string>(
    transaction.grossReceived > 0 ? String(transaction.grossReceived) : ""
  );
  const [adminNotes, setAdminNotes] = useState(transaction.adminNotes || "");
  const [auditNote, setAuditNote] = useState("");
  const [paymentError, setPaymentError] = useState("");
  const [saving, setSaving] = useState(false);

  const addOnsTotal = additionalServices.reduce((s, a) => s + Number(a.price || 0), 0);
  const expectedServiceTotal = Math.max(
    0,
    Math.round(
      (Number(finalServicePrice) + addOnsTotal + Number(travelFee) - Number(discountAmount)) * 100
    ) / 100
  );
  const expectedWithTip = Math.round((expectedServiceTotal + Number(tipAmount)) * 100) / 100;

  const computedGross =
    paymentStatus === "unpaid"
      ? 0
      : manualGross !== "" && Number.isFinite(Number(manualGross))
      ? Math.max(0, Number(manualGross))
      : expectedWithTip;

  const computedNet = Math.round((computedGross - Number(refundAmount || 0)) * 100) / 100;

  const handleServiceSelect = (svcId: string) => {
    setActualServiceId(svcId);
    const svc = services.find((s) => s.id === svcId);
    if (svc) {
      setFinalServicePrice(svc.priceComeToMe);
    }
  };

  const handleAddAddOn = () => {
    const p = Number(newAddOnPrice);
    if (!newAddOnName.trim() || !Number.isFinite(p) || p < 0) return;
    setAdditionalServices((prev) => [
      ...prev,
      { id: `addon-${Date.now()}`, name: newAddOnName.trim(), price: Math.round(p * 100) / 100 },
    ]);
    setNewAddOnName("");
    setNewAddOnPrice("");
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setPaymentError("");
    if (paymentStatus !== "unpaid" && !actualPaymentMethod) {
      setPaymentError("Select Apple Pay, Zelle, or Cash App.");
      return;
    }
    setSaving(true);

    try {
      const actualSvc = services.find((s) => s.id === actualServiceId);
      const res = await fetch("/api/transactions", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          id: transaction.id,
          expectedUpdatedAt: transaction.id.startsWith("LEGACY-") ? undefined : transaction.updatedAt,
          bookingId: transaction.bookingId,
          transactionDate,
          serviceLocation: serviceLocation.trim() || transaction.serviceLocation,
          serviceCity: serviceCity.trim() || transaction.serviceCity,
          actualServiceId,
          actualServiceName: actualSvc?.name || transaction.actualServiceName,
          finalServicePrice,
          additionalServices,
          travelFee,
          discountAmount,
          tipAmount,
          refundAmount,
          grossReceived: computedGross,
          paymentStatus,
          actualPaymentMethod: actualPaymentMethod || null,
          paymentConfirmationRef: paymentConfirmationRef.trim() || null,
          adminNotes: adminNotes.trim() || null,
          auditNote: auditNote.trim() || "Recorded manual payment details",
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.transaction) {
        setPaymentError(data.error || "Failed to save payment details.");
        return;
      }
      onSaved(data.transaction as TransactionRecord);
    } catch {
      onError("Network error while saving transaction.");
    } finally {
      setSaving(false);
    }
  };

  const handleExportReceiptPdf = () => {
    downloadPdfReport({
      filename: `receipt-${transaction.bookingId || transaction.id}.pdf`,
      title: "Customer Service Receipt",
      subtitle: `Ref: ${transaction.bookingId || transaction.id} | Transaction Date: ${transactionDate}`,
      metrics: [
        { label: "Customer", value: transaction.customerName },
        { label: "Service", value: transaction.actualServiceName },
        { label: "Status", value: paymentStatus.toUpperCase() },
        { label: "Location", value: serviceCity || transaction.serviceCity },
        { label: "Payment Method", value: formatPaymentMethodLabel(actualPaymentMethod) },
        { label: "Amount Paid", value: `$${computedGross.toFixed(2)}` },
      ],
      columns: [
        { header: "Item", widthChars: 34 },
        { header: "Category", widthChars: 20 },
        { header: "Amount", widthChars: 14 },
      ],
      rows: [
        [transaction.actualServiceName, "Service", `$${Number(finalServicePrice).toFixed(2)}`],
        ...additionalServices.map((a) => [a.name, "Additional", `$${Number(a.price).toFixed(2)}`]),
        ...(travelFee > 0 ? [["Mobile Travel Fee", "Travel", `$${Number(travelFee).toFixed(2)}`]] : []),
        ...(discountAmount > 0 ? [["Discount Applied", "Discount", `-$${Number(discountAmount).toFixed(2)}`]] : []),
        ...(tipAmount > 0 ? [["Gratuity / Tip", "Tip", `$${Number(tipAmount).toFixed(2)}`]] : []),
        ...(refundAmount > 0 ? [["Refund Issued", "Refund", `-$${Number(refundAmount).toFixed(2)}`]] : []),
        ["Amount Received", "Summary", `$${computedGross.toFixed(2)}`],
      ],
      footerNote: "Thank you for choosing Tarasco Barber Shop.",
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="bg-[#0B0B0B] border border-white/15 w-full max-w-2xl max-h-[92vh] overflow-y-auto relative my-auto">
        <div className="sticky top-0 z-10 bg-[#0B0B0B] border-b border-white/10 px-5 py-4 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-mono text-[#B11226] uppercase tracking-widest block">
              {transaction.bookingId || transaction.id}
            </span>
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-[#B11226]" />
              Record Payment &amp; Service — {transaction.customerName}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-white/50 hover:text-white min-w-[40px] min-h-[40px] flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-6 text-xs">
          {paymentError && <p role="alert" className="sticky top-20 bg-red-950 text-white p-3 z-10">{paymentError}</p>}
          {/* Original Booked Snapshot */}
          <div className="p-3.5 bg-[#111111] border border-white/5 grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <span className="text-[10px] font-mono text-white/40 uppercase block">Originally Booked</span>
              <span className="text-white font-semibold">{transaction.serviceBookedName}</span>
            </div>
            <div>
              <span className="text-[10px] font-mono text-white/40 uppercase block">Original Quote</span>
              <span className="text-white font-mono tabular-nums">${transaction.originalPrice.toFixed(2)}</span>
            </div>
            <div>
              <span className="text-[10px] font-mono text-white/40 uppercase block">Appointment Time</span>
              <span className="text-white font-mono">
                {transaction.appointmentDate} · {transaction.appointmentTime}
              </span>
            </div>
          </div>

          {/* Payment Method, Status, Transaction Date */}
          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-[10px] uppercase tracking-widest text-white/50 font-mono mb-1.5">
                Payment Method Received
              </label>
              <select
                value={actualPaymentMethod}
                onChange={(e) => setActualPaymentMethod(e.target.value as PaymentMethodType | "")}
                className="w-full bg-[#111111] border border-white/10 focus:border-[#B11226] text-white px-3 py-2.5 outline-none"
              >
                <option value="">-- Select Method --</option>
                <option value="apple_pay">Apple Pay</option>
                <option value="zelle">Zelle</option>
                <option value="cash_app">Cash App</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-widest text-white/50 font-mono mb-1.5">
                Payment Status
              </label>
              <select
                value={paymentStatus}
                onChange={(e) => {
                  const next = e.target.value as PaymentStatus;
                  setPaymentStatus(next);
                  if (paymentStatus === "unpaid" && next !== "unpaid") {
                    setTransactionDate(getPacificTodayIso());
                  }
                  if (next !== "refunded") setRefundAmount(0);
                  if (next === "unpaid" || next === "paid") setManualGross("");
                }}
                className="w-full bg-[#111111] border border-white/10 focus:border-[#B11226] text-white px-3 py-2.5 outline-none"
              >
                <option value="unpaid">Unpaid</option>
                <option value="paid">Paid</option>
                <option value="partially_paid">Partially Paid</option>
                <option value="refunded">Refunded</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-widest text-white/50 font-mono mb-1.5">
                Transaction Date
              </label>
              <input
                type="date"
                value={transactionDate}
                onChange={(e) => setTransactionDate(e.target.value)}
                className="w-full bg-[#111111] border border-white/10 focus:border-[#B11226] text-white px-3 py-2.5 font-mono outline-none"
              />
            </div>
          </div>

          {/* Service Performed & Price */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[10px] uppercase tracking-widest text-white/50 font-mono mb-1.5">
                Service Performed
              </label>
              <select
                value={actualServiceId}
                onChange={(e) => handleServiceSelect(e.target.value)}
                className="w-full bg-[#111111] border border-white/10 focus:border-[#B11226] text-white px-3 py-2.5 outline-none"
              >
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} (${s.priceComeToMe})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-widest text-white/50 font-mono mb-1.5">
                Final Service Price ($)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={finalServicePrice}
                onChange={(e) => setFinalServicePrice(Number(e.target.value))}
                className="w-full bg-[#111111] border border-white/10 focus:border-[#B11226] text-white px-3 py-2.5 font-mono outline-none tabular-nums"
              />
            </div>
          </div>

          {/* Service Location */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[10px] uppercase tracking-widest text-white/50 font-mono mb-1.5">
                Service Location
              </label>
              <input
                type="text"
                value={serviceLocation}
                onChange={(e) => setServiceLocation(e.target.value)}
                placeholder="e.g. Private Barber Studio (Long Beach, California)"
                className="w-full bg-[#111111] border border-white/10 focus:border-[#B11226] text-white px-3 py-2.5 outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-widest text-white/50 font-mono mb-1.5">
                City / Service Area
              </label>
              <input
                type="text"
                value={serviceCity}
                onChange={(e) => setServiceCity(e.target.value)}
                placeholder="e.g. Long Beach, California"
                className="w-full bg-[#111111] border border-white/10 focus:border-[#B11226] text-white px-3 py-2.5 outline-none"
              />
            </div>
          </div>

          {/* Additional Services */}
          <div className="space-y-2">
            <label className="block text-[10px] uppercase tracking-widest text-white/50 font-mono">
              Additional Services Performed
            </label>
            {additionalServices.map((addon, idx) => (
              <div
                key={addon.id}
                className="flex items-center justify-between bg-[#111111] border border-white/5 px-3 py-2"
              >
                <span className="text-white">{addon.name}</span>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-white tabular-nums">${Number(addon.price).toFixed(2)}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setAdditionalServices((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="text-red-400 hover:text-red-300"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Add-on (e.g. Beard Trim, Hot Towel)"
                value={newAddOnName}
                onChange={(e) => setNewAddOnName(e.target.value)}
                className="flex-1 bg-[#111111] border border-white/10 px-3 py-2 text-white outline-none"
              />
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="$"
                value={newAddOnPrice}
                onChange={(e) => setNewAddOnPrice(e.target.value)}
                className="w-24 bg-[#111111] border border-white/10 px-3 py-2 text-white font-mono outline-none"
              />
              <button
                type="button"
                onClick={handleAddAddOn}
                className="px-3 py-2 bg-[#1a1a1a] hover:bg-[#B11226] text-white border border-white/10 flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
          </div>

          {/* Amounts Grid (No processing fees) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[10px] uppercase tracking-widest text-white/50 font-mono mb-1">
                Travel Fee ($)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={travelFee}
                onChange={(e) => setTravelFee(Number(e.target.value))}
                className="w-full bg-[#111111] border border-white/10 px-3 py-2 text-white font-mono outline-none tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-widest text-white/50 font-mono mb-1">
                Discount ($)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={discountAmount}
                onChange={(e) => setDiscountAmount(Number(e.target.value))}
                className="w-full bg-[#111111] border border-white/10 px-3 py-2 text-white font-mono outline-none tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-widest text-white/50 font-mono mb-1">
                Tips ($)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={tipAmount}
                onChange={(e) => setTipAmount(Number(e.target.value))}
                className="w-full bg-[#111111] border border-white/10 px-3 py-2 text-white font-mono outline-none tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-widest text-white/50 font-mono mb-1">
                Refund ($)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={refundAmount}
                onChange={(e) => setRefundAmount(Number(e.target.value))}
                className="w-full bg-[#111111] border border-white/10 px-3 py-2 text-white font-mono outline-none tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-widest text-white/50 font-mono mb-1">
                Amount Received ($)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder={expectedWithTip.toFixed(2)}
                disabled={paymentStatus === "unpaid"}
                required={paymentStatus === "partially_paid" || paymentStatus === "refunded"}
                value={manualGross}
                onChange={(e) => setManualGross(e.target.value)}
                className="w-full bg-[#111111] border border-white/10 px-3 py-2 text-white font-mono outline-none tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-widest text-white/50 font-mono mb-1">
                Reference (Optional)
              </label>
              <input
                type="text"
                value={paymentConfirmationRef}
                onChange={(e) => setPaymentConfirmationRef(e.target.value)}
                placeholder="e.g. ZELLE-9842"
                className="w-full bg-[#111111] border border-white/10 px-3 py-2 text-white font-mono outline-none"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[10px] uppercase tracking-widest text-white/50 font-mono mb-1.5">
                Admin Ledger Notes
              </label>
              <textarea
                rows={2}
                value={adminNotes}
                onChange={(e) => setAdminNotes(e.target.value)}
                placeholder="Internal notes on service or payment..."
                className="w-full bg-[#111111] border border-white/10 px-3 py-2 text-white outline-none resize-none"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-widest text-white/50 font-mono mb-1.5">
                Audit Log Reason
              </label>
              <textarea
                rows={2}
                value={auditNote}
                onChange={(e) => setAuditNote(e.target.value)}
                placeholder="Optional reason for edit (logged in audit history)..."
                className="w-full bg-[#111111] border border-white/10 px-3 py-2 text-white outline-none resize-none"
              />
            </div>
          </div>

          {/* Computed Totals Strip */}
          <div className="p-4 bg-[#111111] border border-[#B11226]/20 flex flex-wrap justify-between items-center gap-4">
            <div>
              <span className="text-[10px] font-mono text-white/50 uppercase block">
                Service + Add-ons + Travel - Discount + Tip
              </span>
              <span className="text-sm font-mono font-bold text-white tabular-nums">
                Expected: ${expectedWithTip.toFixed(2)}
              </span>
            </div>
            <div className="text-right">
              <span className="text-[10px] font-mono text-[#B11226] uppercase block">
                Received: ${computedGross.toFixed(2)} · Net Recorded
              </span>
              <span className="text-xl font-black font-mono text-white tabular-nums">
                ${computedNet.toFixed(2)}
              </span>
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row justify-between items-stretch sm:items-center gap-3 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={handleExportReceiptPdf}
              className="px-4 py-3 bg-[#111111] hover:bg-white/5 border border-white/10 text-white text-xs uppercase tracking-widest font-semibold flex items-center justify-center gap-2 min-h-[44px]"
            >
              <Download className="w-4 h-4" />
              Receipt PDF
            </button>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 sm:flex-none px-5 py-3 bg-[#111111] border border-white/10 text-white/70 hover:text-white text-xs uppercase tracking-widest font-semibold min-h-[44px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 sm:flex-none px-6 py-3 bg-[#B11226] hover:bg-[#D11A2A] disabled:opacity-50 text-white text-xs uppercase tracking-widest font-bold min-h-[44px]"
              >
                {saving ? "Saving..." : "Save Payment"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
