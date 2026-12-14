import { useState } from "react";
import { motion } from "motion/react";
import { Map, MapPin, Compass, Search, HelpCircle } from "lucide-react";
import { Link } from "./Router";
import { useBusinessSettings } from "../hooks/useBusinessSettings";

export default function ServiceAreas() {
  const [searchQuery, setSearchQuery] = useState("");
  const settings = useBusinessSettings();

  const filteredAreas = settings.mobileServiceAreas.filter((area) =>
    area.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="min-h-[calc(100vh-80px)] bg-[#050505] py-16 px-4 md:py-24">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="text-center mb-16 md:mb-20">
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="inline-flex items-center gap-2 mb-4 text-[#B11226] text-xs uppercase tracking-[0.25em]"
          >
            <Compass className="w-4 h-4" />
            <span>Coverage &amp; Studio Hubs</span>
          </motion.div>

          <motion.h2
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-4xl sm:text-5xl md:text-6xl font-anton text-white uppercase tracking-wider"
          >
            Service Locations
          </motion.h2>

          <motion.p
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-[#A1A1A1] max-w-xl mx-auto mt-4 text-sm sm:text-base font-light"
          >
            In-studio appointments in {settings.weekdayStudioLocation} (Mon–Fri) and{" "}
            {settings.weekendStudioLocation} (Sat–Sun), plus mobile barber service across Orange County, Whittier, Norwalk, Long Beach, and surrounding cities.
          </motion.p>
        </div>

        <div className="grid lg:grid-cols-3 gap-10 max-w-5xl mx-auto items-start">
          {/* Interactive Widget Box */}
          <div className="lg:col-span-1 bg-[#0B0B0B] border border-white/5 p-6 sm:p-8 flex flex-col justify-between h-full">
            <div>
              <div className="p-3 bg-[#111111] border border-white/5 w-fit mb-6 text-[#B11226]">
                <Map className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-white mb-2">Check Your Area</h3>
              <p className="text-xs text-[#A1A1A1] font-light leading-relaxed mb-6">
                Type in your city name to verify if you reside within my primary mobile barbering coverage zone.
              </p>

              {/* Search Box */}
              <div className="relative mb-8">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-white/30" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search city..."
                  className="w-full bg-[#111111] border border-white/10 hover:border-white/20 focus:border-[#B11226] text-sm text-white px-10 py-3 rounded-none outline-none transition-colors font-sans"
                />
              </div>
            </div>

            <div className="space-y-3">
              <div className="p-4 bg-[#111111]/40 border border-white/5 text-[11px] text-[#A1A1A1] font-light leading-relaxed">
                <span className="font-bold text-white block mb-1">In-Studio Schedule</span>
                <p>Mon–Fri ({settings.weekdayHoursLabel}): {settings.weekdayStudioLocation}</p>
                <p>Sat–Sun ({settings.weekendHoursLabel}): {settings.weekendStudioLocation}</p>
              </div>
              <div className="p-4 bg-[#111111]/40 border border-white/5 text-[11px] text-[#A1A1A1] font-light leading-relaxed">
                <span className="font-bold text-white block mb-1">Mobile Travel Buffer</span>
                Every mobile session includes a dedicated {settings.mobileTravelBufferMin}-minute travel buffer before and after your appointment for punctual arrival.
              </div>
            </div>
          </div>

          {/* Service Areas Grid */}
          <div className="lg:col-span-2">
            <div className="grid sm:grid-cols-2 gap-4">
              {filteredAreas.length > 0 ? (
                filteredAreas.map((area, idx) => (
                  <motion.div
                    key={area}
                    initial={{ opacity: 0, y: 10 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: idx * 0.04 }}
                    className="flex items-center gap-4 p-4 bg-[#0B0B0B] border border-white/5 hover:border-white/10 transition-colors group"
                  >
                    <div className="p-2.5 bg-[#111111] group-hover:bg-[#B11226]/10 text-white/40 group-hover:text-[#B11226] border border-white/5 transition-colors">
                      <MapPin className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-white tracking-wide">
                        {area}
                      </h4>
                      <p className="text-[10px] text-white/40 font-mono tracking-wider uppercase">
                        {area === "Surrounding Areas" ? "Custom Distance" : "Mobile Coverage Zone"}
                      </p>
                    </div>
                  </motion.div>
                ))
              ) : (
                <div className="col-span-2 py-12 text-center border border-white/5 bg-[#0B0B0B]">
                  <p className="text-[#A1A1A1] text-sm">No areas found matching "{searchQuery}"</p>
                </div>
              )}
            </div>

            {/* Custom travel quote alert */}
            <motion.div
              initial={{ opacity: 0 }}
              whileInView={{ opacity: 1 }}
              viewport={{ once: true }}
              className="mt-8 p-6 bg-[#0B0B0B] border border-white/5 flex flex-col sm:flex-row items-center justify-between gap-6"
            >
              <div className="flex gap-4 items-start text-left">
                <HelpCircle className="w-5 h-5 text-[#B11226] shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-sm font-bold text-white uppercase tracking-wide">
                    Outside my service area?
                  </h4>
                  <p className="text-xs text-[#A1A1A1] font-light leading-relaxed mt-1">
                    Please get in touch! I routinely make special, custom travel arrangements outside my primary zones for clients requiring premium barbering.
                  </p>
                </div>
              </div>
              <Link
                to="/contact"
                className="whitespace-nowrap px-6 py-3 bg-[#B11226] hover:bg-[#D11A2A] text-white font-semibold text-xs uppercase tracking-widest transition-all duration-300"
              >
                Request Custom Quote
              </Link>
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  );
}
