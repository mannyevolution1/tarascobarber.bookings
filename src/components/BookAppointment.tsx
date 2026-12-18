import { parseTip, withTip } from "../pricing";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Compass,
  Scissors,
  Calendar as CalendarIcon,
  Clock,
  User,
  CheckCircle,
  ArrowRight,
  ArrowLeft,
  MapPin,
  DollarSign,
  Sparkles,
  AlertCircle,
  Check,
} from "lucide-react";
import {
  SERVICES,
  Service,
  Booking,
  ExperienceType,
  getStudioLocationLabelForDate,
} from "../data";
import { AcceptedPaymentsSection } from "./PaymentLogos";
import { useBusinessSettings } from "../hooks/useBusinessSettings";

function formatMinToTimeStr(totalMinutes: number): string {
  const hrs24 = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  const period = hrs24 >= 12 ? "PM" : "AM";
  let hrs12 = hrs24 % 12;
  if (hrs12 === 0) hrs12 = 12;
  return `${hrs12}:${String(mins).padStart(2, "0")} ${period}`;
}

export default function BookAppointment() {
  const settings = useBusinessSettings();

  const [step, setStep] = useState(1);
  const [experience, setExperience] = useState<ExperienceType | "">("");
  const [serviceId, setServiceId] = useState<string>("");
  const [tipChoice, setTipChoice] = useState<number | "custom" | null>(null);
  const [customTip, setCustomTip] = useState("");
  const clearTip = () => {
    setTipChoice(null);
    setCustomTip("");
  };
  const tipAmount = tipChoice === "custom" ? parseTip(customTip) : (tipChoice ?? 0);
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [selectedTime, setSelectedTime] = useState<string>("");

  // Customer Info
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [notes, setNotes] = useState("");

  // Mobile Specifics
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [zipCode, setZipCode] = useState("");

  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedBooking, setSubmittedBooking] = useState<Booking | null>(null);
  const [emailNotification, setEmailNotification] = useState<{
    barberEmailSent: boolean;
    customerEmailSent: boolean;
    warnings?: string[];
  } | null>(null);

  const generateIdempotencyKey = () => {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    return `req_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
  };

  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => generateIdempotencyKey());

  useEffect(() => {
    if (step === 6) {
      setIdempotencyKey(generateIdempotencyKey());
    }
  }, [step]);

  // Check for pre-selections from other pages
  useEffect(() => {
    const preselectedExp = sessionStorage.getItem("preselected_experience");
    if (preselectedExp) {
      setExperience(preselectedExp as ExperienceType);
      sessionStorage.removeItem("preselected_experience");
      setStep(2);
    }

    const preselectedSvc = sessionStorage.getItem("preselected_service");
    if (preselectedSvc) {
      setServiceId(preselectedSvc);
      sessionStorage.removeItem("preselected_service");
      if (experience || preselectedExp) {
        setStep(2);
      } else {
        setStep(1);
      }
    }
  }, [experience]);

  const [services, setServices] = useState<Service[]>(SERVICES);

  useEffect(() => {
    let active = true;
    const loadServices = async () => {
      try {
        const res = await fetch("/api/services");
        if (!res.ok) return;
        const data = await res.json();
        if (active && Array.isArray(data.services) && data.services.length > 0) {
          setServices(data.services);
        }
      } catch {
        // Keep bundled SERVICES as fallback
      }
    };
    loadServices();
    window.addEventListener("pricing_updated", loadServices);
    return () => {
      active = false;
      window.removeEventListener("pricing_updated", loadServices);
    };
  }, []);

  const selectedService = services.find((s) => s.id === serviceId);

  const [unavailableSlots, setUnavailableSlots] = useState<Record<string, string>>({});
  const [dateBlockedReason, setDateBlockedReason] = useState<string | null>(null);
  const [loadingAvailability, setLoadingAvailability] = useState(false);

  const pacificTodayIso = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  useEffect(() => {
    if (!selectedDate || step !== 4) return;
    let active = true;
    const loadAvailability = async () => {
      setLoadingAvailability(true);
      try {
        const params = new URLSearchParams({
          availability: "1",
          date: selectedDate,
          experience: experience || "studio",
          serviceId: serviceId || "",
        });
        const res = await fetch(`/api/bookings?${params.toString()}`);
        if (!res.ok) throw new Error("Availability unavailable");
        const data = await res.json();
        if (!Array.isArray(data.slots)) throw new Error("Invalid availability");
        if (active) {
          const map: Record<string, string> = {};
          for (const slot of data.slots) {
            if (!slot.available) {
              map[slot.time] = slot.reason || "Unavailable";
            }
          }
          setUnavailableSlots(map);
          setDateBlockedReason(
            typeof data.dateBlockedReason === "string" ? data.dateBlockedReason : null
          );
          const open = new Set(data.slots.filter((slot: { available: boolean }) => slot.available)
            .map((slot: { time: string }) => slot.time));
          setSelectedTime(current => open.has(current) ? current : "");
        }
      } catch {
        if (active) {
          setDateBlockedReason("Unable to check availability. Go back and reselect the date to retry.");
          setSelectedTime("");
        }
      } finally {
        if (active) setLoadingAvailability(false);
      }
    };
    loadAvailability();
    return () => {
      active = false;
    };
  }, [selectedDate, experience, serviceId, step]);

  const getAvailableTimeSlots = (dateString: string) => {
    if (!dateString) return [];
    const date = new Date(`${dateString}T12:00:00Z`);
    const day = date.getUTCDay();
    const isWeekend = day === 0 || day === 6;
    const blocks = isWeekend ? settings.weekendBlocks : settings.weekdayBlocks;

    const slots: string[] = [];
    for (const block of blocks) {
      for (let m = block.startMin; m < block.endMin; m += 30) {
        slots.push(formatMinToTimeStr(m));
      }
    }
    return slots;
  };

  const timeSlots = getAvailableTimeSlots(selectedDate);

  // Auto-resolved appointment location
  const resolvedLocationDisplay =
    experience === "mobile"
      ? address && city && zipCode
        ? `${address}, ${city}, ${zipCode}`
        : city || "Mobile Service — Your Location (A domicilio)"
      : getStudioLocationLabelForDate(
          selectedDate,
          settings.weekdayStudioLocation,
          settings.weekendStudioLocation
        );

  const getPricing = () => {
    if (!selectedService) return { travelFee: 0, total: 0 };
    if (experience === "studio") {
      return {
        travelFee: 0,
        total: selectedService.priceComeToMe,
      };
    } else {
      const travelFee = Math.max(0, selectedService.priceMobile - selectedService.priceComeToMe);
      return {
        travelFee,
        total: selectedService.priceMobile,
      };
    }
  };

  const { travelFee, total: subtotal } = getPricing();
  const total = withTip(subtotal, tipAmount ?? 0);

  const validateStep = () => {
    const errors: string[] = [];
    if (step === 1 && !experience) {
      errors.push("Please select an appointment experience style.");
    }
    if (step === 2 && !selectedService) {
      errors.push("Please select a barbering service.");
    }
    if (step === 2 && tipAmount === null) {
      errors.push("Enter a tip amount or tap Custom again to skip.");
    }
    if (step === 3) {
      if (!selectedDate) {
        errors.push("Please select a reservation date.");
      } else {
        if (settings.blockedDates.includes(selectedDate)) {
          errors.push("The selected date is blocked. Please choose another day.");
        }
        const vac = settings.vacationRanges.find(
          (v) => selectedDate >= v.startDate && selectedDate <= v.endDate
        );
        if (vac) {
          errors.push(`Unavailable (${vac.label}). Please choose another date.`);
        }
      }
    }
    if (step === 4 && (loadingAvailability || dateBlockedReason || !selectedTime || unavailableSlots[selectedTime])) {
      errors.push("Please select an available time slot.");
    }
    if (step === 5) {
      if (!fullName.trim()) errors.push("Full Name is required.");
      if (!phone.trim()) errors.push("Phone Number is required.");
      if (!email.trim() || !email.includes("@")) errors.push("A valid Email Address is required.");
      if (experience === "mobile") {
        if (!address.trim()) errors.push("Street Address is required for mobile dispatch.");
        if (!city.trim()) errors.push("City is required.");
        if (!zipCode.trim()) errors.push("ZIP Code is required.");
      }
    }
    setFormErrors(errors);
    return errors.length === 0;
  };

  const handleNext = () => {
    if (validateStep()) {
      setStep((prev) => prev + 1);
    }
  };

  const handleBack = () => {
    setFormErrors([]);
    setStep((prev) => prev - 1);
  };

  const handleBookSubmit = async () => {
    if (isSubmitting || tipAmount === null) return;

    setIsSubmitting(true);
    setFormErrors([]);

    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          experience,
          serviceId,
          tipAmount,
          quotedTotal: total,
          date: selectedDate,
          time: selectedTime,
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: email.trim(),
          notes: notes.trim(),
          address: experience === "mobile" ? address.trim() : undefined,
          city: experience === "mobile" ? city.trim() : undefined,
          zipCode: experience === "mobile" ? zipCode.trim() : undefined,
          idempotencyKey,
        }),
      });

      let data: {
        success?: boolean;
        booking?: Booking;
        error?: string;
        errors?: string[];
        emailNotification?: {
          barberEmailSent: boolean;
          customerEmailSent: boolean;
          warnings?: string[];
        };
      } = {};

      try {
        data = await response.json();
      } catch {
        data = {};
      }

      if (!response.ok || !data.success || !data.booking?.id) {
        const serverErrors =
          Array.isArray(data.errors) && data.errors.length > 0
            ? data.errors
            : [data.error || "Unable to save your booking request. Please try again."];
        setFormErrors(serverErrors);
        return;
      }

      setSubmittedBooking(data.booking);
      setEmailNotification(data.emailNotification ?? null);
      setStep(7);
    } catch {
      setFormErrors([
        "Network error while submitting your booking. Please check your connection and try again.",
      ]);
    } finally {
      setIsSubmitting(false);
    }
  };

  const stepsList = [
    "Experience",
    "Service",
    "Date",
    "Time",
    "Details",
    "Review",
    "Confirm",
  ];

  return (
    <div className="min-h-[calc(100vh-80px)] bg-[#050505] py-12 px-4 md:py-20 flex flex-col justify-center">
      <div className="max-w-3xl mx-auto w-full">
        {/* Bilingual Page Heading */}
        <div className="text-center mb-8">
          <h2 className="text-3xl sm:text-4xl font-anton text-white uppercase tracking-wider leading-none">
            BOOK APPOINTMENT
          </h2>
          <p className="text-xs sm:text-sm text-[#A1A1A1] tracking-[0.18em] uppercase mt-1.5 font-light">
            Reservar cita
          </p>
        </div>

        {/* Progress Tracker */}
        {step < 7 && (
          <div className="mb-10">
            <div className="flex justify-between items-center mb-4">
              <span className="text-[10px] uppercase tracking-widest text-[#B11226] font-mono font-bold">
                Step {step} of 6: {stepsList[step - 1]}
              </span>
              <span className="text-[10px] uppercase tracking-widest text-white/40 font-mono tabular-nums">
                Progress {Math.round(((step - 1) / 5) * 100)}%
              </span>
            </div>

            <div className="h-[2px] bg-white/5 w-full relative">
              <div
                className="absolute top-0 left-0 h-full bg-[#B11226] transition-all duration-500 ease-out"
                style={{ width: `${((step - 1) / 5) * 100}%` }}
              />
            </div>
          </div>
        )}

        {/* Form Container */}
        <div className="bg-[#0B0B0B] border border-white/5 p-6 sm:p-10 relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-[3px] bg-[#B11226]" />

          {formErrors.length > 0 && (
            <div className="mb-8 p-4 bg-[#B11226]/10 border border-[#B11226]/30 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-[#B11226] shrink-0 mt-0.5" />
              <div className="text-xs text-white font-medium leading-relaxed">
                {formErrors.map((err, i) => (
                  <p key={i}>{err}</p>
                ))}
              </div>
            </div>
          )}

          <AnimatePresence mode="wait">
            {/* STEP 1: EXPERIENCE TYPE */}
            {step === 1 && (
              <motion.div
                key="step1"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div>
                  <h3 className="text-2xl font-bold text-white flex items-center gap-2">
                    <Compass className="w-6 h-6 text-[#B11226]" />
                    Choose Your Experience
                  </h3>
                  <p className="text-xs uppercase tracking-[0.18em] text-[#B11226]/90 mt-1">
                    Elige tu experiencia
                  </p>
                  <p className="text-sm text-[#A1A1A1] font-light mt-2">
                    Select where you would prefer to receive your barbering service.
                  </p>
                </div>

                <div className="grid md:grid-cols-2 gap-6 pt-2">
                  {/* Option Studio */}
                  <button
                    type="button"
                    onClick={() => {
                      if (experience !== "studio") clearTip();
                      setExperience("studio");
                      setFormErrors([]);
                    }}
                    className={`p-6 border text-left flex flex-col justify-between transition-all duration-300 min-h-[210px] ${
                      experience === "studio"
                        ? "border-[#B11226] bg-[#B11226]/5"
                        : "border-white/5 bg-[#111111]/40 hover:border-white/15"
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="font-mono text-xs text-white/30 tracking-widest uppercase">
                        01 / STUDIO
                      </span>
                      {experience === "studio" && (
                        <Check className="w-4 h-4 text-[#B11226]" />
                      )}
                    </div>
                    <div>
                      <h4 className="text-xl font-anton tracking-wider text-white uppercase">
                        IN-STUDIO
                      </h4>
                      <p className="text-xs text-[#B11226] tracking-wider uppercase font-medium mb-2">
                        En mi ubicación
                      </p>
                      <p className="text-xs text-[#A1A1A1] font-light leading-relaxed">
                        Mon–Fri ({settings.weekdayHoursLabel}): {settings.weekdayStudioLocation}
                        <br />
                        Sat–Sun ({settings.weekendHoursLabel}): {settings.weekendStudioLocation}
                      </p>
                    </div>
                  </button>

                  {/* Option Mobile */}
                  <button
                    type="button"
                    onClick={() => {
                      if (experience !== "mobile") clearTip();
                      setExperience("mobile");
                      setFormErrors([]);
                    }}
                    className={`p-6 border text-left flex flex-col justify-between transition-all duration-300 min-h-[210px] ${
                      experience === "mobile"
                        ? "border-[#B11226] bg-[#B11226]/5"
                        : "border-white/5 bg-[#111111]/40 hover:border-white/15"
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="font-mono text-xs text-white/30 tracking-widest uppercase">
                        02 / MOBILE
                      </span>
                      {experience === "mobile" && (
                        <Check className="w-4 h-4 text-[#B11226]" />
                      )}
                    </div>
                    <div>
                      <h4 className="text-xl font-anton tracking-wider text-white uppercase">
                        MOBILE SERVICE
                      </h4>
                      <p className="text-xs text-[#B11226] tracking-wider uppercase font-medium mb-2">
                        A domicilio
                      </p>
                      <p className="text-xs text-[#A1A1A1] font-light leading-relaxed">
                        Orange County, Whittier, Norwalk, Long Beach &amp; surrounding areas. One $15 driving fee per visit.
                      </p>
                    </div>
                  </button>
                </div>
              </motion.div>
            )}

            {/* STEP 2: SELECT SERVICE */}
            {step === 2 && (
              <motion.div
                key="step2"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div>
                  <h3 className="text-2xl font-bold text-white flex items-center gap-2">
                    <Scissors className="w-6 h-6 text-[#B11226]" />
                    SELECT SERVICE
                  </h3>
                  <p className="text-xs uppercase tracking-[0.18em] text-[#B11226]/90 mt-1">
                    Seleccionar servicio
                  </p>
                  <p className="text-sm text-[#A1A1A1] font-light mt-2">
                    {experience === "mobile"
                      ? "Each price includes one $15 driving fee per visit."
                      : "Choose from the menu of haircuts, shaves, and grooming packages."}
                  </p>
                </div>

                <div className="max-h-[350px] overflow-y-auto space-y-3 pr-2 scrollbar-thin">
                  {services.map((s: Service) => (
                    <button
                      type="button"
                      key={s.id}
                      onClick={() => {
                        if (serviceId !== s.id) clearTip();
                        setServiceId(s.id);
                        setFormErrors([]);
                      }}
                      className={`w-full p-4 border text-left flex justify-between items-center transition-all duration-300 ${
                        serviceId === s.id
                          ? "border-[#B11226] bg-[#B11226]/5"
                          : "border-white/5 bg-[#111111]/30 hover:border-white/10"
                      }`}
                    >
                      <div>
                        <h4 className="font-bold text-sm text-white">{s.name}</h4>
                        <span className="text-[10px] font-mono text-white/40 tracking-wider uppercase">
                          {s.duration}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="block font-mono text-sm font-extrabold text-[#B11226] tabular-nums">
                          ${experience === "mobile" ? s.priceMobile : s.priceComeToMe}
                        </span>
                        <span className="text-[9px] text-[#A1A1A1] tracking-wider uppercase">
                          {experience === "mobile" ? "Mobile · A domicilio" : "In-Studio · En mi ubicación"}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>

                {selectedService && (
                  <section aria-label="Selected service" className="border-t border-white/15 pt-5 space-y-4">
                    <fieldset className="min-w-0">
                      <legend className="text-sm font-bold text-white">
                        Add a tip <span className="text-white/65 font-normal">· Optional</span>
                      </legend>
                      <p className="mt-1 text-sm text-white/80">If you can leave a tip, I appreciate it. Thank you for your support!</p>
                      <p lang="es" className="mt-1 text-xs text-white/60">Si puedes dejar propina, te lo agradezco. ¡Gracias por tu apoyo!</p>
                      <div className="grid grid-cols-4 gap-1.5 sm:gap-3 mt-4">
                        {([5, 10, 15, "custom"] as const).map(choice => (
                          <button
                            type="button"
                            key={choice}
                            aria-pressed={tipChoice === choice}
                            onClick={() => {
                              setFormErrors([]);
                              if (tipChoice === choice) clearTip();
                              else {
                                setTipChoice(choice);
                                setCustomTip("");
                              }
                            }}
                            className="min-h-12 border border-white/25 text-white font-semibold text-xs sm:text-sm hover:border-white/60 aria-pressed:bg-[#B11226] aria-pressed:border-[#D11A2A] focus-visible:outline-2 focus-visible:outline-white"
                          >
                            {choice === "custom" ? "Custom" : `$${choice}`}
                          </button>
                        ))}
                      </div>
                      {tipChoice === "custom" && (
                        <div className="mt-3">
                          <label htmlFor="tip-amount" className="text-xs text-white/80">Custom tip ($) · Propina personalizada</label>
                          <input
                            id="tip-amount" inputMode="decimal" type="text" autoComplete="off" autoFocus
                            value={customTip} placeholder="0.00" aria-invalid={tipAmount === null}
                            aria-describedby="tip-help" onChange={e => { setCustomTip(e.target.value); setFormErrors([]); }}
                            className="mt-1 w-full py-3 px-4 bg-[#111] border border-white/25 text-white font-mono text-base"
                          />
                          <p id="tip-help" className="mt-1 text-xs text-white/70">
                            {tipAmount === null && customTip !== "" ? "Use $0 to $9,999.99 with up to two decimal places." : "Enter the amount in dollars."}
                          </p>
                        </div>
                      )}
                      {tipChoice !== null && (
                        <button type="button" onClick={() => { clearTip(); setFormErrors([]); }}
                          className="text-xs text-white/80 underline underline-offset-4 min-h-10">
                          Remove tip · Quitar propina
                        </button>
                      )}
                    </fieldset>
                    <div className="space-y-2 text-sm text-white/75 tabular-nums">
                      <div className="flex justify-between gap-3"><span>{selectedService.name}</span><span>${selectedService.priceComeToMe.toFixed(2)}</span></div>
                      {experience === "mobile" && <div className="flex justify-between"><span>Driving fee</span><span>${travelFee.toFixed(2)}</span></div>}
                      {!!tipAmount && <div className="flex justify-between"><span>Tip · Propina</span><span>${tipAmount.toFixed(2)}</span></div>}
                      <div aria-live="polite" aria-atomic="true" className="border-t border-white/15 pt-3 flex items-center justify-between gap-2 text-white font-bold">
                        <span>Total due at service</span>
                        <span className="text-xl">{tipAmount === null ? "—" : `$${total.toFixed(2)}`}</span>
                      </div>
                    </div>
                  </section>
                )}
              </motion.div>
            )}

            {/* STEP 3: SELECT DATE */}
            {step === 3 && (
              <motion.div
                key="step3"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div>
                  <h3 className="text-2xl font-bold text-white flex items-center gap-2">
                    <CalendarIcon className="w-6 h-6 text-[#B11226]" />
                    SELECT DATE
                  </h3>
                  <p className="text-xs uppercase tracking-[0.18em] text-[#B11226]/90 mt-1">
                    Seleccionar fecha
                  </p>
                  <p className="text-sm text-[#A1A1A1] font-light mt-2">
                    Select a date for your appointment. Weekday and weekend studio hubs adjust automatically.
                  </p>
                </div>

                <div className="pt-4 max-w-sm mx-auto">
                  <label className="block text-xs uppercase tracking-widest text-[#A1A1A1] font-mono mb-2">
                    Available Date / Fecha disponible
                  </label>
                  <input
                    type="date"
                    min={pacificTodayIso}
                    value={selectedDate}
                    onChange={(e) => {
                      setSelectedDate(e.target.value);
                      setSelectedTime("");
                      setFormErrors([]);
                    }}
                    className="w-full bg-[#111111] border border-white/10 focus:border-[#B11226] text-white px-4 py-3 outline-none text-sm rounded-none tracking-wide"
                  />
                </div>

                {selectedDate && (
                  <div className="p-4 bg-[#111111] border border-[#B11226]/25 text-xs max-w-md mx-auto flex items-start gap-3">
                    <MapPin className="w-4 h-4 text-[#B11226] shrink-0 mt-0.5" />
                    <div>
                      <span className="text-white/50 uppercase tracking-widest text-[10px] font-mono block">
                        Assigned Location for {selectedDate}
                      </span>
                      <span className="text-white font-semibold">{resolvedLocationDisplay}</span>
                    </div>
                  </div>
                )}

                <div className="p-4 bg-[#111111]/40 border border-white/5 text-[11px] text-[#A1A1A1] leading-relaxed max-w-md mx-auto space-y-1">
                  <span className="text-white font-bold block mb-1">Schedule &amp; Studio Hubs:</span>
                  <p>Mon–Fri ({settings.weekdayHoursLabel}): {settings.weekdayStudioLocation}</p>
                  <p>
                    Sat–Sun ({settings.weekendHoursLabel}, {settings.weekendUnavailableLabel}):{" "}
                    {settings.weekendStudioLocation}
                  </p>
                </div>
              </motion.div>
            )}

            {/* STEP 4: SELECT TIME */}
            {step === 4 && (
              <motion.div
                key="step4"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div>
                  <h3 className="text-2xl font-bold text-white flex items-center gap-2">
                    <Clock className="w-6 h-6 text-[#B11226]" />
                    SELECT TIME
                  </h3>
                  <p className="text-xs uppercase tracking-[0.18em] text-[#B11226]/90 mt-1">
                    Seleccionar horario
                  </p>
                  <p className="text-sm text-[#A1A1A1] font-light mt-2">
                    {selectedDate} · {resolvedLocationDisplay}.{" "}
                    {loadingAvailability
                      ? "Checking live schedule availability..."
                      : `Includes business hours & ${settings.mobileTravelBufferMin}-minute mobile travel buffers.`}
                  </p>
                </div>

                {dateBlockedReason ? (
                  <div className="p-6 border border-[#B11226]/30 bg-[#B11226]/10 text-sm text-white text-center">
                    {dateBlockedReason}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[300px] overflow-y-auto pr-2 scrollbar-thin pt-2">
                    {timeSlots.map((time) => {
                      const blockedReason = unavailableSlots[time];
                      const isBlocked = loadingAvailability || Boolean(blockedReason);
                      return (
                        <button
                          type="button"
                          key={time}
                          disabled={isBlocked}
                          title={blockedReason || undefined}
                          onClick={() => {
                            if (isBlocked) return;
                            setSelectedTime(time);
                            setFormErrors([]);
                          }}
                          className={`p-3 text-center border text-xs font-mono font-bold transition-all duration-300 tabular-nums ${
                            isBlocked
                              ? "border-white/5 bg-[#090909] text-white/20 line-through cursor-not-allowed"
                              : selectedTime === time
                              ? "border-[#B11226] bg-[#B11226]/10 text-white"
                              : "border-white/5 bg-[#111111]/30 text-white/70 hover:border-white/15 hover:text-white"
                          }`}
                        >
                          {time}
                        </button>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            )}

            {/* STEP 5: CUSTOMER DETAILS */}
            {step === 5 && (
              <motion.div
                key="step5"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div>
                  <h3 className="text-2xl font-bold text-white flex items-center gap-2">
                    <User className="w-6 h-6 text-[#B11226]" />
                    Customer Details
                  </h3>
                  <p className="text-xs uppercase tracking-[0.18em] text-[#B11226]/90 mt-1">
                    Datos del cliente
                  </p>
                  <p className="text-sm text-[#A1A1A1] font-light mt-2">
                    Provide your contact info. {experience === "mobile" && "Full address is required for mobile dispatch."}
                  </p>
                </div>

                <div className="grid sm:grid-cols-2 gap-4 pt-2">
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] uppercase tracking-widest text-[#A1A1A1] font-mono mb-1.5">
                      Full Name
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Christian Lara"
                      className="w-full bg-[#111111] border border-white/10 focus:border-[#B11226] text-white px-4 py-2.5 text-sm outline-none rounded-none font-sans"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] uppercase tracking-widest text-[#A1A1A1] font-mono mb-1.5">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="e.g. (714) 555-0199"
                      className="w-full bg-[#111111] border border-white/10 focus:border-[#B11226] text-white px-4 py-2.5 text-sm outline-none rounded-none font-sans"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] uppercase tracking-widest text-[#A1A1A1] font-mono mb-1.5">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="e.g. christian@example.com"
                      className="w-full bg-[#111111] border border-white/10 focus:border-[#B11226] text-white px-4 py-2.5 text-sm outline-none rounded-none font-sans"
                    />
                  </div>

                  {experience === "mobile" && (
                    <>
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] uppercase tracking-widest text-[#A1A1A1] font-mono mb-1.5">
                          Street Address
                        </label>
                        <input
                          type="text"
                          value={address}
                          onChange={(e) => setAddress(e.target.value)}
                          placeholder="e.g. 123 Pine St, Suite A"
                          className="w-full bg-[#111111] border border-white/10 focus:border-[#B11226] text-white px-4 py-2.5 text-sm outline-none rounded-none font-sans"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] uppercase tracking-widest text-[#A1A1A1] font-mono mb-1.5">
                          City (Orange County, Whittier, Norwalk, Long Beach, etc.)
                        </label>
                        <input
                          type="text"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          placeholder="e.g. Long Beach"
                          className="w-full bg-[#111111] border border-white/10 focus:border-[#B11226] text-white px-4 py-2.5 text-sm outline-none rounded-none font-sans"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] uppercase tracking-widest text-[#A1A1A1] font-mono mb-1.5">
                          ZIP Code
                        </label>
                        <input
                          type="text"
                          value={zipCode}
                          onChange={(e) => setZipCode(e.target.value)}
                          placeholder="e.g. 90802"
                          className="w-full bg-[#111111] border border-white/10 focus:border-[#B11226] text-white px-4 py-2.5 text-sm outline-none rounded-none font-sans"
                        />
                      </div>
                    </>
                  )}

                  <div className="sm:col-span-2">
                    <label className="block text-[10px] uppercase tracking-widest text-[#A1A1A1] font-mono mb-1.5">
                      Notes / Special Instructions
                    </label>
                    <textarea
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="e.g. Gate code is 4021. Looking for a high skin fade."
                      rows={3}
                      className="w-full bg-[#111111] border border-white/10 focus:border-[#B11226] text-white px-4 py-2.5 text-sm outline-none rounded-none font-sans resize-none"
                    />
                  </div>
                </div>
              </motion.div>
            )}

            {/* STEP 6: REVIEW APPOINTMENT & ACCEPTED PAYMENTS */}
            {step === 6 && (
              <motion.div
                key="step6"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div>
                  <h3 className="text-2xl font-bold text-white mb-2 flex items-center gap-2">
                    <DollarSign className="w-6 h-6 text-[#B11226]" />
                    Review Appointment Summary
                  </h3>
                  <p className="text-sm text-[#A1A1A1] font-light">
                    Double-check your reservation details before confirming your booking.
                  </p>
                </div>

                <div className="grid md:grid-cols-2 gap-6 pt-2">
                  {/* Parameter summary */}
                  <div className="space-y-3.5 p-5 bg-[#111111]/40 border border-white/5 font-sans text-sm">
                    <div className="flex justify-between gap-3 border-b border-white/5 pb-2">
                      <span className="text-[#A1A1A1]">Experience:</span>
                      <span className="font-bold text-white text-right">
                        {experience === "studio"
                          ? "IN-STUDIO · En mi ubicación"
                          : "MOBILE SERVICE · A domicilio"}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3 border-b border-white/5 pb-2">
                      <span className="text-[#A1A1A1]">Service:</span>
                      <span className="font-bold text-white text-right">
                        {selectedService?.name}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3 border-b border-white/5 pb-2">
                      <span className="text-[#A1A1A1]">Date &amp; Time:</span>
                      <span className="font-bold text-[#B11226] font-mono text-right tabular-nums">
                        {selectedDate} · {selectedTime}
                      </span>
                    </div>
                    <div className="flex flex-col border-b border-white/5 pb-2">
                      <span className="text-[#A1A1A1] mb-1">Location:</span>
                      <span className="font-bold text-white text-xs">
                        {resolvedLocationDisplay}
                      </span>
                    </div>
                    <div className="flex flex-col">
                      <span className="text-[#A1A1A1] mb-1">Client:</span>
                      <span className="font-bold text-white">
                        {fullName} • {phone}
                      </span>
                    </div>
                  </div>

                  {/* Pricing and totals */}
                  <div className="p-5 bg-[#111111]/70 border border-[#B11226]/10 flex flex-col justify-between">
                    <div>
                      <h4 className="text-xs uppercase tracking-widest text-[#B11226] font-mono font-bold mb-4">
                        Pricing Estimate
                      </h4>
                      <div className="space-y-2 text-xs">
                        <div className="flex justify-between">
                          <span className="text-white/60">Base Service Rate:</span>
                          <span className="font-mono text-white tabular-nums">
                            ${selectedService?.priceComeToMe}
                          </span>
                        </div>
                        {experience === "mobile" && (
                          <div className="flex justify-between">
                            <span className="text-white/60">Mobile Travel Fee:</span>
                            <span className="font-mono text-white tabular-nums">${travelFee}</span>
                          </div>
                        )}
                        {!!tipAmount && (
                          <div className="flex justify-between">
                            <span className="text-white/70">Tip · Propina</span>
                            <span className="font-mono text-white tabular-nums">${tipAmount.toFixed(2)}</span>
                          </div>
                        )}
                        <div className="border-t border-white/5 pt-3 mt-3 flex justify-between items-baseline">
                          <span className="text-sm font-bold text-white uppercase">
                            Total Due at Service:
                          </span>
                          <span className="text-2xl font-black text-[#B11226] font-mono tabular-nums">
                            ${total.toFixed(2)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="text-[11px] text-[#A1A1A1] leading-relaxed pt-6 font-light space-y-1">
                      <p className="text-white/90 font-medium">
                        No online payment or financial information is required to book.
                      </p>
                      <p>No se requiere pago en línea ni datos bancarios para reservar.</p>
                    </div>
                  </div>
                </div>

                {/* Strictly Informational Accepted Payments Showcase */}
                <AcceptedPaymentsSection compact />
              </motion.div>
            )}

            {/* STEP 7: CONFIRMATION/SUBMIT SUCCESS */}
            {step === 7 && submittedBooking && (
              <motion.div
                key="step7"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="text-center py-12 space-y-6"
              >
                <div className="inline-flex p-4 bg-[#B11226]/10 border border-[#B11226]/30 text-[#B11226] rounded-full">
                  <CheckCircle className="w-12 h-12" />
                </div>

                <div className="space-y-2">
                  <span className="inline-block px-3 py-1 bg-[#111111] border border-white/10 font-mono text-xs text-[#B11226] font-bold tracking-widest uppercase">
                    Ref: {submittedBooking.id} •{" "}
                    {submittedBooking.status === "approved" ? "Confirmed" : "Pending Confirmation"}
                  </span>
                  <h3 className="text-3xl font-anton text-white uppercase tracking-wider pt-2">
                    {submittedBooking.status === "approved"
                      ? "Appointment Confirmed"
                      : "Booking Request Received"}
                  </h3>
                  <p className="text-sm text-[#A1A1A1] max-w-md mx-auto font-light leading-relaxed">
                    {emailNotification?.customerEmailSent ? (
                      <>
                        Your appointment has been saved and a confirmation email has been sent to{" "}
                        <span className="text-white font-semibold">{submittedBooking.email}</span>.
                      </>
                    ) : (
                      <>
                        Your appointment has been securely saved under reference{" "}
                        <span className="text-white font-semibold font-mono">
                          {submittedBooking.id}
                        </span>
                        .
                      </>
                    )}
                  </p>
                  {emailNotification &&
                    (!emailNotification.barberEmailSent || !emailNotification.customerEmailSent) && (
                      <p className="text-xs text-yellow-500/90 max-w-md mx-auto pt-1">
                        Your booking is saved, though email receipt delivery is pending server email configuration.
                      </p>
                    )}
                </div>

                <div className="p-6 bg-[#111111]/50 border border-white/5 text-xs max-w-md mx-auto space-y-2 text-left">
                  <p className="font-bold uppercase tracking-wider text-center border-b border-white/5 pb-2 mb-2 text-[#B11226]">
                    Appointment Summary
                  </p>
                  <p className="text-white/80 font-light">
                    <span className="font-semibold text-white">Location:</span>{" "}
                    {submittedBooking.serviceLocation || resolvedLocationDisplay}
                  </p>
                  <p className="text-white/80 font-light">
                    <span className="font-semibold text-white">Date &amp; Time:</span>{" "}
                    {submittedBooking.date} at {submittedBooking.time}
                  </p>
                  {submittedBooking.travelFee > 0 && <p>Driving fee included · ${submittedBooking.travelFee.toFixed(2)}</p>}
                  {submittedBooking.tipAmount > 0 && <p>Tip included · ${submittedBooking.tipAmount.toFixed(2)}</p>}
                  <p className="text-white/80 font-light">
                    <span className="font-semibold text-white">Total Due at Service:</span>{" "}
                    <span className="font-mono text-white font-bold">${submittedBooking.totalPrice.toFixed(2)}</span>
                  </p>
                  <p className="text-white/70 font-light pt-2 border-t border-white/5">
                    Payment is made directly to your barber at the time of service (Apple Pay, Zelle, or Cash App).
                    <br />
                    El pago se realiza directamente con tu barbero al momento del servicio.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setStep(1);
                    setExperience("");
                    setServiceId("");
                    clearTip();
                    setSelectedDate("");
                    setSelectedTime("");
                    setFullName("");
                    setPhone("");
                    setEmail("");
                    setNotes("");
                    setAddress("");
                    setCity("");
                    setZipCode("");
                    setFormErrors([]);
                    setSubmittedBooking(null);
                    setEmailNotification(null);
                    setIdempotencyKey(generateIdempotencyKey());
                  }}
                  className="px-8 py-3 bg-[#111111] hover:bg-white/5 text-white border border-white/10 text-xs font-semibold uppercase tracking-widest transition-all duration-300"
                >
                  Book Another Session
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Navigation Controls (Steps 1 to 6) */}
          {step < 7 && (
            <div className="flex justify-between items-center mt-12 pt-6 border-t border-white/5">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={handleBack}
                  disabled={isSubmitting}
                  className="flex items-center gap-1.5 text-xs uppercase tracking-widest font-semibold text-white/60 hover:text-white transition-colors disabled:opacity-40"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>
              ) : (
                <div />
              )}

              {step < 6 ? (
                <button
                  type="button"
                  onClick={handleNext}
                  disabled={step === 2 && tipAmount === null}
                  className="disabled:opacity-50 px-6 py-3 bg-white hover:bg-white/90 text-[#050505] font-semibold text-xs uppercase tracking-widest flex items-center gap-1.5 transition-colors"
                >
                  <span>Continue</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleBookSubmit}
                  disabled={isSubmitting}
                  className="px-8 py-4 bg-[#B11226] hover:bg-[#D11A2A] disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold text-xs uppercase tracking-widest flex items-center gap-2 transition-all duration-300 shadow-xl shadow-[#B11226]/15 hover:shadow-[#B11226]/35"
                >
                  <Sparkles className={`w-4 h-4 ${isSubmitting ? "animate-spin" : ""}`} />
                  <span>{isSubmitting ? "Confirming Booking..." : "Confirm Booking"}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
