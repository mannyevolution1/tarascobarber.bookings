import { motion } from "motion/react";
import { Clock, Info, ShieldAlert, ArrowRight, MapPin } from "lucide-react";
import { Link } from "./Router";
import { POLICIES } from "../data";
import { AcceptedPaymentsSection } from "./PaymentLogos";
import { useBusinessSettings } from "../hooks/useBusinessSettings";

export default function HoursPolicies() {
  const settings = useBusinessSettings();

  const hoursRows = [
    {
      label: "Monday–Friday",
      hours: settings.weekdayHoursLabel,
      location: `${settings.weekdayStudioLocation} (In-Studio) & Mobile`,
      unavailableSlots: undefined,
    },
    {
      label: "Saturday",
      hours: settings.weekendHoursLabel,
      location: `${settings.weekendStudioLocation} (Weekend Studio) & Mobile`,
      unavailableSlots: settings.weekendUnavailableLabel,
    },
    {
      label: "Sunday",
      hours: settings.weekendHoursLabel,
      location: `${settings.weekendStudioLocation} (Weekend Studio) & Mobile`,
      unavailableSlots: settings.weekendUnavailableLabel,
    },
  ];

  return (
    <div className="min-h-[calc(100vh-80px)] bg-[#050505] py-16 px-4 md:py-24 overflow-x-clip">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="text-center mb-16 md:mb-20">
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="inline-flex items-center gap-2 mb-4 text-[#B11226] text-xs uppercase tracking-[0.25em]"
          >
            <Clock className="w-4 h-4" />
            <span>Guidelines &amp; Timing</span>
          </motion.div>

          <motion.h2
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-4xl sm:text-5xl md:text-6xl font-anton text-white uppercase tracking-wider"
          >
            Hours &amp; Policies
          </motion.h2>

          <motion.p
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-[#A1A1A1] max-w-xl mx-auto mt-4 text-sm sm:text-base font-light"
          >
            My schedule is structured to offer maximum dedication to each appointment. Kindly read through the booking guidelines and studio locations below.
          </motion.p>
        </div>

        <div className="grid md:grid-cols-2 gap-10 md:gap-16 max-w-5xl mx-auto">
          {/* Business Hours Column */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8 }}
            className="flex flex-col justify-between"
          >
            <div>
              <h3 className="text-2xl font-bold text-white mb-8 pb-4 border-b border-white/5 tracking-tight flex items-center gap-3">
                <span className="w-1.5 h-6 bg-[#B11226]" />
                Operating Hours &amp; Locations
              </h3>

              <div className="space-y-6">
                {hoursRows.map((b) => (
                  <div
                    key={b.label}
                    className="group p-4 bg-[#0B0B0B] border border-white/5 hover:border-white/10 transition-colors"
                  >
                    <div className="flex justify-between items-center mb-1.5">
                      <span className="font-bold text-white tracking-wide">{b.label}</span>
                      <span className="font-mono text-sm font-semibold text-[#B11226]">
                        {b.hours}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-white/75 mb-1">
                      <MapPin className="w-3.5 h-3.5 text-[#B11226]" />
                      <span>{b.location}</span>
                    </div>
                    {b.unavailableSlots && (
                      <span className="block text-[10px] text-white/40 uppercase tracking-wider font-mono font-medium">
                        {b.unavailableSlots}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Note box */}
            <div className="mt-10 p-6 bg-[#0B0B0B] border border-white/5 relative overflow-hidden">
              <div className="absolute top-0 left-0 w-1 h-full bg-[#B11226]" />
              <h4 className="text-sm font-bold text-white uppercase tracking-wider mb-2 flex items-center gap-2">
                <Info className="w-4 h-4 text-[#B11226]" />
                Early Request Policy
              </h4>
              <p className="text-xs text-[#A1A1A1] font-light leading-relaxed mb-4">
                Need an earlier appointment? Contact me directly. Early morning appointments may be available upon special request to accommodate tight business timetables.
              </p>
              <Link
                to="/contact"
                className="text-xs text-white uppercase tracking-widest font-semibold flex items-center gap-1.5 hover:text-[#B11226] transition-colors"
              >
                <span>Inquire directly</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </motion.div>

          {/* Studio Policies Column */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8 }}
            className="flex flex-col justify-between"
          >
            <div>
              <h3 className="text-2xl font-bold text-white mb-8 pb-4 border-b border-white/5 tracking-tight flex items-center gap-3">
                <span className="w-1.5 h-6 bg-[#B11226]" />
                House Policies
              </h3>

              <div className="space-y-4">
                {POLICIES.map((p, idx) => (
                  <div key={p.id} className="flex gap-4 p-4 bg-[#0B0B0B] border border-white/5">
                    <span className="font-mono text-[#B11226] text-xs font-bold shrink-0 mt-0.5">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <p className="text-sm text-white/90 font-light leading-relaxed">
                      {p.text}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Notice Footer */}
            <div className="mt-10 p-5 bg-[#B11226]/5 border border-[#B11226]/10 flex gap-4 items-start">
              <ShieldAlert className="w-5 h-5 text-[#B11226] shrink-0 mt-0.5" />
              <div>
                <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-1">
                  Rescheduling Terms
                </h4>
                <p className="text-[11px] text-[#A1A1A1] font-light leading-normal">
                  If you need to cancel or postpone your slot, please let me know at least 12 hours prior to reservation. Payment is collected directly at the time of service.
                </p>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Informational Accepted Payments Showcase */}
        <div className="max-w-5xl mx-auto mt-14">
          <AcceptedPaymentsSection />
        </div>
      </div>
    </div>
  );
}
