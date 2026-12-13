import React, { useState, useEffect, useCallback } from "react";
import { motion } from "motion/react";
import {
  Lock, Calendar, Check, X, ShieldAlert,
  LogOut, Scissors, Users, Eye, EyeOff, CheckCircle2, RefreshCw
} from "lucide-react";
import { SERVICES, Service, Booking } from "../data";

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

  // Dashboard & State
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [emailReady, setEmailReady] = useState<boolean | null>(null);
  const [dashboardError, setDashboardError] = useState("");
  const [updatingBookingId, setUpdatingBookingId] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<"bookings" | "pricing">("bookings");
  const [editingServices, setEditingServices] = useState<Service[]>(SERVICES);
  const [savingPricing, setSavingPricing] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");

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
          setEmailReady(Boolean(data.emailConfigured));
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

  const loadBookings = useCallback(async (token: string) => {
    setBookingsLoading(true);
    setDashboardError("");
    try {
      const res = await fetch("/api/bookings", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (res.status === 401) {
        setAuthToken(null);
        setBookings([]);
        setLoginError("Session expired. Please sign in again.");
        return;
      }

      const data = await res.json();
      if (!res.ok) {
        setDashboardError(data.error || "Failed to load bookings.");
        return;
      }

      setBookings(Array.isArray(data.bookings) ? data.bookings : []);
    } catch {
      setDashboardError("Network error while loading bookings from Supabase.");
    } finally {
      setBookingsLoading(false);
    }
  }, []);

  const loadServices = useCallback(async () => {
    try {
      const res = await fetch("/api/services");
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.services) && data.services.length > 0) {
        setEditingServices(data.services);
      }
    } catch {
      // Keep default SERVICES if fetch fails
    }
  }, []);

  useEffect(() => {
    if (authToken) {
      loadBookings(authToken);
      loadServices();
    }
  }, [authToken, loadBookings, loadServices]);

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

  const handleStatusChange = async (
    id: string,
    newStatus: "pending" | "approved" | "declined"
  ) => {
    if (!authToken || updatingBookingId) return;
    setUpdatingBookingId(id);
    setDashboardError("");

    try {
      const res = await fetch("/api/bookings", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ id, status: newStatus }),
      });

      if (res.status === 401) {
        setAuthToken(null);
        setBookings([]);
        setLoginError("Session expired. Please sign in again.");
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.booking) {
        setDashboardError(data.error || "Failed to update appointment status.");
        return;
      }

      setBookings((prev) =>
        prev.map((b) => (b.id === id ? data.booking : b))
      );
    } catch {
      setDashboardError("Network error while updating appointment status.");
    } finally {
      setUpdatingBookingId(null);
    }
  };

  const handlePriceUpdate = (serviceId: string, type: "studio" | "mobile", newPrice: number) => {
    const updated = editingServices.map((s) => {
      if (s.id === serviceId) {
        return {
          ...s,
          priceComeToMe: type === "studio" ? newPrice : s.priceComeToMe,
          priceMobile: type === "mobile" ? newPrice : s.priceMobile,
        };
      }
      return s;
    });
    setEditingServices(updated);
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
      setSaveMessage("Service rate changes saved to database!");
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
      setSaveMessage("Service rates restored to defaults!");
      window.dispatchEvent(new Event("pricing_updated"));
      setTimeout(() => setSaveMessage(""), 3000);
    } catch {
      setDashboardError("Network error while resetting service pricing.");
    } finally {
      setSavingPricing(false);
    }
  };

  // Metrics calculations
  const totalRequests = bookings.length;
  const pendingRequests = bookings.filter((b) => b.status === "pending").length;
  const approvedRequests = bookings.filter((b) => b.status === "approved").length;
  const estimatedRevenue = bookings
    .filter((b) => b.status === "approved")
    .reduce((sum, b) => sum + b.totalPrice, 0);

  if (!authToken) {
    return (
      <div className="min-h-[calc(100vh-80px)] bg-[#050505] flex items-center justify-center px-4 py-12">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5 }}
          className="w-full max-w-md bg-[#0B0B0B] border border-white/5 p-8 relative overflow-hidden"
        >
          {/* Top visual red bar */}
          <div className="absolute top-0 left-0 w-full h-[3px] bg-[#B11226]" />

          {/* Form Header */}
          <div className="text-center mb-8">
            <div className="inline-flex p-3 bg-[#111111] border border-white/5 text-[#B11226] mb-4">
              <Lock className="w-6 h-6" />
            </div>
            <h3 className="font-anton text-3xl text-white uppercase tracking-wider mb-1">
              TARASCO ADMIN
            </h3>
            <p className="text-xs text-[#A1A1A1] uppercase tracking-widest font-mono">
              {needsSetup ? "First-Run Passkey Setup" : "Secure Terminal Gateway"}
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

          {/* Error Message */}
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
              className="w-full py-4 bg-[#B11226] hover:bg-[#D11A2A] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold uppercase tracking-widest transition-colors shadow-lg shadow-[#B11226]/10"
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
              COSTA MESA • LONG BEACH • CALIFORNIA
            </p>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-80px)] bg-[#050505] py-8 px-4 md:py-12">
      <div className="max-w-6xl mx-auto">

        {/* Admin Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 mb-10 pb-6 border-b border-white/5">
          <div>
            <span className="text-[10px] uppercase tracking-[0.25em] text-[#B11226] font-mono font-bold block mb-1">
              Private Terminal
            </span>
            <h2 className="text-3xl sm:text-4xl font-anton text-white uppercase tracking-wider">
              Appointments Control Panel
            </h2>
          </div>

          <button
            onClick={handleLogout}
            className="flex items-center gap-2 px-4 py-2 bg-[#111111] hover:bg-[#B11226] hover:text-white border border-white/5 hover:border-transparent text-white/80 text-xs uppercase tracking-widest font-semibold transition-all duration-300"
          >
            <LogOut className="w-4 h-4" />
            <span>Lock Terminal</span>
          </button>
        </div>

        {/* Error Alert */}
        {dashboardError && (
          <div className="mb-8 p-4 bg-[#B11226]/10 border border-[#B11226]/30 text-xs text-white font-medium flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-[#B11226] shrink-0 mt-0.5" />
            <span>{dashboardError}</span>
          </div>
        )}

        <p className="text-sm text-white/70 mb-6">
          Studio and mobile appointments confirm automatically. Mobile visits reserve 30 minutes on each side for travel.
          {emailReady === false && <span className="block text-amber-400 mt-2">Email alerts are off. Check the Resend key and both email addresses in Vercel.</span>}
        </p>

        {/* Analytics Highlights / Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
          <div className="bg-[#0B0B0B] border border-white/5 p-5">
            <span className="block text-[10px] uppercase tracking-widest text-white/40 font-mono mb-2">Total Requests</span>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-black text-white">{totalRequests}</span>
              <span className="text-[10px] text-white/40 uppercase tracking-wider font-mono">Bookings</span>
            </div>
          </div>

          <div className="bg-[#0B0B0B] border border-white/5 p-5">
            <span className="block text-[10px] uppercase tracking-widest text-white/40 font-mono mb-2">Pending Review</span>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-black text-[#B11226]">{pendingRequests}</span>
              <span className="text-[10px] text-white/40 uppercase tracking-wider font-mono">Requires Action</span>
            </div>
          </div>

          <div className="bg-[#0B0B0B] border border-white/5 p-5">
            <span className="block text-[10px] uppercase tracking-widest text-white/40 font-mono mb-2">Approved Bookings</span>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-black text-green-500">{approvedRequests}</span>
              <span className="text-[10px] text-white/40 uppercase tracking-wider font-mono">Confirmed</span>
            </div>
          </div>

          <div className="bg-[#0B0B0B] border border-[#B11226]/10 p-5 bg-[#B11226]/2">
            <span className="block text-[10px] uppercase tracking-widest text-[#B11226] font-mono font-bold mb-2">Confirmed Revenue</span>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-black text-white font-mono">${estimatedRevenue}</span>
              <span className="text-[10px] text-white/40 uppercase tracking-wider font-mono">USD Forecast</span>
            </div>
          </div>
        </div>

        {/* Tab Controls */}
        <div className="flex border-b border-white/5 mb-8">
          <button
            onClick={() => setActiveTab("bookings")}
            className={`px-6 py-4.5 text-xs font-bold uppercase tracking-widest border-b-2 transition-all ${
              activeTab === "bookings"
                ? "border-[#B11226] text-white"
                : "border-transparent text-white/40 hover:text-white"
            }`}
          >
            <span className="flex items-center gap-2">
              <Calendar className="w-4 h-4" />
              Incoming Requests
            </span>
          </button>

          <button
            onClick={() => setActiveTab("pricing")}
            className={`px-6 py-4.5 text-xs font-bold uppercase tracking-widest border-b-2 transition-all ${
              activeTab === "pricing"
                ? "border-[#B11226] text-white"
                : "border-transparent text-white/40 hover:text-white"
            }`}
          >
            <span className="flex items-center gap-2">
              <Scissors className="w-4 h-4" />
              Live Pricing Editor
            </span>
          </button>
        </div>

        {/* TAB 1: INCOMING REQUESTS */}
        {activeTab === "bookings" && (
          <div className="space-y-6">
            <div className="flex justify-between items-center gap-4">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Users className="w-5 h-5 text-[#B11226]" />
                Recent Appointment Feed
              </h3>
              <div className="flex items-center gap-4">
                <span className="hidden sm:inline text-[10px] uppercase tracking-widest font-mono text-white/40">
                  Latest first • Synced with database
                </span>
                <button
                  onClick={() => authToken && loadBookings(authToken)}
                  disabled={bookingsLoading}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-[#111111] hover:bg-white/5 border border-white/10 text-[10px] uppercase tracking-widest font-mono text-white/70 hover:text-white transition-colors disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${bookingsLoading ? "animate-spin" : ""}`} />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            {bookingsLoading && bookings.length === 0 ? (
              <div className="py-20 text-center border border-white/5 bg-[#0B0B0B]">
                <p className="text-[#A1A1A1] text-sm font-mono uppercase tracking-widest">
                  Loading appointments...
                </p>
              </div>
            ) : bookings.length > 0 ? (
              <div className="space-y-4">
                {bookings.map((booking) => {
                  const s = editingServices.find((x) => x.id === booking.serviceId)
                    || SERVICES.find((x) => x.id === booking.serviceId);
                  const isBusy = updatingBookingId === booking.id;
                  return (
                    <div
                      key={booking.id}
                      className={`p-6 bg-[#0B0B0B] border transition-all ${
                        booking.status === "approved"
                          ? "border-green-500/20"
                          : booking.status === "declined"
                          ? "border-red-500/10 opacity-60"
                          : "border-white/5 hover:border-white/10"
                      }`}
                    >
                      <div className="flex flex-col md:flex-row justify-between md:items-center gap-6">
                        {/* Summary Block */}
                        <div className="space-y-2">
                          <div className="flex items-center gap-3">
                            <span className="font-mono text-xs text-[#B11226] font-bold tracking-widest">
                              {booking.id}
                            </span>
                            <span
                              className={`px-2 py-0.5 text-[9px] uppercase tracking-wider font-semibold ${
                                booking.status === "approved"
                                  ? "bg-green-500/10 text-green-500"
                                  : booking.status === "declined"
                                  ? "bg-red-500/10 text-red-500"
                                  : "bg-yellow-500/10 text-yellow-500"
                              }`}
                            >
                              {booking.status}
                            </span>
                            <span className="text-[10px] text-white/30 font-mono">
                              {booking.experience === "studio" ? "Studio Appointment" : "Mobile Dispatch"}
                            </span>
                          </div>

                          <h4 className="text-xl font-bold text-white">
                            {booking.fullName}
                          </h4>

                          <p className="text-sm font-semibold text-white/95">
                            {booking.serviceName || s?.name || booking.serviceId} •{" "}
                            <span className="text-[#B11226] font-mono">
                              {booking.date} at {booking.time}
                            </span>
                          </p>

                          {typeof booking.barberEmailSent === "boolean" && (
                            <p className="text-xs text-white/60">
                              Barber email {booking.barberEmailSent ? "sent" : "not sent"} · Customer email {booking.customerEmailSent ? "sent" : "not sent"}
                            </p>
                          )}

                          {booking.address && (
                            <p className="text-xs text-white/60">
                              <span className="font-bold text-white">Dispatch Destination:</span>{" "}
                              {booking.address}, {booking.city}, {booking.zipCode}
                            </p>
                          )}

                          <div className="text-xs text-white/50 leading-relaxed max-w-2xl pt-2 border-t border-white/5">
                            <span className="font-bold text-white/70">Phone:</span> {booking.phone} •{" "}
                            <span className="font-bold text-white/70">Email:</span> {booking.email}
                            {booking.notes && (
                              <p className="mt-1">
                                <span className="font-bold text-white/70">Client notes:</span> "{booking.notes}"
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Action Buttons & Pricing */}
                        <div className="flex flex-col sm:flex-row md:flex-col items-start md:items-end justify-between gap-4 h-full md:text-right shrink-0">
                          <div>
                            <span className="block text-[10px] uppercase tracking-widest text-white/40 font-mono">
                              Total Rate
                            </span>
                            <span className="text-2xl font-black text-white font-mono">
                              ${booking.totalPrice}
                            </span>
                            {booking.travelFee > 0 && (
                              <span className="block text-[9px] text-[#B11226] font-mono">
                                includes ${booking.travelFee} travel fee
                              </span>
                            )}
                          </div>

                          {booking.status === "pending" && (
                            <div className="flex gap-2">
                              <button
                                onClick={() => handleStatusChange(booking.id, "approved")}
                                disabled={isBusy}
                                className="px-4 py-2 bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white text-xs uppercase tracking-widest font-bold flex items-center gap-1.5 transition-colors"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Approve</span>
                              </button>
                              <button
                                onClick={() => handleStatusChange(booking.id, "declined")}
                                disabled={isBusy}
                                className="px-4 py-2 bg-transparent hover:bg-red-950/40 disabled:opacity-50 text-red-500 border border-red-500/20 hover:border-red-500/50 text-xs uppercase tracking-widest font-bold flex items-center gap-1.5 transition-colors"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>Decline</span>
                              </button>
                            </div>
                          )}

                          {booking.status !== "pending" && (
                            <button
                              onClick={() => handleStatusChange(booking.id, "pending")}
                              disabled={isBusy}
                              className="text-[10px] text-white/40 hover:text-white uppercase tracking-widest font-semibold font-mono disabled:opacity-50"
                            >
                              Reset to Pending
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-20 text-center border border-white/5 bg-[#0B0B0B]">
                <p className="text-[#A1A1A1] text-sm">No appointment bookings have been recorded yet.</p>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: LIVE PRICING EDITOR */}
        {activeTab === "pricing" && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 pb-4 border-b border-white/5">
              <div>
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <Scissors className="w-5 h-5 text-[#B11226]" />
                  Service Custom Prices
                </h3>
                <p className="text-xs text-[#A1A1A1] font-light mt-1">
                  Adjust service rates here. Changes immediately propagate to the main booking engine and services page.
                </p>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={handleResetPricing}
                  disabled={savingPricing}
                  className="px-4 py-2 bg-[#111111] hover:bg-white/5 disabled:opacity-50 text-white/70 hover:text-white text-xs font-semibold uppercase tracking-widest border border-white/5 transition-colors"
                >
                  Reset Defaults
                </button>
                <button
                  onClick={handleSavePricing}
                  disabled={savingPricing}
                  className="px-6 py-2.5 bg-[#B11226] hover:bg-[#D11A2A] disabled:opacity-50 text-white text-xs font-bold uppercase tracking-widest transition-colors shadow-md shadow-[#B11226]/10"
                >
                  {savingPricing ? "Saving..." : "Save Active Prices"}
                </button>
              </div>
            </div>

            {/* Save Success Alert */}
            {saveMessage && (
              <div className="p-4 bg-green-500/10 border border-green-500/30 text-green-500 text-xs font-semibold uppercase tracking-wider flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                <span>{saveMessage}</span>
              </div>
            )}

            <div className="space-y-4">
              {editingServices.map((service) => (
                <div
                  key={service.id}
                  className="p-4 bg-[#0B0B0B] border border-white/5 grid grid-cols-1 md:grid-cols-3 items-center gap-4"
                >
                  <div>
                    <h4 className="font-bold text-white text-sm">{service.name}</h4>
                    <span className="text-[10px] text-white/40 font-mono tracking-wider">
                      {service.duration} base duration
                    </span>
                  </div>

                  {/* Studio price editor */}
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-white/60 uppercase tracking-widest font-mono shrink-0 w-24">
                      In-Studio:
                    </span>
                    <div className="relative w-28">
                      <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-white/40 text-xs font-mono">
                        $
                      </span>
                      <input
                        type="number"
                        min={0}
                        value={service.priceComeToMe}
                        onChange={(e) => handlePriceUpdate(service.id, "studio", Number(e.target.value))}
                        className="w-full bg-[#111111] border border-white/10 hover:border-white/20 focus:border-[#B11226] text-white text-xs font-mono font-bold pl-7 pr-3 py-2 outline-none rounded-none text-right"
                      />
                    </div>
                  </div>

                  {/* Mobile price editor */}
                  <div className="flex items-center gap-3 justify-end">
                    <span className="text-xs text-white/60 uppercase tracking-widest font-mono shrink-0 w-24">
                      Mobile:
                    </span>
                    <div className="relative w-28">
                      <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-white/40 text-xs font-mono">
                        $
                      </span>
                      <input
                        type="number"
                        min={0}
                        value={service.priceMobile}
                        onChange={(e) => handlePriceUpdate(service.id, "mobile", Number(e.target.value))}
                        className="w-full bg-[#111111] border border-white/10 hover:border-white/20 focus:border-[#B11226] text-white text-xs font-mono font-bold pl-7 pr-3 py-2 outline-none rounded-none text-right"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
