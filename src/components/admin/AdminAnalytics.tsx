import { useState, useMemo } from "react";
import { Download, MapPin, TrendingUp, BarChart3 } from "lucide-react";
import type { Booking, Service } from "../../data";
import { getStudioLocationLabelForDate } from "../../data";
import {
  formatPaymentMethodLabel,
  type BusinessSettings,
  type TransactionRecord,
} from "../../types/business";
import {
  getDateRangeBounds,
  isDateInRange,
  type DateRangePreset,
} from "../../utils/dateFilters";
import { downloadCsvReport, downloadPdfReport } from "../../utils/exports";
import { BarChartCard, DonutChartCard, TrendLineChartCard } from "./Charts";

interface AdminAnalyticsProps {
  bookings: Booking[];
  transactions: TransactionRecord[];
  services: Service[];
  settings: BusinessSettings;
}

export default function AdminAnalytics({
  bookings,
  transactions,
  services,
  settings,
}: AdminAnalyticsProps) {
  const [preset, setPreset] = useState<DateRangePreset>("month");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [serviceFilter, setServiceFilter] = useState("all");
  const [expFilter, setExpFilter] = useState("all");
  const [methodFilter, setMethodFilter] = useState("all");

  const bounds = useMemo(
    () => getDateRangeBounds(preset, customStart, customEnd),
    [preset, customStart, customEnd]
  );

  const bookingStatusById = useMemo(() => {
    const m = new Map<string, Booking["status"]>();
    for (const b of bookings) m.set(b.id, b.status);
    return m;
  }, [bookings]);

  const filteredTxns = useMemo(() => {
    return transactions.filter((t) => {
      const effectiveDate = t.transactionDate || t.appointmentDate;
      if (!isDateInRange(effectiveDate, bounds.startIso, bounds.endIso)) return false;
      if (
        serviceFilter !== "all" &&
        t.actualServiceId !== serviceFilter &&
        t.serviceBookedId !== serviceFilter
      ) {
        return false;
      }
      if (expFilter !== "all" && t.experience !== expFilter) return false;
      if (methodFilter !== "all") {
        const m = t.actualPaymentMethod || "";
        if (m !== methodFilter) return false;
      }
      return true;
    });
  }, [transactions, bounds, serviceFilter, expFilter, methodFilter]);

  // Strict non-double-counted financial calculations
  const summary = useMemo(() => {
    let projected = 0;
    let completedValue = 0;
    let grossCollected = 0;
    let netCollected = 0;
    let tips = 0;
    let travelCollected = 0;
    let discounts = 0;
    let refunds = 0;
    let outstanding = 0;

    const byMethod = { apple_pay: 0, zelle: 0, cash_app: 0 };
    const byMethodCount = { apple_pay: 0, zelle: 0, cash_app: 0 };
    const byExperience = { studio: 0, mobile: 0 };

    const seen = new Set<string>();
    for (const t of filteredTxns) {
      if (seen.has(t.id)) continue;
      seen.add(t.id);

      const bStatus = t.bookingId ? bookingStatusById.get(t.bookingId) : undefined;
      const isCancelled =
        bStatus === "cancelled" || bStatus === "declined" || bStatus === "no_show";

      const addOns = t.additionalServices.reduce((s, a) => s + Number(a.price || 0), 0);
      const expected = Math.max(
        0,
        t.finalServicePrice + addOns + t.travelFee - t.discountAmount
      );

      if (!isCancelled) projected += expected;
      if (bStatus === "completed") completedValue += expected;

      discounts += t.discountAmount;
      refunds += t.refundAmount;

      const isCollected =
        t.paymentStatus === "paid" ||
        t.paymentStatus === "partially_paid" ||
        (t.paymentStatus === "refunded" && t.grossReceived > 0);

      if (isCollected) {
        grossCollected += t.grossReceived;
        netCollected += t.netReceived;
        tips += t.tipAmount;
        if (t.experience === "mobile") {
          travelCollected += t.travelFee;
          byExperience.mobile += t.netReceived;
        } else {
          byExperience.studio += t.netReceived;
        }
        if (t.actualPaymentMethod && t.actualPaymentMethod in byMethod) {
          byMethod[t.actualPaymentMethod] += t.netReceived;
          byMethodCount[t.actualPaymentMethod] += 1;
        }
      }

      if (!isCancelled && (t.paymentStatus === "unpaid" || t.paymentStatus === "partially_paid")) {
        outstanding += Math.max(0, expected + t.tipAmount - t.grossReceived);
      }
    }

    return {
      projected,
      completedValue,
      grossCollected,
      netCollected,
      tips,
      travelCollected,
      discounts,
      refunds,
      outstanding,
      byMethod,
      byMethodCount,
      byExperience,
    };
  }, [filteredTxns, bookingStatusById]);

  // Daily Bar Chart (up to 14 recent days with activity)
  const dailySeries = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of filteredTxns) {
      if (t.paymentStatus === "unpaid") continue;
      const d = t.transactionDate || t.appointmentDate;
      map.set(d, (map.get(d) ?? 0) + t.netReceived);
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-14)
      .map(([date, val]) => ({ label: date.slice(5), value: Math.round(val * 100) / 100 }));
  }, [filteredTxns]);

  // Monthly Comparison Chart
  const monthlySeries = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of filteredTxns) {
      if (t.paymentStatus === "unpaid") continue;
      const ym = (t.transactionDate || t.appointmentDate).slice(0, 7);
      map.set(ym, (map.get(ym) ?? 0) + t.netReceived);
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-12)
      .map(([ym, val]) => ({ label: ym, value: Math.round(val * 100) / 100 }));
  }, [filteredTxns]);

  // Service Performance
  const topServices = useMemo(() => {
    const map = new Map<string, { name: string; count: number; collected: number }>();
    for (const t of filteredTxns) {
      const bStatus = t.bookingId ? bookingStatusById.get(t.bookingId) : undefined;
      if (bStatus === "cancelled" || bStatus === "declined" || bStatus === "no_show") continue;
      const cur = map.get(t.actualServiceName) ?? {
        name: t.actualServiceName,
        count: 0,
        collected: 0,
      };
      cur.count += 1;
      if (t.paymentStatus !== "unpaid") {
        cur.collected += t.netReceived;
      }
      map.set(t.actualServiceName, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.collected - a.collected || b.count - a.count);
  }, [filteredTxns, bookingStatusById]);

  // Busiest Days & Times
  const busiestDays = useMemo(() => {
    const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const counts = new Array(7).fill(0);
    for (const t of filteredTxns) {
      const bStatus = t.bookingId ? bookingStatusById.get(t.bookingId) : undefined;
      if (bStatus === "cancelled" || bStatus === "declined") continue;
      const d = new Date(`${t.appointmentDate}T12:00:00Z`).getUTCDay();
      counts[d] += 1;
    }
    return names.map((label, i) => ({ label, value: counts[i] }));
  }, [filteredTxns, bookingStatusById]);

  const busiestHours = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of filteredTxns) {
      const bStatus = t.bookingId ? bookingStatusById.get(t.bookingId) : undefined;
      if (bStatus === "cancelled" || bStatus === "declined") continue;
      map.set(t.appointmentTime, (map.get(t.appointmentTime) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [filteredTxns, bookingStatusById]);

  // Location Analytics (Weekday Long Beach vs Weekend Costa Mesa vs Mobile Cities)
  const locationRows = useMemo(() => {
    const map = new Map<
      string,
      { location: string; count: number; projected: number; collected: number; travel: number }
    >();
    for (const t of filteredTxns) {
      const bStatus = t.bookingId ? bookingStatusById.get(t.bookingId) : undefined;
      const isCancelled =
        bStatus === "cancelled" || bStatus === "declined" || bStatus === "no_show";

      let locKey = "Surrounding Areas (Mobile)";
      if (t.experience === "studio") {
        const d = new Date(`${t.appointmentDate}T12:00:00Z`).getUTCDay();
        locKey =
          d === 0 || d === 6
            ? `Weekend Studio (${getStudioLocationLabelForDate(t.appointmentDate, settings.weekdayStudioLocation, settings.weekendStudioLocation)})`
            : `Weekday Studio (${getStudioLocationLabelForDate(t.appointmentDate, settings.weekdayStudioLocation, settings.weekendStudioLocation)})`;
      } else {
        const cLower = `${t.serviceCity} ${t.serviceLocation}`.toLowerCase();
        if (cLower.includes("orange")) locKey = "Orange County, CA (Mobile)";
        else if (cLower.includes("whittier")) locKey = "Whittier, CA (Mobile)";
        else if (cLower.includes("norwalk")) locKey = "Norwalk, CA (Mobile)";
        else if (cLower.includes("long beach")) locKey = "Long Beach, CA (Mobile)";
      }

      const cur = map.get(locKey) ?? {
        location: locKey,
        count: 0,
        projected: 0,
        collected: 0,
        travel: 0,
      };
      cur.count += 1;
      const addOns = t.additionalServices.reduce((s, a) => s + Number(a.price || 0), 0);
      const expected = Math.max(0, t.finalServicePrice + addOns + t.travelFee - t.discountAmount);
      if (!isCancelled) cur.projected += expected;
      if (t.paymentStatus !== "unpaid") {
        cur.collected += t.netReceived;
        cur.travel += t.travelFee;
      }
      map.set(locKey, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.collected - a.collected || b.count - a.count);
  }, [filteredTxns, bookingStatusById, settings]);

  const exportFinancialSummaryCsv = () => {
    downloadCsvReport(
      `tarasco-financial-summary-${bounds.startIso}-to-${bounds.endIso}.csv`,
      ["Metric", "Amount (USD)"],
      [
        ["Projected Scheduled Revenue", summary.projected.toFixed(2)],
        ["Completed Service Value", summary.completedValue.toFixed(2)],
        ["Amount Received (Gross)", summary.grossCollected.toFixed(2)],
        ["Tips Collected", summary.tips.toFixed(2)],
        ["Travel Fees Collected", summary.travelCollected.toFixed(2)],
        ["Discounts Applied", summary.discounts.toFixed(2)],
        ["Refunds Issued", summary.refunds.toFixed(2)],
        ["Net Collections", summary.netCollected.toFixed(2)],
        ["Outstanding Unpaid Balance", summary.outstanding.toFixed(2)],
        ["Apple Pay Collected", summary.byMethod.apple_pay.toFixed(2)],
        ["Zelle Collected", summary.byMethod.zelle.toFixed(2)],
        ["Cash App Collected", summary.byMethod.cash_app.toFixed(2)],
      ]
    );
  };

  const exportAnalyticsPdf = () => {
    downloadPdfReport({
      filename: `tarasco-analytics-${bounds.startIso}-to-${bounds.endIso}.pdf`,
      title: "Financial & Location Revenue Report",
      subtitle: `Period: ${bounds.startIso} to ${bounds.endIso} (Pacific Time)`,
      metrics: [
        { label: "Net Collected", value: `$${summary.netCollected.toFixed(2)}` },
        { label: "Projected Revenue", value: `$${summary.projected.toFixed(2)}` },
        { label: "Outstanding Due", value: `$${summary.outstanding.toFixed(2)}` },
        { label: "Apple Pay", value: `$${summary.byMethod.apple_pay.toFixed(2)}` },
        { label: "Zelle", value: `$${summary.byMethod.zelle.toFixed(2)}` },
        { label: "Cash App", value: `$${summary.byMethod.cash_app.toFixed(2)}` },
      ],
      columns: [
        { header: "Location / Segment", widthChars: 34 },
        { header: "Appts", widthChars: 8 },
        { header: "Projected", widthChars: 13 },
        { header: "Collected", widthChars: 13 },
        { header: "Travel", widthChars: 11 },
      ],
      rows: locationRows.map((l) => [
        l.location,
        l.count,
        `$${l.projected.toFixed(2)}`,
        `$${l.collected.toFixed(2)}`,
        `$${l.travel.toFixed(2)}`,
      ]),
    });
  };

  const exportProvidersCsv = () => {
    downloadCsvReport(
      `tarasco-payment-methods-${bounds.startIso}-to-${bounds.endIso}.csv`,
      ["Payment Method", "Transactions", "Collected ($)", "Share (%)"],
      (["apple_pay", "zelle", "cash_app"] as const).map((m) => {
        const val = summary.byMethod[m];
        const count = summary.byMethodCount[m];
        const pct = summary.netCollected > 0 ? ((val / summary.netCollected) * 100).toFixed(1) : "0.0";
        return [formatPaymentMethodLabel(m), count, val.toFixed(2), `${pct}%`];
      })
    );
  };

  return (
    <div className="space-y-6">
      {/* Date & Segment Filters */}
      <div className="bg-[#0B0B0B] border border-white/5 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: "today", label: "Daily (Today)" },
                { id: "week", label: "Weekly" },
                { id: "month", label: "Monthly" },
                { id: "year", label: "Annual" },
                { id: "all", label: "All Time" },
                { id: "custom", label: "Custom" },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPreset(p.id)}
                className={`px-3.5 py-2 text-xs font-mono uppercase border transition-colors min-h-[38px] ${
                  preset === p.id
                    ? "border-[#B11226] bg-[#B11226] text-white font-bold"
                    : "border-white/10 bg-[#111111] text-white/65 hover:text-white"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={exportFinancialSummaryCsv}
              className="px-3.5 py-2 bg-[#111111] hover:bg-white/5 border border-white/10 text-white text-[11px] font-mono uppercase flex items-center gap-1.5 min-h-[38px]"
            >
              <Download className="w-3.5 h-3.5 text-[#B11226]" />
              Summary CSV
            </button>
            <button
              type="button"
              onClick={exportProvidersCsv}
              className="px-3.5 py-2 bg-[#111111] hover:bg-white/5 border border-white/10 text-white text-[11px] font-mono uppercase flex items-center gap-1.5 min-h-[38px]"
            >
              <Download className="w-3.5 h-3.5 text-[#B11226]" />
              Methods CSV
            </button>
            <button
              type="button"
              onClick={exportAnalyticsPdf}
              className="px-3.5 py-2 bg-[#111111] hover:bg-white/5 border border-white/10 text-white text-[11px] font-mono uppercase flex items-center gap-1.5 min-h-[38px]"
            >
              <Download className="w-3.5 h-3.5 text-[#B11226]" />
              Report PDF
            </button>
          </div>
        </div>

        {preset === "custom" && (
          <div className="grid grid-cols-2 sm:w-96 gap-3">
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="bg-[#111111] border border-white/10 text-white px-3 py-2 text-xs font-mono"
            />
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="bg-[#111111] border border-white/10 text-white px-3 py-2 text-xs font-mono"
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <select
            value={serviceFilter}
            onChange={(e) => setServiceFilter(e.target.value)}
            className="bg-[#111111] border border-white/10 text-white px-3 py-2 outline-none"
          >
            <option value="all">All Services</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            value={expFilter}
            onChange={(e) => setExpFilter(e.target.value)}
            className="bg-[#111111] border border-white/10 text-white px-3 py-2 outline-none"
          >
            <option value="all">Studio &amp; Mobile</option>
            <option value="studio">In-Studio Only</option>
            <option value="mobile">Mobile Only</option>
          </select>
          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            className="bg-[#111111] border border-white/10 text-white px-3 py-2 outline-none"
          >
            <option value="all">All Payment Methods</option>
            <option value="apple_pay">Apple Pay</option>
            <option value="zelle">Zelle</option>
            <option value="cash_app">Cash App</option>
          </select>
        </div>
      </div>

      {/* Individual Payment Method Breakdown Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {(
          [
            { id: "apple_pay", label: "Apple Pay Revenue" },
            { id: "zelle", label: "Zelle Revenue" },
            { id: "cash_app", label: "Cash App Revenue" },
          ] as const
        ).map((item) => {
          const val = summary.byMethod[item.id];
          const count = summary.byMethodCount[item.id];
          const pct = summary.netCollected > 0 ? Math.round((val / summary.netCollected) * 100) : 0;
          return (
            <div key={item.id} className="bg-[#0B0B0B] border border-white/10 p-4 flex justify-between items-center">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-white/50 block mb-1">
                  {item.label}
                </span>
                <span className="text-2xl font-black font-mono text-white tabular-nums">
                  ${val.toFixed(2)}
                </span>
                <span className="text-[10px] font-mono text-white/45 block mt-0.5">
                  {count} recorded payments · {pct}% share
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Financial Accuracy Breakdown Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Net Collected", val: summary.netCollected, highlight: "text-emerald-400" },
          { label: "Amount Received (Gross)", val: summary.grossCollected, highlight: "text-white" },
          { label: "Projected Scheduled", val: summary.projected, highlight: "text-white/80" },
          { label: "Outstanding Balance", val: summary.outstanding, highlight: "text-[#B11226]" },
          { label: "Tips Collected", val: summary.tips, highlight: "text-white" },
          { label: "Travel Fees Paid", val: summary.travelCollected, highlight: "text-white" },
          { label: "Discounts Applied", val: summary.discounts, highlight: "text-white/60" },
          { label: "Refunds Issued", val: summary.refunds, highlight: "text-white/60" },
        ].map((card) => (
          <div key={card.label} className="bg-[#0B0B0B] border border-white/5 p-4">
            <span className="text-[10px] font-mono uppercase tracking-wider text-white/45 block mb-1">
              {card.label}
            </span>
            <span className={`text-xl font-black font-mono tabular-nums ${card.highlight}`}>
              ${card.val.toFixed(2)}
            </span>
          </div>
        ))}
      </div>

      {/* Interactive Charts Row 1 */}
      <div className="grid lg:grid-cols-2 gap-6">
        <BarChartCard
          title="Daily Collected Revenue"
          subtitle="Net payments recorded per transaction date"
          data={dailySeries}
        />
        <TrendLineChartCard
          title="Revenue Growth Trend"
          subtitle="Net collection progression across active days"
          data={dailySeries}
        />
      </div>

      {/* Interactive Charts Row 2 */}
      <div className="grid lg:grid-cols-2 gap-6">
        <DonutChartCard
          title="Revenue by Payment Method"
          subtitle="Recorded share across Apple Pay, Zelle, and Cash App"
          slices={[
            { label: "Apple Pay", value: summary.byMethod.apple_pay, color: "#FFFFFF" },
            { label: "Zelle", value: summary.byMethod.zelle, color: "#B11226" },
            { label: "Cash App", value: summary.byMethod.cash_app, color: "#10B981" },
          ]}
        />
        <BarChartCard
          title="Monthly Revenue Comparison"
          subtitle="Net monthly totals across active year/period"
          data={monthlySeries}
        />
      </div>

      {/* Studio vs Mobile & Popular Services & Peak Days */}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="bg-[#0B0B0B] border border-white/5 p-5 space-y-4">
          <h4 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#B11226]" />
            Studio vs. Mobile Revenue
          </h4>
          <div className="space-y-3 text-xs">
            {[
              { label: "In-Studio Collected", val: summary.byExperience.studio },
              { label: "Mobile Service Collected", val: summary.byExperience.mobile },
            ].map((item) => {
              const total = summary.byExperience.studio + summary.byExperience.mobile;
              const pct = total > 0 ? Math.round((item.val / total) * 100) : 0;
              return (
                <div key={item.label} className="space-y-1.5">
                  <div className="flex justify-between font-mono">
                    <span className="text-white/80">{item.label}</span>
                    <span className="text-white font-bold">
                      ${item.val.toFixed(2)} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 bg-white/5 overflow-hidden">
                    <div className="h-full bg-[#B11226]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-4 border-t border-white/10">
            <h5 className="text-[10px] font-mono uppercase text-white/45 mb-2">
              Busiest Appointment Times
            </h5>
            <div className="space-y-1.5 text-xs">
              {busiestHours.map(([time, count]) => (
                <div key={time} className="flex justify-between font-mono">
                  <span className="text-white/75">{time}</span>
                  <span className="text-[#B11226] font-bold">{count} bookings</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="bg-[#0B0B0B] border border-white/5 p-5 space-y-3">
          <h4 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#B11226]" />
            Top-Earning Services
          </h4>
          {topServices.length === 0 ? (
            <p className="text-xs text-white/45">No service activity in period.</p>
          ) : (
            <div className="space-y-2.5 text-xs">
              {topServices.slice(0, 7).map((s) => (
                <div
                  key={s.name}
                  className="flex justify-between items-center pb-2 border-b border-white/5"
                >
                  <div>
                    <span className="text-white font-semibold block">{s.name}</span>
                    <span className="text-[10px] font-mono text-white/45">
                      {s.count} appointments
                    </span>
                  </div>
                  <span className="font-mono font-bold text-emerald-400">
                    ${s.collected.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <BarChartCard
          title="Busiest Days of Week"
          subtitle="Appointment volume by weekday"
          valuePrefix=""
          data={busiestDays}
        />
      </div>

      {/* Location Analytics Table */}
      <div className="bg-[#0B0B0B] border border-white/5 p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#B11226]" />
              Location Analytics (Weekday Studio, Weekend Studio &amp; Mobile Regions)
            </h4>
            <p className="text-xs text-[#A1A1A1] mt-0.5">
              Compares Long Beach weekday studio, Costa Mesa weekend studio, Orange County, Whittier, Norwalk, Long Beach mobile, and surrounding areas.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[640px]">
            <thead>
              <tr className="border-b border-white/10 text-[10px] font-mono uppercase text-white/50">
                <th className="py-3 px-3">Location / Service Area</th>
                <th className="py-3 px-3 text-right">Appointments</th>
                <th className="py-3 px-3 text-right">Projected</th>
                <th className="py-3 px-3 text-right">Net Collected</th>
                <th className="py-3 px-3 text-right">Travel Fees</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {locationRows.map((l) => (
                <tr key={l.location}>
                  <td className="py-3 px-3 font-semibold text-white">{l.location}</td>
                  <td className="py-3 px-3 text-right font-mono text-white/80">{l.count}</td>
                  <td className="py-3 px-3 text-right font-mono text-white/75">
                    ${l.projected.toFixed(2)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono font-bold text-emerald-400">
                    ${l.collected.toFixed(2)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-[#B11226]">
                    ${l.travel.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
