import { mobilePrice } from "../pricing";
import React, { useState, useEffect, useCallback, useMemo } from "react";
import { motion } from "motion/react";
import {
  Lock,
  Calendar,
  ShieldAlert,
  LogOut,
  Scissors,
  Users,
  Eye,
  EyeOff,
  CheckCircle2,
  RefreshCw,
  LayoutDashboard,
  DollarSign,
  BarChart3,
  Settings,
  CalendarDays,
  Download,
  AlertTriangle,
} from "lucide-react";
import { SERVICES, Service, Booking } from "../data";
import { DEFAULT_PUBLIC_SETTINGS } from "../hooks/useBusinessSettings";
import type {
  AuditLogEntry,
  BusinessSettings,
  CustomerProfile,
  TransactionRecord,
} from "../types/business";
import {
  getDateRangeBounds,
  getPacificTodayIso,
  isDateInRange,
  type DateRangePreset,
} from "../utils/dateFilters";
import { downloadCsvReport, downloadPdfReport } from "../utils/exports";
import AdminAppointments from "./admin/AdminAppointments";
import AdminCalendar from "./admin/AdminCalendar";
import AdminCustomers from "./admin/AdminCustomers";
import AdminPayments from "./admin/AdminPayments";
import AdminAnalytics from "./admin/AdminAnalytics";
import AdminSettings from "./admin/AdminSettings";
import PaymentEditorModal from "./admin/PaymentEditorModal";

type AdminSection =
  | "overview"
  | "appointments"
  | "calendar"
  | "customers"
  | "payments"
  | "analytics"
  | "pricing"
  | "settings";

export default function Admin() {
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [gatewayChecking, setGatewayChecking] = useState(true);
  const [supabaseConfigured, setSupabaseConfigured] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [schemaIssue, setSchemaIssue] = useState("");

  // Dashboard Core State
  const [activeSection, setActiveSection] = useState<AdminSection>("overview");
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerProfile[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [businessSettings, setBusinessSettings] = useState<BusinessSettings>(
    DEFAULT_PUBLIC_SETTINGS
  );
  const [editingServices, setEditingServices] = useState<Service[]>(SERVICES);

  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState("");
  const [migrationMissing, setMigrationMissing] = useState(false);

  // Overview Date Filter
  const [overviewPreset, setOverviewPreset] = useState<DateRangePreset>("today");
  const [overviewCustomStart, setOverviewCustomStart] = useState("");
  const [overviewCustomEnd, setOverviewCustomEnd] = useState("");

  // Pricing Editor Feedback
  const [savingPricing, setSavingPricing] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");

  // Payment Editor Modal Target
  const [editingTransaction, setEditingTransaction] = useState<TransactionRecord | null>(null);

  // Check server gateway status on mount
  useEffect(() => {
    let active = true;
    const checkGateway = async () => {
      try {
        const res = await fetch("/api/admin");
        if (!res.ok) return;
        const data = await res.json();
        if (active) {
          setSupabaseConfigured(Boolean(data.supabaseConfigured));
          setNeedsSetup(Boolean(data.needsSetup));
          setSchemaIssue(typeof data.schemaIssue === "string" ? data.schemaIssue : "");
        }
      } catch {
        if (active) {
          setLoginError("Unable to reach server authentication gateway.");
        }
      } finally {
        if (active) {
          setGatewayChecking(false);
        }
      }
    };
    checkGateway();
    return () => {
      active = false;
    };
  }, []);

  const loadAllAdminData = useCallback(async (token: string) => {
    setDashboardLoading(true);
    setDashboardError("");
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const [bookingsRes, txnsRes, custRes, settingsRes, servicesRes] =
        await Promise.all([
          fetch("/api/bookings", { headers }),
          fetch("/api/transactions", { headers }),
          fetch("/api/customers", { headers }),
          fetch("/api/settings", { headers }),
          fetch("/api/services"),
        ]);

      if (bookingsRes.status === 401 || txnsRes.status === 401) {
        setAuthToken(null);
        setBookings([]);
        setLoginError("Session expired. Please sign in again.");
        return;
      }

      const [bData, tData, cData, sData, svcData] = await Promise.all([
        bookingsRes.json().catch(() => ({})),
        txnsRes.json().catch(() => ({})),
        custRes.json().catch(() => ({})),
        settingsRes.json().catch(() => ({})),
        servicesRes.json().catch(() => ({})),
      ]);

      if (!bookingsRes.ok) {
        setDashboardError(bData.error || "Failed to load bookings.");
      } else {
        setBookings(Array.isArray(bData.bookings) ? bData.bookings : []);
      }

      if (!txnsRes.ok || !custRes.ok) {
        setDashboardError(tData.error || cData.error || "Financial or customer data is unavailable. Refresh before using reports.");
      }
      if (txnsRes.ok) {
        setTransactions(Array.isArray(tData.transactions) ? tData.transactions : []);
        setAuditLogs(Array.isArray(tData.auditLogs) ? tData.auditLogs : []);
      }

      if (custRes.ok) {
        setCustomers(Array.isArray(cData.customers) ? cData.customers : []);
      }

      if (settingsRes.ok && sData.settings) {
        setBusinessSettings(sData.settings);
      }

      if (servicesRes.ok && Array.isArray(svcData.services) && svcData.services.length > 0) {
        setEditingServices(svcData.services);
      }

      setMigrationMissing(
        Boolean(tData.migrationMissing || cData.migrationMissing)
      );
    } catch {
      setDashboardError("Network error while loading dashboard data from Supabase.");
    } finally {
      setDashboardLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authToken) {
      loadAllAdminData(authToken);
    }
  }, [authToken, loadAllAdminData]);

  const handleLoginOrSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authLoading) return;

    if (!supabaseConfigured) {
      setLoginError(
        "Supabase is not configured yet. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on the server."
      );
      return;
    }

    if (needsSetup) {
      if (password.trim().length < 8) {
        setLoginError("Administrator passkey must be at least 8 characters.");
        return;
      }
      if (password !== confirmPassword) {
        setLoginError("Passkeys do not match.");
        return;
      }
    } else if (!password) {
      setLoginError("Please enter the administrator passkey.");
      return;
    }

    setAuthLoading(true);
    setLoginError("");

    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: needsSetup ? "setup" : "login",
          password,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token) {
        setLoginError(data.error || "Authentication failed.");
        return;
      }

      setAuthToken(data.token);
      setNeedsSetup(false);
      setPassword("");
      setConfirmPassword("");
    } catch {
      setLoginError("Network error while connecting to the authentication server.");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    const tokenToRevoke = authToken;
    setAuthToken(null);
    setBookings([]);
    setTransactions([]);
    setCustomers([]);
    setDashboardError("");

    if (tokenToRevoke) {
      try {
        await fetch("/api/admin", {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${tokenToRevoke}`,
          },
        });
      } catch {
        // Ignore network errors on sign out
      }
    }
  };

  const handleServiceFieldChange = (
    serviceId: string,
    field: "priceComeToMe" | "durationMin",
    value: number
  ) => {
    setEditingServices((prev) =>
      prev.map((s) => {
        if (s.id !== serviceId) return s;
        if (field === "durationMin") {
          const cleanDur = Number.isFinite(value) ? Math.max(15, Math.min(240, Math.round(value))) : s.durationMin;
          return { ...s, durationMin: cleanDur, duration: `${cleanDur} min` };
        }
        return { ...s, priceComeToMe: value, priceMobile: mobilePrice(value) };
      })
    );
  };

  const handleSavePricing = async () => {
    if (!authToken || savingPricing) return;
    setSavingPricing(true);
    setDashboardError("");
    setSaveMessage("");

    try {
      const res = await fetch("/api/services", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ services: editingServices }),
      });

      if (res.status === 401) {
        setAuthToken(null);
        setLoginError("Session expired. Please sign in again.");
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDashboardError(data.error || "Failed to save service prices.");
        return;
      }

      if (Array.isArray(data.services)) {
        setEditingServices(data.services);
      }
      setSaveMessage("Service rates & durations saved to database!");
      window.dispatchEvent(new Event("pricing_updated"));
      setTimeout(() => setSaveMessage(""), 3000);
    } catch {
      setDashboardError("Network error while saving service pricing.");
    } finally {
      setSavingPricing(false);
    }
  };

  const handleResetPricing = async () => {
    if (!authToken || savingPricing) return;
    setSavingPricing(true);
    setDashboardError("");
    setSaveMessage("");

    try {
      const res = await fetch("/api/services", {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });

      if (res.status === 401) {
        setAuthToken(null);
        setLoginError("Session expired. Please sign in again.");
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDashboardError(data.error || "Failed to reset pricing.");
        return;
      }

      setEditingServices(Array.isArray(data.services) ? data.services : SERVICES);
      setSaveMessage("Service rates & durations restored to defaults!");
      window.dispatchEvent(new Event("pricing_updated"));
      setTimeout(() => setSaveMessage(""), 3000);
    } catch {
      setDashboardError("Network error while resetting service pricing.");
    } finally {
      setSavingPricing(false);
    }
  };

  // Overview Real-Time Calculations (Pacific Time)
  const overviewMetrics = useMemo(() => {
    const today = getPacificTodayIso();
    const weekBounds = getDateRangeBounds("week");
    const monthBounds = getDateRangeBounds("month");
    const activeBounds = getDateRangeBounds(
      overviewPreset,
      overviewCustomStart,
      overviewCustomEnd
    );

    const todayAppts = bookings.filter(
      (b) => b.date === today && b.status !== "cancelled" && b.status !== "declined"
    );
    const upcomingAppts = bookings.filter(
      (b) => b.date >= today && (b.status === "approved" || b.status === "pending")
    );
    const completedAppts = bookings.filter((b) => b.status === "completed");
    const cancelledOrNoShow = bookings.filter(
      (b) => b.status === "cancelled" || b.status === "declined" || b.status === "no_show"
    );

    const bookingStatusMap = new Map(bookings.map((b) => [b.id, b.status]));

    const sumCollectedInRange = (startIso: string, endIso: string) =>
      transactions
        .filter(
          (t) =>
            isDateInRange(t.transactionDate || t.appointmentDate, startIso, endIso) &&
            (t.paymentStatus !== "unpaid")
        )
        .reduce((s, t) => s + t.netReceived, 0);

    const todayRevenue = sumCollectedInRange(today, today);
    const weeklyRevenue = sumCollectedInRange(weekBounds.startIso, weekBounds.endIso);
    const monthlyRevenue = sumCollectedInRange(monthBounds.startIso, monthBounds.endIso);

    const rangeTxns = transactions.filter((t) =>
      isDateInRange(t.transactionDate || t.appointmentDate, activeBounds.startIso, activeBounds.endIso)
    );

    let rangeProjected = 0;
    let rangeCollected = 0;
    let paidTxnCount = 0;

    for (const t of rangeTxns) {
      const bStatus = t.bookingId ? bookingStatusMap.get(t.bookingId) : undefined;
      const isCancelled =
        bStatus === "cancelled" || bStatus === "declined" || bStatus === "no_show";
      const addOns = t.additionalServices.reduce((s, a) => s + Number(a.price || 0), 0);
      const expected = Math.max(
        0,
        t.finalServicePrice + addOns + t.travelFee - t.discountAmount
      );
      if (!isCancelled) rangeProjected += expected;
      if (t.paymentStatus !== "unpaid") {
        rangeCollected += t.netReceived;
        paidTxnCount += 1;
      }
    }

    const totalOutstanding = transactions.reduce((s, t) => {
      const bStatus = t.bookingId ? bookingStatusMap.get(t.bookingId) : undefined;
      if (bStatus === "cancelled" || bStatus === "declined" || bStatus === "no_show") return s;
      if (t.paymentStatus !== "unpaid" && t.paymentStatus !== "partially_paid") return s;
      const addOns = t.additionalServices.reduce((acc, a) => acc + Number(a.price || 0), 0);
      const exp = Math.max(
        0,
        t.finalServicePrice + addOns + t.travelFee - t.discountAmount + t.tipAmount
      );
      return s + Math.max(0, exp - t.grossReceived);
    }, 0);

    const returningCustomers = customers.filter((c) => c.totalVisits >= 2).length;
    const avgTransactionValue = paidTxnCount > 0 ? rangeCollected / paidTxnCount : 0;

    return {
      today,
      activeBounds,
      todayAppts,
      upcomingCount: upcomingAppts.length,
      completedCount: completedAppts.length,
      cancelledCount: cancelledOrNoShow.length,
      todayRevenue,
      weeklyRevenue,
      monthlyRevenue,
      rangeProjected,
      rangeCollected,
      totalOutstanding,
      totalCustomers: customers.length,
      returningCustomers,
      avgTransactionValue,
    };
  }, [
    bookings,
    transactions,
    customers,
    overviewPreset,
    overviewCustomStart,
    overviewCustomEnd,
  ]);

  const exportOverviewPeriodReport = (period: "daily" | "weekly" | "monthly" | "annual", format: "csv" | "pdf") => {
    const presetMap: Record<typeof period, DateRangePreset> = {
      daily: "today",
      weekly: "week",
      monthly: "month",
      annual: "year",
    };
    const bounds = getDateRangeBounds(presetMap[period]);
    const rows = transactions.filter((t) =>
      isDateInRange(t.transactionDate || t.appointmentDate, bounds.startIso, bounds.endIso)
    );
    const titleLabel = `${period.toUpperCase()} FINANCIAL REPORT (${bounds.startIso} to ${bounds.endIso})`;
    const filename = `tarasco-${period}-report-${bounds.startIso}.${format}`;

    if (format === "csv") {
      downloadCsvReport(
        filename,
        ["Transaction Date", "Appointment Date", "Time", "Customer", "Service", "Location", "Payment Status", "Method", "Net Received"],
        rows.map((r) => [
          r.transactionDate || r.appointmentDate,
          r.appointmentDate,
          r.appointmentTime,
          r.customerName,
          r.actualServiceName,
          r.serviceCity,
          r.paymentStatus,
          r.actualPaymentMethod || "",
          r.netReceived.toFixed(2),
        ])
      );
    } else {
      const collected = rows
        .filter((r) => r.paymentStatus !== "unpaid")
        .reduce((s, r) => s + r.netReceived, 0);
      downloadPdfReport({
        filename,
        title: titleLabel,
        metrics: [
          { label: "Appointments", value: String(rows.length) },
          { label: "Net Collected", value: `$${collected.toFixed(2)}` },
        ],
        columns: [
          { header: "Date", widthChars: 11 },
          { header: "Customer", widthChars: 18 },
          { header: "Service", widthChars: 20 },
          { header: "Status", widthChars: 11 },
          { header: "Net", widthChars: 10 },
        ],
        rows: rows.map((r) => [
          r.appointmentDate,
          r.customerName,
          r.actualServiceName,
          r.paymentStatus,
          `$${r.netReceived.toFixed(2)}`,
        ]),
      });
    }
  };

  // LOGIN GATEWAY (Preserved clean luxury dark aesthetic)
  if (!authToken) {
    return (
      <div className="min-h-[calc(100vh-80px)] bg-[#050505] flex items-center justify-center px-4 py-12">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5 }}
          className="w-full max-w-md bg-[#0B0B0B] border border-white/5 p-8 relative overflow-hidden"
        >
          <div className="absolute top-0 left-0 w-full h-[3px] bg-[#B11226]" />

          <div className="text-center mb-8">
            <div className="inline-flex p-3 bg-[#111111] border border-white/5 text-[#B11226] mb-4">
              <Lock className="w-6 h-6" />
            </div>
            <h3 className="font-anton text-3xl text-white uppercase tracking-wider mb-1">
              TARASCO ADMIN
            </h3>
            <p className="text-xs text-[#A1A1A1] uppercase tracking-widest font-mono">
              {needsSetup ? "First-Run Passkey Setup" : "Business Management Terminal"}
            </p>
          </div>

          {!gatewayChecking && !supabaseConfigured && (
            <div className="mb-6 p-3 bg-yellow-500/10 border border-yellow-500/20 text-xs text-yellow-200/90 font-medium leading-relaxed flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-yellow-500 shrink-0 mt-0.5" />
              <span>
                Database configuration required: set <code className="font-mono">SUPABASE_URL</code> and{" "}
                <code className="font-mono">SUPABASE_SERVICE_ROLE_KEY</code> on the server.
              </span>
            </div>
          )}

          {!gatewayChecking && supabaseConfigured && schemaIssue && (
            <div className="mb-6 p-3 bg-yellow-500/10 border border-yellow-500/20 text-xs text-yellow-200/90 font-medium leading-relaxed flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-yellow-500 shrink-0 mt-0.5" />
              <span>{schemaIssue}</span>
            </div>
          )}

          {loginError && (
            <div className="mb-6 p-3 bg-[#B11226]/10 border border-[#B11226]/20 text-xs text-white/95 font-medium leading-relaxed flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-[#B11226] shrink-0 mt-0.5" />
              <span>{loginError}</span>
            </div>
          )}

          <form onSubmit={handleLoginOrSetup} className="space-y-6">
            <div className="relative">
              <label className="block text-[10px] uppercase tracking-widest text-[#A1A1A1] font-mono mb-2">
                {needsSetup ? "Create Administrator Passkey (Min 8 chars)" : "Administrator Passkey"}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={needsSetup ? "Choose a strong passkey" : "Enter administrator passkey"}
                  className="w-full bg-[#111111] border border-white/10 hover:border-white/20 focus:border-[#B11226] text-white px-4 py-3 text-sm outline-none rounded-none tracking-widest font-mono"
                  autoFocus
                  disabled={gatewayChecking || !supabaseConfigured}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-white/40 hover:text-white"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {needsSetup && (
              <div className="relative">
                <label className="block text-[10px] uppercase tracking-widest text-[#A1A1A1] font-mono mb-2">
                  Confirm Passkey
                </label>
                <input
                  type={showPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter passkey"
                  className="w-full bg-[#111111] border border-white/10 hover:border-white/20 focus:border-[#B11226] text-white px-4 py-3 text-sm outline-none rounded-none tracking-widest font-mono"
                  disabled={gatewayChecking || !supabaseConfigured}
                />
              </div>
            )}

            <button
              type="submit"
              disabled={gatewayChecking || authLoading || !supabaseConfigured}
              className="w-full py-4 bg-[#B11226] hover:bg-[#D11A2A] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold uppercase tracking-widest transition-colors shadow-lg shadow-[#B11226]/10 min-h-[48px]"
            >
              {gatewayChecking
                ? "Verifying Gateway..."
                : authLoading
                ? "Authenticating..."
                : needsSetup
                ? "Set Passkey & Unlock"
                : "Unlock Dashboard"}
            </button>
          </form>

          <div className="mt-8 text-center border-t border-white/5 pt-4">
            <p className="text-[10px] text-white/30 font-mono tracking-wider uppercase">
              LONG BEACH • COSTA MESA • ORANGE COUNTY
            </p>
          </div>
        </motion.div>
      </div>
    );
  }

  const navItems: Array<{ id: AdminSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "appointments", label: "Appointments", icon: Calendar },
    { id: "calendar", label: "Calendar", icon: CalendarDays },
    { id: "customers", label: "Customers", icon: Users },
    { id: "payments", label: "Payments", icon: DollarSign },
    { id: "analytics", label: "Analytics", icon: BarChart3 },
    { id: "pricing", label: "Services & Pricing", icon: Scissors },
    { id: "settings", label: "Business Settings", icon: Settings },
  ];

  const txnByBookingId = new Map<string, TransactionRecord>();
  for (const t of transactions) {
    if (t.bookingId) txnByBookingId.set(t.bookingId, t);
  }

  return (
    <div className="min-h-[calc(100vh-80px)] bg-[#050505] py-6 px-3 sm:px-6 md:py-10">
      <div className="max-w-7xl mx-auto">
        {/* Top Bar */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 pb-5 border-b border-white/10">
          <div>
            <span className="text-[10px] uppercase tracking-[0.25em] text-[#B11226] font-mono font-bold block mb-1">
              Tarasco Business Suite
            </span>
            <h2 className="text-2xl sm:text-4xl font-anton text-white uppercase tracking-wider">
              Management Control Center
            </h2>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={() => authToken && loadAllAdminData(authToken)}
              disabled={dashboardLoading}
              className="flex items-center gap-1.5 px-3.5 py-2.5 bg-[#111111] hover:bg-white/5 border border-white/10 text-white/80 text-xs uppercase tracking-wider font-mono min-h-[40px]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${dashboardLoading ? "animate-spin" : ""}`} />
              <span>Sync All</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-2 px-4 py-2.5 bg-[#111111] hover:bg-[#B11226] hover:text-white border border-white/10 hover:border-transparent text-white/80 text-xs uppercase tracking-widest font-semibold transition-all min-h-[40px]"
            >
              <LogOut className="w-4 h-4" />
              <span>Lock</span>
            </button>
          </div>
        </div>

        {/* Migration 002 Notice if DB tables aren't created yet */}
        {migrationMissing && (
          <div className="mb-6 p-4 bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold uppercase tracking-wider block mb-0.5">
                Additive Database Migration Ready
              </span>
              Existing bookings are displaying safely. Execute{" "}
              <code className="font-mono text-white">supabase/migrations/002_business_upgrade.sql</code>{" "}
              in your Supabase SQL Editor when ready to enable persistent manual transactions, audit logs, and custom business settings.
            </div>
          </div>
        )}

        {/* Error Banner */}
        {dashboardError && (
          <div className="mb-6 p-4 bg-[#B11226]/10 border border-[#B11226]/30 text-xs text-white font-medium flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-[#B11226] shrink-0 mt-0.5" />
              <span>{dashboardError}</span>
            </div>
            <button
              type="button"
              onClick={() => setDashboardError("")}
              className="text-white/60 hover:text-white font-mono uppercase text-[10px]"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Mobile-First Scrollable 8-Section Nav */}
        <nav className="flex overflow-x-auto border-b border-white/10 mb-8 gap-1 sm:gap-2 pb-px">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`px-3.5 sm:px-5 py-3.5 text-xs font-bold uppercase tracking-wider border-b-2 whitespace-nowrap flex items-center gap-2 transition-colors min-h-[44px] ${
                  active
                    ? "border-[#B11226] text-white"
                    : "border-transparent text-white/45 hover:text-white"
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? "text-[#B11226]" : ""}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* SECTION 1: OVERVIEW */}
        {activeSection === "overview" && (
          <div className="space-y-8">
            {/* Pacific Time Range Filter & Quick Exports */}
            <div className="bg-[#0B0B0B] border border-white/5 p-4 sm:p-5 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: "today", label: "Today" },
                    { id: "week", label: "This Week" },
                    { id: "month", label: "This Month" },
                    { id: "year", label: "This Year" },
                    { id: "all", label: "All Time" },
                    { id: "custom", label: "Custom" },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setOverviewPreset(p.id)}
                    className={`px-3 py-2 text-[11px] font-mono uppercase border min-h-[38px] ${
                      overviewPreset === p.id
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
                  onClick={() => exportOverviewPeriodReport("daily", "pdf")}
                  className="px-3 py-2 bg-[#111111] hover:bg-white/5 border border-white/10 text-white text-[10px] font-mono uppercase flex items-center gap-1 min-h-[38px]"
                >
                  <Download className="w-3 h-3 text-[#B11226]" />
                  Daily PDF
                </button>
                <button
                  type="button"
                  onClick={() => exportOverviewPeriodReport("weekly", "csv")}
                  className="px-3 py-2 bg-[#111111] hover:bg-white/5 border border-white/10 text-white text-[10px] font-mono uppercase flex items-center gap-1 min-h-[38px]"
                >
                  <Download className="w-3 h-3 text-[#B11226]" />
                  Weekly CSV
                </button>
                <button
                  type="button"
                  onClick={() => exportOverviewPeriodReport("monthly", "pdf")}
                  className="px-3 py-2 bg-[#111111] hover:bg-white/5 border border-white/10 text-white text-[10px] font-mono uppercase flex items-center gap-1 min-h-[38px]"
                >
                  <Download className="w-3 h-3 text-[#B11226]" />
                  Monthly PDF
                </button>
                <button
                  type="button"
                  onClick={() => exportOverviewPeriodReport("annual", "csv")}
                  className="px-3 py-2 bg-[#111111] hover:bg-white/5 border border-white/10 text-white text-[10px] font-mono uppercase flex items-center gap-1 min-h-[38px]"
                >
                  <Download className="w-3 h-3 text-[#B11226]" />
                  Annual CSV
                </button>
              </div>
            </div>

            {overviewPreset === "custom" && (
              <div className="grid grid-cols-2 sm:w-96 gap-3">
                <input
                  type="date"
                  value={overviewCustomStart}
                  onChange={(e) => setOverviewCustomStart(e.target.value)}
                  className="bg-[#111111] border border-white/10 text-white px-3 py-2 text-xs font-mono"
                />
                <input
                  type="date"
                  value={overviewCustomEnd}
                  onChange={(e) => setOverviewCustomEnd(e.target.value)}
                  className="bg-[#111111] border border-white/10 text-white px-3 py-2 text-xs font-mono"
                />
              </div>
            )}

            {/* Primary Real-Time Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-[#0B0B0B] border border-white/5 p-5">
                <span className="text-[10px] font-mono uppercase tracking-widest text-white/45 block mb-1.5">
                  Today&apos;s Appointments
                </span>
                <span className="text-3xl font-black text-white font-mono tabular-nums">
                  {overviewMetrics.todayAppts.length}
                </span>
                <span className="text-[10px] font-mono text-white/40 block mt-1">
                  {overviewMetrics.today} (PT)
                </span>
              </div>

              <div className="bg-[#0B0B0B] border border-white/5 p-5">
                <span className="text-[10px] font-mono uppercase tracking-widest text-white/45 block mb-1.5">
                  Upcoming Scheduled
                </span>
                <span className="text-3xl font-black text-emerald-400 font-mono tabular-nums">
                  {overviewMetrics.upcomingCount}
                </span>
                <span className="text-[10px] font-mono text-white/40 block mt-1">
                  {overviewMetrics.completedCount} completed · {overviewMetrics.cancelledCount} cancelled
                </span>
              </div>

              <div className="bg-[#0B0B0B] border border-white/5 p-5">
                <span className="text-[10px] font-mono uppercase tracking-widest text-white/45 block mb-1.5">
                  Today / Weekly / Monthly Collected
                </span>
                <span className="text-2xl sm:text-3xl font-black text-white font-mono tabular-nums">
                  ${overviewMetrics.todayRevenue.toFixed(2)}
                </span>
                <span className="text-[10px] font-mono text-white/55 block mt-1 tabular-nums">
                  Wk: ${overviewMetrics.weeklyRevenue.toFixed(0)} · Mo: $
                  {overviewMetrics.monthlyRevenue.toFixed(0)}
                </span>
              </div>

              <div className="bg-[#0B0B0B] border border-[#B11226]/25 p-5">
                <span className="text-[10px] font-mono uppercase tracking-widest text-[#B11226] font-bold block mb-1.5">
                  Outstanding Payments
                </span>
                <span className="text-3xl font-black text-[#B11226] font-mono tabular-nums">
                  ${overviewMetrics.totalOutstanding.toFixed(2)}
                </span>
                <span className="text-[10px] font-mono text-white/45 block mt-1">
                  Collected at time of service
                </span>
              </div>

              <div className="bg-[#0B0B0B] border border-white/5 p-5">
                <span className="text-[10px] font-mono uppercase tracking-widest text-white/45 block mb-1.5">
                  Period Projected vs Collected
                </span>
                <span className="text-2xl font-black text-emerald-400 font-mono tabular-nums">
                  ${overviewMetrics.rangeCollected.toFixed(2)}
                </span>
                <span className="text-[10px] font-mono text-white/50 block mt-1 tabular-nums">
                  Projected Quote: ${overviewMetrics.rangeProjected.toFixed(2)}
                </span>
              </div>

              <div className="bg-[#0B0B0B] border border-white/5 p-5">
                <span className="text-[10px] font-mono uppercase tracking-widest text-white/45 block mb-1.5">
                  Total Customers
                </span>
                <span className="text-3xl font-black text-white font-mono tabular-nums">
                  {overviewMetrics.totalCustomers}
                </span>
                <span className="text-[10px] font-mono text-white/40 block mt-1">
                  {overviewMetrics.returningCustomers} returning clients
                </span>
              </div>

              <div className="bg-[#0B0B0B] border border-white/5 p-5">
                <span className="text-[10px] font-mono uppercase tracking-widest text-white/45 block mb-1.5">
                  Average Transaction Value
                </span>
                <span className="text-3xl font-black text-white font-mono tabular-nums">
                  ${overviewMetrics.avgTransactionValue.toFixed(2)}
                </span>
                <span className="text-[10px] font-mono text-white/40 block mt-1">
                  Paid appointments in range
                </span>
              </div>

              <div className="bg-[#0B0B0B] border border-white/5 p-5 flex flex-col justify-between">
                <span className="text-[10px] font-mono uppercase tracking-widest text-white/45 block">
                  Quick Navigation
                </span>
                <div className="flex flex-col gap-2 mt-2">
                  <button
                    type="button"
                    onClick={() => setActiveSection("appointments")}
                    className="w-full py-2 bg-[#B11226] hover:bg-[#D11A2A] text-white text-[10px] font-mono uppercase font-bold"
                  >
                    Manage Appointments
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSection("payments")}
                    className="w-full py-2 bg-[#111111] hover:bg-white/10 border border-white/10 text-white text-[10px] font-mono uppercase"
                  >
                    Open Payment Ledger
                  </button>
                </div>
              </div>
            </div>

            {/* Today's Appointments Snapshot */}
            <div className="bg-[#0B0B0B] border border-white/5 p-5 sm:p-6 space-y-4">
              <div className="flex justify-between items-center">
                <h3 className="text-base font-bold text-white uppercase tracking-wider">
                  Today&apos;s Schedule ({overviewMetrics.today})
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveSection("calendar")}
                  className="text-xs font-mono text-[#B11226] hover:underline uppercase"
                >
                  Open Calendar →
                </button>
              </div>

              {overviewMetrics.todayAppts.length === 0 ? (
                <p className="text-xs text-white/45 font-mono py-4">
                  No active appointments scheduled for today ({overviewMetrics.today}).
                </p>
              ) : (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {overviewMetrics.todayAppts.map((b) => {
                    const txn = txnByBookingId.get(b.id);
                    return (
                      <div
                        key={b.id}
                        className="p-4 bg-[#111111] border border-white/5 text-xs space-y-2"
                      >
                        <div className="flex justify-between font-mono">
                          <span className="text-[#B11226] font-bold">{b.time}</span>
                          <span className="text-white/50 uppercase">{b.status}</span>
                        </div>
                        <div className="font-bold text-white text-sm">{b.fullName}</div>
                        <div className="text-white/70">{b.serviceName || b.serviceId}</div>
                        <div className="text-[11px] text-white/45">
                          {b.serviceLocation || b.experience}
                        </div>
                        {txn && (
                          <button
                            type="button"
                            onClick={() => setEditingTransaction(txn)}
                            className="w-full mt-1 py-2 bg-[#0B0B0B] hover:bg-[#B11226] border border-white/10 text-white text-[10px] font-mono uppercase"
                          >
                            {txn.paymentStatus === "paid"
                              ? `Paid ($${txn.netReceived.toFixed(2)})`
                              : `Collect $${b.totalPrice.toFixed(2)}`}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* SECTION 2: APPOINTMENTS */}
        {activeSection === "appointments" && (
          <AdminAppointments
            bookings={bookings}
            transactions={transactions}
            services={editingServices}
            settings={businessSettings}
            authToken={authToken}
            loading={dashboardLoading}
            onRefresh={() => authToken && loadAllAdminData(authToken)}
            onBookingUpdated={(updated) =>
              setBookings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)))
            }
            onOpenPaymentModal={(txn) => setEditingTransaction(txn)}
            onError={setDashboardError}
          />
        )}

        {/* SECTION 3: CALENDAR */}
        {activeSection === "calendar" && (
          <AdminCalendar
            bookings={bookings}
            transactions={transactions}
            settings={businessSettings}
            onOpenPaymentModal={(txn) => setEditingTransaction(txn)}
          />
        )}

        {/* SECTION 4: CUSTOMERS */}
        {activeSection === "customers" && (
          <AdminCustomers
            customers={customers}
            bookings={bookings}
            transactions={transactions}
            authToken={authToken}
            loading={dashboardLoading}
            onRefresh={() => authToken && loadAllAdminData(authToken)}
            onError={setDashboardError}
            onOpenPaymentModal={(txn) => setEditingTransaction(txn)}
          />
        )}

        {/* SECTION 5: MANUAL PAYMENTS LEDGER */}
        {activeSection === "payments" && (
          <AdminPayments
            transactions={transactions}
            auditLogs={auditLogs}
            loading={dashboardLoading}
            onRefresh={() => authToken && loadAllAdminData(authToken)}
            onOpenPaymentModal={(txn) => setEditingTransaction(txn)}
            fullBackupPayload={{
              exportedAt: new Date().toISOString(),
              bookings,
              customers,
              transactions,
              auditLogs,
              services: editingServices,
              businessSettings,
            }}
          />
        )}

        {/* SECTION 6: ANALYTICS */}
        {activeSection === "analytics" && (
          <AdminAnalytics
            bookings={bookings}
            transactions={transactions}
            services={editingServices}
            settings={businessSettings}
          />
        )}

        {/* SECTION 7: SERVICES & PRICING */}
        {activeSection === "pricing" && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 pb-4 border-b border-white/10">
              <div>
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <Scissors className="w-5 h-5 text-[#B11226]" />
                  Services, Pricing &amp; Duration Editor
                </h3>
                <p className="text-xs text-[#A1A1A1] font-light mt-1">
                  Set studio prices and service durations. Mobile visits include one $15 driving fee. Changes immediately sync to the live booking engine and services menu.
                </p>
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={handleResetPricing}
                  disabled={savingPricing}
                  className="px-4 py-2.5 bg-[#111111] hover:bg-white/5 disabled:opacity-50 text-white/70 hover:text-white text-xs font-semibold uppercase tracking-widest border border-white/10 min-h-[42px]"
                >
                  Reset Defaults
                </button>
                <button
                  type="button"
                  onClick={handleSavePricing}
                  disabled={savingPricing}
                  className="px-6 py-2.5 bg-[#B11226] hover:bg-[#D11A2A] disabled:opacity-50 text-white text-xs font-bold uppercase tracking-widest shadow-md shadow-[#B11226]/10 min-h-[42px]"
                >
                  {savingPricing ? "Saving..." : "Save Services"}
                </button>
              </div>
            </div>

            {saveMessage && (
              <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold uppercase tracking-wider flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                <span>{saveMessage}</span>
              </div>
            )}

            <div className="space-y-3">
              {editingServices.map((service) => (
                <div
                  key={service.id}
                  className="p-4 bg-[#0B0B0B] border border-white/5 grid grid-cols-1 md:grid-cols-4 items-center gap-4"
                >
                  <div>
                    <h4 className="font-bold text-white text-sm">{service.name}</h4>
                    <span className="text-[10px] text-white/40 font-mono tracking-wider">
                      ID: {service.id}
                    </span>
                  </div>

                  <div className="flex items-center justify-between md:justify-start gap-3">
                    <span className="text-xs text-white/60 uppercase tracking-wider font-mono">
                      Duration (min):
                    </span>
                    <input
                      type="number"
                      min={15}
                      max={240}
                      step={5}
                      value={service.durationMin}
                      onChange={(e) =>
                        handleServiceFieldChange(service.id, "durationMin", Number(e.target.value))
                      }
                      className="w-24 bg-[#111111] border border-white/10 focus:border-[#B11226] text-white text-xs font-mono font-bold px-3 py-2 outline-none text-right"
                    />
                  </div>

                  <div className="flex items-center justify-between md:justify-start gap-3">
                    <span className="text-xs text-white/60 uppercase tracking-wider font-mono">
                      In-Studio ($):
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={service.priceComeToMe}
                      onChange={(e) =>
                        handleServiceFieldChange(service.id, "priceComeToMe", Number(e.target.value))
                      }
                      className="w-24 bg-[#111111] border border-white/10 focus:border-[#B11226] text-white text-xs font-mono font-bold px-3 py-2 outline-none text-right"
                    />
                  </div>

                  <div className="flex items-center justify-between md:justify-end gap-3">
                    <span className="text-xs text-white/60 uppercase tracking-wider font-mono">
                      Mobile ($):
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={service.priceMobile}
                      readOnly
                      aria-label="Mobile price including the $15 driving fee"
                      className="w-24 bg-[#111111] border border-white/10 focus:border-[#B11226] text-white text-xs font-mono font-bold px-3 py-2 outline-none text-right"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SECTION 8: BUSINESS SETTINGS */}
        {activeSection === "settings" && (
          <AdminSettings
            settings={businessSettings}
            authToken={authToken}
            onSaved={setBusinessSettings}
            onError={setDashboardError}
          />
        )}
      </div>

      {/* Payment & Ledger Modal */}
      {editingTransaction && authToken && (
        <PaymentEditorModal
          transaction={editingTransaction}
          services={editingServices}
          authToken={authToken}
          onClose={() => setEditingTransaction(null)}
          onSaved={(updatedTxn) => {
            setTransactions((prev) => {
              const exists = prev.some(
                (t) =>
                  t.id === updatedTxn.id ||
                  (updatedTxn.bookingId && t.bookingId === updatedTxn.bookingId)
              );
              if (exists) {
                return prev.map((t) =>
                  t.id === updatedTxn.id ||
                  (updatedTxn.bookingId && t.bookingId === updatedTxn.bookingId)
                    ? updatedTxn
                    : t
                );
              }
              return [updatedTxn, ...prev];
            });
            setEditingTransaction(null);
            loadAllAdminData(authToken);
          }}
          onError={setDashboardError}
        />
      )}
    </div>
  );
}
