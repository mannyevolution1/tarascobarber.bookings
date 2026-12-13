import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Compass, Scissors, Calendar as CalendarIcon, Clock, 
  User, CheckCircle, ArrowRight, ArrowLeft, MapPin, 
  DollarSign, Sparkles, AlertCircle 
} from "lucide-react";
import { SERVICES, SERVICE_AREAS, Service, Booking, ExperienceType } from "../data";

export default function BookAppointment() {
  const [step, setStep] = useState(1);
  const [experience, setExperience] = useState<ExperienceType | "">("");
  const [serviceId, setServiceId] = useState<string>("");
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
      setStep(2); // advance to services
    }

    const preselectedSvc = sessionStorage.getItem("preselected_service");
    if (preselectedSvc) {
      setServiceId(preselectedSvc);
      sessionStorage.removeItem("preselected_service");
      
      // If experience was already selected or we set a default, advance to date
      if (experience) {
        setStep(3);
      } else {
        // Go to Step 1 to select experience first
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

  const selectedService = services.find(s => s.id === serviceId);

  // Time slots generator based on schedule rules
  const getAvailableTimeSlots = (dateString: string) => {
    if (!dateString) return [];
    const date = new Date(dateString + "T00:00:00");
    const day = date.getDay(); // 0 is Sunday, 6 is Saturday, 1-5 is Mon-Fri

    const slots: string[] = [];
    
    const isWeekend = day === 0 || day === 6;

    if (isWeekend) {
      // 10:00 AM to 3:00 PM (15:00)
      const morningTimes = [
        "10:00 AM", "10:30 AM", "11:00 AM", "11:30 AM", 
        "12:00 PM", "12:30 PM", "1:00 PM", "1:30 PM", "2:00 PM", "2:30 PM"
      ];
      // 5:00 PM (17:00) to 8:00 PM (20:00)
      const eveningTimes = [
        "5:00 PM", "5:30 PM", "6:00 PM", "6:30 PM", "7:00 PM", "7:30 PM"
      ];
      slots.push(...morningTimes, ...eveningTimes);
    } else {
      // Monday to Friday: 3:00 PM to 8:00 PM
      const weekdayTimes = [
        "3:00 PM", "3:30 PM", "4:00 PM", "4:30 PM", 
        "5:00 PM", "5:30 PM", "6:00 PM", "6:30 PM", "7:00 PM", "7:30 PM"
      ];
      slots.push(...weekdayTimes);
    }

    return slots;
  };

  const timeSlots = getAvailableTimeSlots(selectedDate);

  // Calculate pricing breakdown
  const getPricing = () => {
    if (!selectedService) return { travelFee: 0, total: 0 };
    if (experience === "studio") {
      return {
        travelFee: 0,
        total: selectedService.priceComeToMe
      };
    } else {
      const travelFee = selectedService.priceMobile - selectedService.priceComeToMe;
      return {
        travelFee,
        total: selectedService.priceMobile
      };
    }
  };

  const { travelFee, total } = getPricing();

  // Validate form steps
  const validateStep = () => {
    const errors: string[] = [];
    if (step === 1 && !experience) {
      errors.push("Please select an appointment experience style.");
    }
    if (step === 2 && !serviceId) {
      errors.push("Please select a barbering service.");
    }
    if (step === 3 && !selectedDate) {
      errors.push("Please select a reservation date.");
    }
    if (step === 4 && !selectedTime) {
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
      setStep(prev => prev + 1);
    }
  };

  const handleBack = () => {
    setFormErrors([]);
    setStep(prev => prev - 1);
  };

  const handleBookSubmit = async () => {
    if (isSubmitting) return;
    if (!validateStep()) return;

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
      setStep(7); // Confirmation step ONLY after database persistence succeeds
    } catch {
      setFormErrors([
        "Network error while submitting your booking. Please check your connection and try again.",
      ]);
    } finally {
      setIsSubmitting(false);
    }
  };

  const stepsList = [
    "Experience", "Service", "Date", "Time", "Details", "Review", "Confirm"
  ];

  return (
    <div className="min-h-[calc(100vh-80px)] bg-[#050505] py-12 px-4 md:py-20 flex flex-col justify-center">
      <div className="max-w-3xl mx-auto w-full">
        {/* Progress Tracker */}
        {step < 7 && (
          <div className="mb-10">
            <div className="flex justify-between items-center mb-4">
              <span className="text-[10px] uppercase tracking-widest text-[#B11226] font-mono font-bold">
                Step {step} of 6: {stepsList[step - 1]}
              </span>
              <span className="text-[10px] uppercase tracking-widest text-white/40 font-mono">
                Progress {Math.round(((step - 1) / 6) * 100)}%
              </span>
            </div>
            
            {/* Visual Indicator Line */}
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
          {/* Subtle Accent Glow */}
          <div className="absolute top-0 left-0 w-full h-[3px] bg-[#B11226]" />

          {/* Form Errors Notification */}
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
                  <h3 className="text-2xl font-bold text-white mb-2 flex items-center gap-2">
                    <Compass className="w-6 h-6 text-[#B11226]" />
                    Choose Your Experience Style
                  </h3>
                  <p className="text-sm text-[#A1A1A1] font-light">
                    Select where you would prefer to receive your barbering service.
                  </p>
                </div>

                <div className="grid md:grid-cols-2 gap-6 pt-4">
                  {/* Option Studio */}
                  <button
                    onClick={() => {
                      setExperience("studio");
                      setFormErrors([]);
                    }}
                    className={`p-6 border text-left flex flex-col justify-between transition-all duration-300 h-48 ${
                      experience === "studio" 
                        ? "border-[#B11226] bg-[#B11226]/5" 
                        : "border-white/5 bg-[#111111]/40 hover:border-white/15"
                    }`}
                  >
                    <span className="font-mono text-xs text-white/30 tracking-widest uppercase">01 / PRIVATE STUDIO</span>
                    <div>
                      <h4 className="text-lg font-bold text-white mb-1">You Can Come to Me</h4>
                      <p className="text-xs text-[#A1A1A1] font-light leading-relaxed">
                        Enjoy private, meticulous cuts and styling inside my physical barber studio setup.
                      </p>
                    </div>
                  </button>

                  {/* Option Mobile */}
                  <button
                    onClick={() => {
                      setExperience("mobile");
                      setFormErrors([]);
                    }}
                    className={`p-6 border text-left flex flex-col justify-between transition-all duration-300 h-48 ${
                      experience === "mobile" 
                        ? "border-[#B11226] bg-[#B11226]/5" 
                        : "border-white/5 bg-[#111111]/40 hover:border-white/15"
                    }`}
                  >
                    <span className="font-mono text-xs text-white/30 tracking-widest uppercase">02 / DISPATCH MOBILE</span>
                    <div>
                      <h4 className="text-lg font-bold text-white mb-1">I’ll Come to You</h4>
                      <p className="text-xs text-[#A1A1A1] font-light leading-relaxed">
                        A full mobile barber workstation dispatched right to your home, office, or hotel.
                      </p>
                    </div>
                  </button>
                </div>
              </motion.div>
            )}

            {/* STEP 2: CHOOSE SERVICE */}
            {step === 2 && (
              <motion.div
                key="step2"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div>
                  <h3 className="text-2xl font-bold text-white mb-2 flex items-center gap-2">
                    <Scissors className="w-6 h-6 text-[#B11226]" />
                    Select Barbering Service
                  </h3>
                  <p className="text-sm text-[#A1A1A1] font-light">
                    Choose from the menu of premium haircuts, shaves, and combination packages.
                  </p>
                </div>

                <div className="max-h-[350px] overflow-y-auto space-y-3 pr-2 scrollbar-thin">
                  {services.map((s: Service) => (
                    <button
                      key={s.id}
                      onClick={() => {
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
                        <span className="block font-mono text-sm font-extrabold text-[#B11226]">
                          ${experience === "mobile" ? s.priceMobile : s.priceComeToMe}
                        </span>
                        <span className="text-[9px] text-[#A1A1A1] tracking-wider uppercase">
                          {experience === "mobile" ? "Mobile starts" : "Studio"}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </motion.div>
            )}

            {/* STEP 3: CHOOSE DATE */}
            {step === 3 && (
              <motion.div
                key="step3"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div>
                  <h3 className="text-2xl font-bold text-white mb-2 flex items-center gap-2">
                    <CalendarIcon className="w-6 h-6 text-[#B11226]" />
                    Choose Reservation Date
                  </h3>
                  <p className="text-sm text-[#A1A1A1] font-light">
                    Select a date for your appointment. Weekends and weekdays follow different scheduled blocks.
                  </p>
                </div>

                <div className="pt-4 max-w-sm mx-auto">
                  <label className="block text-xs uppercase tracking-widest text-[#A1A1A1] font-mono mb-2">
                    Available Date
                  </label>
                  <input
                    type="date"
                    min={new Date().toISOString().split("T")[0]}
                    value={selectedDate}
                    onChange={(e) => {
                      setSelectedDate(e.target.value);
                      setSelectedTime(""); // reset selected time as slots change
                      setFormErrors([]);
                    }}
                    className="w-full bg-[#111111] border border-white/10 focus:border-[#B11226] text-white px-4 py-3 outline-none text-sm rounded-none tracking-wide"
                  />
                </div>

                <div className="p-4 bg-[#111111]/40 border border-white/5 text-[11px] text-[#A1A1A1] leading-relaxed max-w-md mx-auto">
                  <span className="text-white font-bold block mb-1">Standard Schedule Blocks:</span>
                  Mon–Fri: 3:00 PM–8:00 PM • Sat/Sun: 10:00 AM–8:00 PM (Unavailable: 3:00 PM–5:00 PM)
                </div>
              </motion.div>
            )}

            {/* STEP 4: CHOOSE AVAILABLE TIME */}
            {step === 4 && (
              <motion.div
                key="step4"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div>
                  <h3 className="text-2xl font-bold text-white mb-2 flex items-center gap-2">
                    <Clock className="w-6 h-6 text-[#B11226]" />
                    Choose Available Time
                  </h3>
                  <p className="text-sm text-[#A1A1A1] font-light">
                    Selecting slot for {selectedDate}. Slots strictly omit unavailable hours.
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[300px] overflow-y-auto pr-2 scrollbar-thin pt-4">
                  {timeSlots.map((time) => (
                    <button
                      key={time}
                      onClick={() => {
                        setSelectedTime(time);
                        setFormErrors([]);
                      }}
                      className={`p-3 text-center border text-xs font-mono font-bold transition-all duration-300 ${
                        selectedTime === time 
                          ? "border-[#B11226] bg-[#B11226]/10 text-white" 
                          : "border-white/5 bg-[#111111]/30 text-white/70 hover:border-white/15 hover:text-white"
                      }`}
                    >
                      {time}
                    </button>
                  ))}
                </div>
              </motion.div>
            )}

            {/* STEP 5: CUSTOMER INFORMATION */}
            {step === 5 && (
              <motion.div
                key="step5"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div>
                  <h3 className="text-2xl font-bold text-white mb-2 flex items-center gap-2">
                    <User className="w-6 h-6 text-[#B11226]" />
                    Customer Details
                  </h3>
                  <p className="text-sm text-[#A1A1A1] font-light">
                    Provide your contact info. {experience === "mobile" && "Street address is required for dispatch."}
                  </p>
                </div>

                <div className="grid sm:grid-cols-2 gap-4 pt-2">
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] uppercase tracking-widest text-[#A1A1A1] font-mono mb-1.5">Full Name</label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Christian Lara"
                      className="w-full bg-[#111111] border border-white/10 focus:border-[#B11226] text-white px-4 py-2.5 text-sm outline-none rounded-none font-sans"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] uppercase tracking-widest text-[#A1A1A1] font-mono mb-1.5">Phone Number</label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="e.g. (714) 555-0199"
                      className="w-full bg-[#111111] border border-white/10 focus:border-[#B11226] text-white px-4 py-2.5 text-sm outline-none rounded-none font-sans"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] uppercase tracking-widest text-[#A1A1A1] font-mono mb-1.5">Email Address</label>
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
                        <label className="block text-[10px] uppercase tracking-widest text-[#A1A1A1] font-mono mb-1.5">Street Address</label>
                        <input
                          type="text"
                          value={address}
                          onChange={(e) => setAddress(e.target.value)}
                          placeholder="e.g. 123 Pine St, Suite A"
                          className="w-full bg-[#111111] border border-white/10 focus:border-[#B11226] text-white px-4 py-2.5 text-sm outline-none rounded-none font-sans"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] uppercase tracking-widest text-[#A1A1A1] font-mono mb-1.5">City</label>
                        <input
                          type="text"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          placeholder="e.g. Costa Mesa"
                          className="w-full bg-[#111111] border border-white/10 focus:border-[#B11226] text-white px-4 py-2.5 text-sm outline-none rounded-none font-sans"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] uppercase tracking-widest text-[#A1A1A1] font-mono mb-1.5">ZIP Code</label>
                        <input
                          type="text"
                          value={zipCode}
                          onChange={(e) => setZipCode(e.target.value)}
                          placeholder="e.g. 92626"
                          className="w-full bg-[#111111] border border-white/10 focus:border-[#B11226] text-white px-4 py-2.5 text-sm outline-none rounded-none font-sans"
                        />
                      </div>
                    </>
                  )}

                  <div className="sm:col-span-2">
                    <label className="block text-[10px] uppercase tracking-widest text-[#A1A1A1] font-mono mb-1.5">Notes / Special Instructions</label>
                    <textarea
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="e.g. Gate code is 4021. Looking for a high skin fade, leave some on top."
                      rows={3}
                      className="w-full bg-[#111111] border border-white/10 focus:border-[#B11226] text-white px-4 py-2.5 text-sm outline-none rounded-none font-sans resize-none"
                    />
                  </div>
                </div>
              </motion.div>
            )}

            {/* STEP 6: REVIEW APPOINTMENT */}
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
                    Double-check all reservation parameters before committing your booking request.
                  </p>
                </div>

                <div className="grid md:grid-cols-2 gap-6 pt-2">
                  {/* Parameter summary */}
                  <div className="space-y-4 p-5 bg-[#111111]/40 border border-white/5 font-sans text-sm">
                    <div className="flex justify-between border-b border-white/5 pb-2">
                      <span className="text-[#A1A1A1]">Experience Style:</span>
                      <span className="font-bold text-white capitalize">{experience === "studio" ? "In-Studio Come to Me" : "Mobile I'll Come to You"}</span>
                    </div>
                    <div className="flex justify-between border-b border-white/5 pb-2">
                      <span className="text-[#A1A1A1]">Chosen Service:</span>
                      <span className="font-bold text-white">{selectedService?.name}</span>
                    </div>
                    <div className="flex justify-between border-b border-white/5 pb-2">
                      <span className="text-[#A1A1A1]">Date:</span>
                      <span className="font-bold text-[#B11226] font-mono">{selectedDate}</span>
                    </div>
                    <div className="flex justify-between border-b border-white/5 pb-2">
                      <span className="text-[#A1A1A1]">Time Slot:</span>
                      <span className="font-bold text-[#B11226] font-mono">{selectedTime}</span>
                    </div>
                    {experience === "mobile" && (
                      <div className="flex flex-col border-b border-white/5 pb-2">
                        <span className="text-[#A1A1A1] mb-1">Dispatch Destination:</span>
                        <span className="font-bold text-white text-xs">{address}, {city}, {zipCode}</span>
                      </div>
                    )}
                    <div className="flex flex-col">
                      <span className="text-[#A1A1A1] mb-1">Client:</span>
                      <span className="font-bold text-white">{fullName} • {phone}</span>
                    </div>
                  </div>

                  {/* Pricing and totals */}
                  <div className="p-5 bg-[#111111]/70 border border-[#B11226]/10 flex flex-col justify-between">
                    <div>
                      <h4 className="text-xs uppercase tracking-widest text-[#B11226] font-mono font-bold mb-4">Pricing Estimate</h4>
                      <div className="space-y-2 text-xs">
                        <div className="flex justify-between">
                          <span className="text-white/60">Base Service Rate:</span>
                          <span className="font-mono text-white">${selectedService?.priceComeToMe}</span>
                        </div>
                        {experience === "mobile" && (
                          <div className="flex justify-between">
                            <span className="text-white/60">Mobile Travel Fee:</span>
                            <span className="font-mono text-white">${travelFee}</span>
                          </div>
                        )}
                        <div className="border-t border-white/5 pt-3 mt-3 flex justify-between items-baseline">
                          <span className="text-sm font-bold text-white uppercase">Estimated Total:</span>
                          <span className="text-2xl font-black text-[#B11226] font-mono">${total}</span>
                        </div>
                      </div>
                    </div>

                    <div className="text-[10px] text-[#A1A1A1] leading-relaxed pt-6 font-light">
                      * Requests will be directed to christian.larakdp@icloud.com. Appointments remain subject to final confirmation via text/email.
                    </div>
                  </div>
                </div>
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
                <div className="inline-flex p-4 bg-[#B11226]/10 border border-[#B11226]/30 text-[#B11226] rounded-full animate-bounce">
                  <CheckCircle className="w-12 h-12" />
                </div>

                <div className="space-y-2">
                  <span className="inline-block px-3 py-1 bg-[#111111] border border-white/10 font-mono text-xs text-[#B11226] font-bold tracking-widest uppercase">
                    Ref: {submittedBooking.id} • Pending Confirmation
                  </span>
                  <h3 className="text-3xl font-anton text-white uppercase tracking-wider pt-2">
                    Booking Request Received
                  </h3>
                  <p className="text-sm text-[#A1A1A1] max-w-md mx-auto font-light leading-relaxed">
                    {emailNotification?.customerEmailSent ? (
                      <>
                        Your appointment request has been saved and a receipt has been sent to{" "}
                        <span className="text-white font-semibold">{submittedBooking.email}</span>.
                      </>
                    ) : (
                      <>
                        Your appointment request has been securely saved under reference{" "}
                        <span className="text-white font-semibold font-mono">{submittedBooking.id}</span>.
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
                  <p className="text-white font-bold uppercase tracking-wider text-center border-b border-white/5 pb-2 mb-2 text-[#B11226]">
                    Next Steps
                  </p>
                  <p className="text-white/80 font-light">
                    1. <span className="font-semibold text-white">Reviewing slot:</span> I will cross-reference travel distance and other slots.
                  </p>
                  <p className="text-white/80 font-light">
                    2. <span className="font-semibold text-white">Final SMS/Email:</span> You will receive a direct confirmation text or email shortly to finalize.
                  </p>
                </div>

                <button
                  onClick={() => {
                    // Reset fields
                    setStep(1);
                    setExperience("");
                    setServiceId("");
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

          {/* Navigation Controls (Only shown for steps 1 to 6) */}
          {step < 7 && (
            <div className="flex justify-between items-center mt-12 pt-6 border-t border-white/5">
              {step > 1 ? (
                <button
                  onClick={handleBack}
                  disabled={isSubmitting}
                  className="flex items-center gap-1.5 text-xs uppercase tracking-widest font-semibold text-white/60 hover:text-white transition-colors disabled:opacity-40"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>
              ) : (
                <div /> // Spacer
              )}

              {step < 6 ? (
                <button
                  onClick={handleNext}
                  className="px-6 py-3 bg-white hover:bg-white/90 text-[#050505] font-semibold text-xs uppercase tracking-widest flex items-center gap-1.5 transition-colors"
                >
                  <span>Continue</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  onClick={handleBookSubmit}
                  disabled={isSubmitting}
                  className="px-8 py-4 bg-[#B11226] hover:bg-[#D11A2A] disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold text-xs uppercase tracking-widest flex items-center gap-2 transition-all duration-300 shadow-xl shadow-[#B11226]/15 hover:shadow-[#B11226]/35"
                >
                  <Sparkles className={`w-4 h-4 ${isSubmitting ? "animate-spin" : ""}`} />
                  <span>{isSubmitting ? "Submitting Request..." : "Request Booking"}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
