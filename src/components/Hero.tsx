import { useBusinessSettings } from "../hooks/useBusinessSettings";
import * as React from "react";
import { useState, useEffect, useRef } from "react";
import { motion } from "motion/react";
import { Sparkles, ArrowRight, Shield, Store, Car } from "lucide-react";
import { useRouter } from "./Router";
import BarberPole from "./BarberPole";

export default function Hero() {
  const settings = useBusinessSettings();
  const { navigate } = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);

  // Parallax coordinates for gentle ambient hover reaction
  const [ambientMouse, setAmbientMouse] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const handleGlobalMouseMove = (e: MouseEvent) => {
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        const x = (e.clientX / window.innerWidth - 0.5) * 15;
        const y = (e.clientY / window.innerHeight - 0.5) * 15;
        setAmbientMouse({ x, y });
      }
    };
    window.addEventListener("mousemove", handleGlobalMouseMove);
    return () => window.removeEventListener("mousemove", handleGlobalMouseMove);
  }, []);

  const handleSelectExperience = (type: "studio" | "mobile") => {
    sessionStorage.setItem("preselected_experience", type);
    navigate("/book");
  };

  // State tilt for left card
  const [tiltLeft, setTiltLeft] = useState({ x: 0, y: 0 });
  // State tilt for right card
  const [tiltRight, setTiltRight] = useState({ x: 0, y: 0 });

  const handleCardMouseMove = (
    e: React.MouseEvent<HTMLDivElement>,
    setTilt: React.Dispatch<React.SetStateAction<{ x: number; y: number }>>
  ) => {
    const { clientX, clientY, currentTarget } = e;
    const { left, top, width, height } = currentTarget.getBoundingClientRect();
    const x = (clientX - left) / width - 0.5; // -0.5 to 0.5
    const y = (clientY - top) / height - 0.5; // -0.5 to 0.5
    setTilt({ x: x * 10, y: y * -10 }); // Tilt up to 10 degrees for elegant touch
  };

  return (
    <div 
      ref={containerRef}
      className="relative min-h-[calc(100vh-69px)] flex flex-col justify-between bg-[#050505] overflow-hidden select-none"
    >
      {/* Cinematic Ambient Background */}
      <div className="absolute inset-0 pointer-events-none z-0">
        {/* Breathing ambient dark radial gradients */}
        <motion.div 
          animate={{
            scale: [1, 1.15, 1],
            opacity: [0.15, 0.22, 0.15],
          }}
          transition={{
            duration: 10,
            repeat: Infinity,
            ease: "easeInOut"
          }}
          style={{
            transform: `translate(${ambientMouse.x * 0.5}px, ${ambientMouse.y * 0.5}px)`,
          }}
          className="absolute -top-[20%] left-[10%] w-[60%] aspect-square rounded-full bg-gradient-to-br from-[#B11226]/20 to-transparent blur-[120px]"
        />
        <motion.div 
          animate={{
            scale: [1.1, 0.95, 1.1],
            opacity: [0.1, 0.18, 0.1],
          }}
          transition={{
            duration: 12,
            repeat: Infinity,
            ease: "easeInOut"
          }}
          style={{
            transform: `translate(${ambientMouse.x * -0.3}px, ${ambientMouse.y * -0.3}px)`,
          }}
          className="absolute -bottom-[10%] right-[5%] w-[50%] aspect-square rounded-full bg-gradient-to-tr from-[#B11226]/10 to-transparent blur-[100px]"
        />

        {/* Faint Floating Particles (Apple keynote elegance) */}
        <div className="absolute inset-0 opacity-20">
          {[...Array(12)].map((_, i) => (
            <motion.div
              key={i}
              className="absolute w-1 h-1 bg-white rounded-full"
              style={{
                left: `${15 + (i * 7.3) % 75}%`,
                top: `${20 + (i * 9.1) % 70}%`,
                opacity: 0.2 + (i % 5) * 0.15,
              }}
              animate={{
                y: [0, -30, 0],
                x: [0, 15, 0],
                opacity: [0.2, 0.6, 0.2],
              }}
              transition={{
                duration: 6 + (i % 4) * 3,
                repeat: Infinity,
                ease: "easeInOut",
                delay: i * 0.4,
              }}
            />
          ))}
        </div>

        {/* Dense Cinematic Vignette Overlay */}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_30%,#050505_95%)]" />
      </div>

      {/* Main Centered Content Grid */}
      <div className="relative z-10 flex-grow flex flex-col items-center justify-center px-4 sm:px-6 md:px-8 py-16 text-center max-w-7xl mx-auto w-full">
        
        {/* Luxury Badge */}
        <motion.div
          initial={{ opacity: 0, y: -15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="inline-flex items-center gap-2 mb-6 px-4 py-1.5 bg-white/[0.02] border border-white/5 rounded-full backdrop-blur-sm"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#B11226] animate-pulse" />
          <span className="text-[10px] uppercase tracking-[0.25em] text-white/80 font-bold font-sans">
            Licensed Professional • Luxury Grooming
          </span>
        </motion.div>

        {/* Symmetrical Layered Title Section with Barber Poles (Depth Layering) */}
        <div className="relative select-none mb-10 max-w-5xl w-full flex items-center justify-center">
          
          {/* Layer 1 (Back): Symmetrical Barber Poles */}
          <div className="absolute inset-0 z-0 flex justify-between items-center pointer-events-none select-none px-[3%] sm:px-[7%] md:px-[10%] lg:px-[13%] xl:px-[15%]">
            {/* Left Barber Pole */}
            <motion.div
              initial={{ opacity: 0, x: -40, scale: 0.9 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              transition={{ duration: 1.2, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
              className="w-[60px] sm:w-[90px] md:w-[115px] lg:w-[130px] xl:w-[150px] aspect-[1/3.5]"
            >
              <BarberPole />
            </motion.div>

            {/* Right Barber Pole */}
            <motion.div
              initial={{ opacity: 0, x: 40, scale: 0.9 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              transition={{ duration: 1.2, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
              className="w-[60px] sm:w-[90px] md:w-[115px] lg:w-[130px] xl:w-[150px] aspect-[1/3.5]"
            >
              <BarberPole />
            </motion.div>
          </div>

          {/* Layer 2 (Front): Overlapping TARASCO BARBER SHOP Logo */}
          <div className="relative z-10 w-full max-w-4xl flex flex-col items-center pointer-events-none">
            <motion.h1 
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
              className="font-anton text-[94px] sm:text-[120px] md:text-[145px] lg:text-[160px] xl:text-[185px] leading-[0.8] font-black tracking-tight text-white uppercase drop-shadow-[0_15px_30px_rgba(0,0,0,0.95)]"
            >
              TARASCO
            </motion.h1>
            <motion.h2 
              initial={{ opacity: 0, scale: 0.93 }}
              animate={{ opacity: 0.95, scale: 1 }}
              transition={{ duration: 1.3, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="font-anton text-[#B11226] text-[44px] sm:text-[60px] md:text-[74px] lg:text-[82px] xl:text-[95px] leading-[0.8] font-black absolute left-1/2 -translate-x-1/2 -bottom-7 sm:-bottom-9 md:-bottom-11 uppercase tracking-wider drop-shadow-[0_12px_24px_rgba(5,5,5,0.95)] whitespace-nowrap"
            >
              BARBER SHOP
            </motion.h2>
          </div>

        </div>

        {/* Vertical Spacing Compensator */}
        <div className="h-12 sm:h-16 md:h-20" />

        {/* Experience Header */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className="mb-8 text-center"
        >
          <h3 className="text-sm uppercase tracking-[0.3em] font-anton text-white/90">
            Choose Your Experience
          </h3>
          <div className="w-12 h-[2px] bg-[#B11226] mx-auto mt-3" />
        </motion.div>

        {/* Centered Large Square Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-12 w-full max-w-4xl justify-center items-center">
          
          {/* Left Square Card: In-Studio */}
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 1, delay: 0.5, ease: [0.16, 1, 0.3, 1] }}
            style={{
              transform: `perspective(1000px) rotateX(${tiltLeft.y}deg) rotateY(${tiltLeft.x}deg) translateY(${ambientMouse.y * 0.15}px)`,
            }}
            onMouseMove={(e) => handleCardMouseMove(e, setTiltLeft)}
            onMouseLeave={() => setTiltLeft({ x: 0, y: 0 })}
            onClick={() => handleSelectExperience("studio")}
            className="group relative aspect-square w-full max-w-[340px] sm:max-w-[380px] mx-auto bg-gradient-to-b from-white/[0.03] to-white/[0.01] hover:from-white/[0.06] hover:to-white/[0.02] border border-white/5 hover:border-[#B11226]/30 rounded-3xl p-8 sm:p-10 flex flex-col justify-between items-center text-center cursor-pointer select-none transition-all duration-300 shadow-2xl hover:shadow-[#B11226]/10"
          >
            {/* Subtle card internal glow effect */}
            <div className="absolute inset-0 rounded-3xl bg-[radial-gradient(circle_at_center,rgba(177,18,38,0.03),transparent_70%)] opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
            
            <div className="flex-grow flex flex-col items-center justify-center">
              {/* Premium Icon with floating/pulse effect */}
              <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/5 text-[#B11226] mb-6 group-hover:bg-[#B11226]/10 group-hover:scale-110 group-hover:border-[#B11226]/20 transition-all duration-500">
                <Store className="w-9 h-9 sm:w-11 sm:h-11" />
              </div>
              
              <h4 className="text-lg sm:text-xl font-anton tracking-wider text-white uppercase mb-1 group-hover:text-[#B11226] transition-colors">
                In-Studio
              </h4>
              <p className="text-[11px] uppercase tracking-[0.18em] text-[#B11226]/90 font-medium mb-2">
                En mi ubicación
              </p>
              <p className="text-xs sm:text-sm text-[#A1A1A1] font-light max-w-[250px] leading-relaxed">
                {settings.weekdayStudioLocation} (Mon–Fri) · {settings.weekendStudioLocation} (Sat–Sun).
              </p>
            </div>

            {/* Premium Arrow feedback */}
            <div className="mt-4 flex items-center justify-center gap-2 text-[10px] uppercase tracking-widest text-white/40 group-hover:text-white transition-all duration-300">
              <span>Enter Studio</span>
              <ArrowRight className="w-4 h-4 text-[#B11226] group-hover:translate-x-1.5 transition-transform duration-300" />
            </div>
          </motion.div>

          {/* Right Square Card: Mobile Service */}
          <motion.div
            initial={{ opacity: 0, x: 30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 1, delay: 0.6, ease: [0.16, 1, 0.3, 1] }}
            style={{
              transform: `perspective(1000px) rotateX(${tiltRight.y}deg) rotateY(${tiltRight.x}deg) translateY(${ambientMouse.y * 0.15}px)`,
            }}
            onMouseMove={(e) => handleCardMouseMove(e, setTiltRight)}
            onMouseLeave={() => setTiltRight({ x: 0, y: 0 })}
            onClick={() => handleSelectExperience("mobile")}
            className="group relative aspect-square w-full max-w-[340px] sm:max-w-[380px] mx-auto bg-gradient-to-b from-white/[0.03] to-white/[0.01] hover:from-white/[0.06] hover:to-white/[0.02] border border-white/5 hover:border-[#B11226]/30 rounded-3xl p-8 sm:p-10 flex flex-col justify-between items-center text-center cursor-pointer select-none transition-all duration-300 shadow-2xl hover:shadow-[#B11226]/10"
          >
            {/* Subtle card internal glow effect */}
            <div className="absolute inset-0 rounded-3xl bg-[radial-gradient(circle_at_center,rgba(177,18,38,0.03),transparent_70%)] opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />

            <div className="flex-grow flex flex-col items-center justify-center">
              {/* Premium Icon with floating/pulse effect */}
              <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/5 text-[#B11226] mb-6 group-hover:bg-[#B11226]/10 group-hover:scale-110 group-hover:border-[#B11226]/20 transition-all duration-500">
                <Car className="w-9 h-9 sm:w-11 sm:h-11" />
              </div>

              <h4 className="text-lg sm:text-xl font-anton tracking-wider text-white uppercase mb-1 group-hover:text-[#B11226] transition-colors">
                Mobile Service
              </h4>
              <p className="text-[11px] uppercase tracking-[0.18em] text-[#B11226]/90 font-medium mb-2">
                A domicilio
              </p>
              <p className="text-xs sm:text-sm text-[#A1A1A1] font-light max-w-[250px] leading-relaxed">
                Orange County, Whittier, Norwalk, Long Beach &amp; surrounding areas.
              </p>
            </div>

            {/* Premium Arrow feedback */}
            <div className="mt-4 flex items-center justify-center gap-2 text-[10px] uppercase tracking-widest text-white/40 group-hover:text-white transition-all duration-300">
              <span>Book Mobile</span>
              <ArrowRight className="w-4 h-4 text-[#B11226] group-hover:translate-x-1.5 transition-transform duration-300" />
            </div>
          </motion.div>

        </div>

      </div>

      {/* Bottom Status Rail (Preserved and fully functional) */}
      <div className="bg-[#050505] border-t border-white/5 px-6 sm:px-12 py-4 flex flex-col md:flex-row items-center justify-between gap-4 text-[9px] uppercase tracking-[0.2em] font-bold text-[#A1A1A1] z-10">
        <div className="flex flex-wrap justify-center gap-4 sm:gap-6">
          <span className="flex items-center gap-1.5"><Shield className="w-3.5 h-3.5 text-[#B11226]" /> Licensed Barber</span>
          <span className="text-white/10">•</span>
          <span>Mobile Available</span>
          <span className="text-white/10">•</span>
          <span>Precision Beard Architecture</span>
        </div>
        <div className="flex flex-wrap justify-center gap-3 sm:gap-4 font-mono">
          <span>Long Beach</span>
          <span>•</span>
          <span>Costa Mesa</span>
          <span>•</span>
          <span>Orange County</span>
          <span>•</span>
          <span>Whittier</span>
          <span>•</span>
          <span className="text-[#B11226]">Norwalk</span>
        </div>
      </div>

    </div>
  );
}
