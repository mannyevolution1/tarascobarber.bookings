import { useState, useEffect } from "react";
import { motion } from "motion/react";
import { Scissors, Clock, ArrowRight, Sparkles, Store, Car } from "lucide-react";
import { Link, useRouter } from "./Router";
import { SERVICES, Service } from "../data";

export default function Services() {
  const { navigate } = useRouter();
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
        // Keep default SERVICES if API is unreachable
      }
    };

    loadServices();
    window.addEventListener("pricing_updated", loadServices);
    return () => {
      active = false;
      window.removeEventListener("pricing_updated", loadServices);
    };
  }, []);

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.08,
      },
    },
  };

  const cardVariants = {
    hidden: { opacity: 0, y: 15 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] },
    },
  };

  const handleBookService = (serviceId: string) => {
    sessionStorage.setItem("preselected_service", serviceId);
    navigate("/book");
  };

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
            <Scissors className="w-4 h-4" />
            <span>The Menu</span>
          </motion.div>
          
          <motion.h2
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-4xl sm:text-5xl md:text-6xl font-anton text-white uppercase tracking-wider"
          >
            Services & Pricing
          </motion.h2>
          
          <motion.p
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-[#A1A1A1] max-w-xl mx-auto mt-4 text-sm sm:text-base font-light"
          >
            Meticulously detailed cuts, beard architecture, and grooming designs tailored to your unique lifestyle.
          </motion.p>
        </div>

        {/* Experience Header Cards */}
        <div className="grid grid-cols-2 gap-4 sm:gap-6 max-w-4xl mx-auto mb-12">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="bg-[#0B0B0B] border border-white/5 py-6 sm:py-8 px-4 sm:px-6 flex items-center justify-center gap-3 transition-all duration-300 hover:border-[#B11226]/30 group select-none"
          >
            <Store className="w-5 h-5 md:w-6 md:h-6 text-[#B11226] group-hover:scale-110 transition-transform duration-300" />
            <div>
              <h3 className="text-xs sm:text-sm md:text-base lg:text-lg font-anton tracking-widest text-white uppercase leading-tight">
                In-Studio
              </h3>
              <p className="text-[10px] text-white/50 tracking-wider">En mi ubicación</p>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="bg-[#0B0B0B] border border-white/5 py-6 sm:py-8 px-4 sm:px-6 flex items-center justify-center gap-3 transition-all duration-300 hover:border-[#B11226]/30 group select-none"
          >
            <Car className="w-5 h-5 md:w-6 md:h-6 text-[#B11226] group-hover:scale-110 transition-transform duration-300" />
            <div>
              <h3 className="text-xs sm:text-sm md:text-base lg:text-lg font-anton tracking-widest text-white uppercase leading-tight">
                Mobile Service
              </h3>
              <p className="text-[10px] text-white/50 tracking-wider">A domicilio</p>
            </div>
          </motion.div>
        </div>

        {/* Pricing Cards Grid */}
        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6 mb-16"
        >
          {services.map((service: Service) => (
            <motion.div
              key={service.id}
              variants={cardVariants}
              className="group bg-[#0B0B0B] border border-white/5 hover:border-white/10 p-6 flex flex-col justify-between transition-all duration-300 relative overflow-hidden"
            >
              {/* Top Accent line on hover */}
              <div className="absolute top-0 left-0 w-full h-[2px] bg-[#B11226] origin-left scale-x-0 group-hover:scale-x-100 transition-transform duration-300" />
              
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-1.5 text-xs text-white/40 uppercase tracking-widest font-mono">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{service.duration}</span>
                  </div>
                  {service.name.includes("+") && (
                    <span className="px-2 py-0.5 text-[9px] uppercase tracking-wider font-semibold bg-[#B11226]/10 text-[#B11226] border border-[#B11226]/20">
                      Combo
                    </span>
                  )}
                </div>

                <h3 className="text-xl font-bold text-white mb-6 group-hover:text-[#B11226] transition-colors duration-200">
                  {service.name}
                </h3>

                {/* Price Blocks */}
                <div className="grid grid-cols-2 gap-4 py-4 border-t border-b border-white/5 mb-6 bg-[#111111]/30 px-3">
                  <div>
                    <span className="block text-[10px] uppercase tracking-widest text-[#A1A1A1] font-mono">Come to Me</span>
                    <span className="text-xl font-black text-white">${service.priceComeToMe}</span>
                  </div>
                  <div className="border-l border-white/5 pl-4">
                    <span className="block text-[10px] uppercase tracking-widest text-[#A1A1A1] font-mono">I'll Come to You</span>
                    <span className="text-xl font-black text-[#B11226]">${service.priceMobile}+</span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => handleBookService(service.id)}
                className="w-full flex items-center justify-between text-xs text-white uppercase tracking-widest font-semibold py-3 border-b border-transparent group-hover:border-[#B11226] transition-all duration-200"
              >
                <span>Book Service</span>
                <ArrowRight className="w-4 h-4 transform group-hover:translate-x-1.5 transition-transform" />
              </button>
            </motion.div>
          ))}
        </motion.div>

        {/* Footnote Message */}
        <motion.div
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          className="bg-[#0B0B0B] border border-white/5 p-6 md:p-8 flex flex-col md:flex-row items-center justify-between gap-6 max-w-4xl mx-auto"
        >
          <div className="flex gap-4 items-start text-left">
            <div className="p-3 bg-[#111111] border border-white/5">
              <Sparkles className="w-5 h-5 text-[#B11226]" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white uppercase tracking-wider mb-1">
                Travel & Distance Details
              </h4>
              <p className="text-xs sm:text-sm text-[#A1A1A1] font-light leading-relaxed">
                Mobile pricing starts at the listed rate. Final pricing may vary depending on travel distance. Clients outside my standard service areas may require a custom travel fee.
              </p>
            </div>
          </div>
          <Link
            to="/contact"
            className="whitespace-nowrap px-6 py-3 bg-[#111111] hover:bg-white/5 text-white border border-white/10 hover:border-white/20 text-xs font-semibold uppercase tracking-widest transition-all duration-300"
          >
            Custom Quote
          </Link>
        </motion.div>
      </div>
    </div>
  );
}
