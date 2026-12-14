import { useBusinessSettings } from "../hooks/useBusinessSettings";
import { motion } from "motion/react";
import { Compass, Sparkles, MapPin, Navigation } from "lucide-react";
import { Link, useRouter } from "./Router";

export default function Experience() {
  const settings = useBusinessSettings();
  const { navigate } = useRouter();

  const handleSelectExperience = (type: "studio" | "mobile") => {
    // Navigate to book page and store selection in session storage so step 1 is prefilled
    sessionStorage.setItem("preselected_experience", type);
    navigate("/book");
  };

  return (
    <div className="min-h-[calc(100vh-80px)] bg-[#050505] py-16 px-4 md:py-24 overflow-x-clip">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="text-center mb-16 md:mb-24">
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="inline-flex items-center gap-2 mb-4 text-[#B11226] text-xs uppercase tracking-[0.25em]"
          >
            <Compass className="w-4 h-4" />
            <span>Tailored Barbering</span>
          </motion.div>
          
          <motion.h2
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, delay: 0.1 }}
            className="text-4xl sm:text-5xl md:text-6xl font-anton text-white uppercase tracking-wider"
          >
            Choose Your Experience
          </motion.h2>
          
          <motion.p
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, delay: 0.2 }}
            className="text-[#A1A1A1] max-w-xl mx-auto mt-4 text-sm sm:text-base font-light"
          >
            I deliver clean, luxury styling on your terms. Opt for an immersive in-studio session or have a high-end barbering experience brought straight to your door.
          </motion.p>
        </div>

        {/* Bento Cards Container */}
        <div className="grid md:grid-cols-2 gap-8 md:gap-12 max-w-5xl mx-auto">
          {/* Card 1: Come to Me (In-Studio) */}
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
            className="relative group flex flex-col justify-between bg-[#0B0B0B] border border-white/5 hover:border-white/10 p-8 sm:p-10 transition-all duration-500 hover:shadow-2xl hover:shadow-[#B11226]/5 rounded-none overflow-hidden"
          >
            {/* Ambient Red Hover Glow */}
            <div className="absolute top-0 right-0 w-32 h-32 bg-[#B11226]/5 blur-[80px] rounded-full group-hover:bg-[#B11226]/10 transition-all duration-500" />
            
            <div>
              <div className="flex justify-between items-start mb-12">
                <div className="p-4 bg-[#111111] border border-white/5 group-hover:border-white/10 transition-colors">
                  <MapPin className="w-6 h-6 text-[#B11226]" />
                </div>
                <span className="font-mono text-xs text-white/40 tracking-widest">01 / STUDIO</span>
              </div>

              <h3 className="text-xs uppercase tracking-[0.2em] text-[#B11226] font-semibold mb-1">
                IN-STUDIO
              </h3>
              <p className="text-[11px] uppercase tracking-[0.16em] text-white/50 mb-3">
                En mi ubicación
              </p>
              <h4 className="text-2xl sm:text-3xl font-extrabold text-white mb-4 tracking-tight">
                Private Studio Session
              </h4>
              <p className="text-[#A1A1A1] text-sm sm:text-base font-light leading-relaxed mb-6">
                Visit my private studio for an immaculate, highly-focused professional barbering experience. Includes scalp consultations, crisp detailing, and hot lather clean-ups.
              </p>
              <div className="text-xs font-mono text-white/70 space-y-1 mb-8 border-t border-white/5 pt-4">
                <p>Mon–Fri ({settings.weekdayHoursLabel}): <span className="text-white">{settings.weekdayStudioLocation}</span></p>
                <p>Sat–Sun ({settings.weekendHoursLabel}): <span className="text-white">{settings.weekendStudioLocation}</span></p>
              </div>
            </div>

            <button
              onClick={() => handleSelectExperience("studio")}
              className="w-full py-4 bg-[#111111] hover:bg-[#B11226] hover:text-white border border-white/10 hover:border-transparent text-white text-xs uppercase tracking-widest font-semibold transition-all duration-300"
            >
              Book In-Studio
            </button>
          </motion.div>

          {/* Card 2: I'll Come to You (Mobile) */}
          <motion.div
            initial={{ opacity: 0, x: 30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
            className="relative group flex flex-col justify-between bg-[#0B0B0B] border border-white/5 hover:border-white/10 p-8 sm:p-10 transition-all duration-500 hover:shadow-2xl hover:shadow-[#B11226]/5 rounded-none overflow-hidden"
          >
            {/* Ambient Red Hover Glow */}
            <div className="absolute top-0 right-0 w-32 h-32 bg-[#B11226]/5 blur-[80px] rounded-full group-hover:bg-[#B11226]/10 transition-all duration-500" />

            <div>
              <div className="flex justify-between items-start mb-12">
                <div className="p-4 bg-[#111111] border border-white/5 group-hover:border-white/10 transition-colors">
                  <Navigation className="w-6 h-6 text-[#B11226]" />
                </div>
                <span className="font-mono text-xs text-white/40 tracking-widest">02 / MOBILE</span>
              </div>

              <h3 className="text-xs uppercase tracking-[0.2em] text-[#B11226] font-semibold mb-1">
                MOBILE SERVICE
              </h3>
              <p className="text-[11px] uppercase tracking-[0.16em] text-white/50 mb-3">
                A domicilio
              </p>
              <h4 className="text-2xl sm:text-3xl font-extrabold text-white mb-4 tracking-tight">
                Mobile Barbering
              </h4>
              <p className="text-[#A1A1A1] text-sm sm:text-base font-light leading-relaxed mb-6">
                Professional mobile barber service at your home, office, or hotel. Enjoy a master-level fade, trim, or beard styling brought directly to your door with dedicated travel buffers.
              </p>
              <div className="text-xs font-mono text-white/70 space-y-1 mb-8 border-t border-white/5 pt-4">
                <p>Coverage: <span className="text-white">Orange County, Whittier, Norwalk, Long Beach &amp; Surrounding Areas</span></p>
              </div>
            </div>

            <button
              onClick={() => handleSelectExperience("mobile")}
              className="w-full py-4 bg-[#B11226] hover:bg-[#D11A2A] text-white text-xs uppercase tracking-widest font-semibold transition-all duration-300"
            >
              Book Mobile
            </button>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
