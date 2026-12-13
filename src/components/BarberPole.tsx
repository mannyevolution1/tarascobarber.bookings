import * as React from "react";

export default function BarberPole({ className = "" }: { className?: string }) {
  return (
    <div className={`relative flex flex-col items-center group pointer-events-none select-none ${className}`}>
      {/* Intense Ambient Backlight Glow */}
      <div className="absolute inset-x-[-40%] inset-y-[-10%] bg-[#B11226]/15 blur-3xl rounded-full scale-y-110 opacity-70 group-hover:opacity-100 group-hover:scale-y-125 transition-all duration-700 z-0" />
      
      {/* Top Chrome Cap */}
      <div className="w-full z-20 relative select-none pointer-events-none transform group-hover:scale-[1.02] transition-transform duration-500">
        <svg viewBox="0 0 120 100" className="w-full h-auto drop-shadow-[0_6px_12px_rgba(0,0,0,0.7)]">
          <defs>
            <linearGradient id="chrome-grad-top" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#121212" />
              <stop offset="10%" stopColor="#555555" />
              <stop offset="25%" stopColor="#E5E5E5" />
              <stop offset="38%" stopColor="#222222" />
              <stop offset="50%" stopColor="#FFFFFF" />
              <stop offset="62%" stopColor="#3F3F3F" />
              <stop offset="78%" stopColor="#D9D9D9" />
              <stop offset="90%" stopColor="#666666" />
              <stop offset="100%" stopColor="#121212" />
            </linearGradient>
            <radialGradient id="chrome-ball-grad" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="20%" stopColor="#D9D9D9" />
              <stop offset="45%" stopColor="#6E6E6E" />
              <stop offset="75%" stopColor="#1F1F1F" />
              <stop offset="100%" stopColor="#0B0B0B" />
            </radialGradient>
          </defs>
          {/* Sphere on top */}
          <circle cx="60" cy="20" r="15" fill="url(#chrome-ball-grad)" />
          {/* Neck collar support */}
          <rect x="50" y="34" width="20" height="6" rx="1.5" fill="url(#chrome-grad-top)" />
          {/* Bell-shaped dome flare */}
          <path d="M 44 40 L 76 40 C 86 40 94 48 94 59 L 94 68 L 26 68 L 26 59 C 26 48 34 40 44 40 Z" fill="url(#chrome-grad-top)" />
          {/* Chrome heavy collar */}
          <rect x="20" y="68" width="80" height="12" rx="3.5" fill="url(#chrome-grad-top)" />
          {/* Lower rubber ring gasket */}
          <rect x="24" y="80" width="72" height="5" rx="1" fill="#080808" />
        </svg>
      </div>

      {/* Glass Cylinder & Rotating Stripes */}
      <div className="w-[60%] -my-2 flex-grow min-h-[140px] sm:min-h-[180px] md:min-h-[220px] lg:min-h-[260px] bg-black/40 border border-white/5 shadow-2xl relative overflow-hidden z-10 rounded-md backdrop-blur-xs">
        {/* Animated Stripes Background */}
        <div className="absolute inset-0 barber-pole-stripes filter brightness-110 saturate-125" />
        
        {/* Inner shadow/vignette for realistic 3D volume */}
        <div className="absolute inset-0 shadow-[inset_0_0_18px_rgba(0,0,0,0.85)] pointer-events-none" />
        
        {/* High-Contrast Cylindrical Reflections Overlay */}
        <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-white/10 to-black/80 pointer-events-none" />
        <div className="absolute top-0 bottom-0 left-[8%] w-[12%] bg-gradient-to-r from-white/35 via-white/5 to-transparent pointer-events-none" />
        <div className="absolute top-0 bottom-0 right-[8%] w-[8%] bg-gradient-to-l from-white/15 to-transparent pointer-events-none" />
      </div>

      {/* Bottom Chrome Cap */}
      <div className="w-full z-20 relative select-none pointer-events-none transform group-hover:scale-[1.02] transition-transform duration-500">
        <svg viewBox="0 0 120 100" className="w-full h-auto drop-shadow-[0_6px_12px_rgba(0,0,0,0.7)]">
          <defs>
            <linearGradient id="chrome-grad-bottom" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#121212" />
              <stop offset="10%" stopColor="#555555" />
              <stop offset="25%" stopColor="#E5E5E5" />
              <stop offset="38%" stopColor="#222222" />
              <stop offset="50%" stopColor="#FFFFFF" />
              <stop offset="62%" stopColor="#3F3F3F" />
              <stop offset="78%" stopColor="#D9D9D9" />
              <stop offset="90%" stopColor="#666666" />
              <stop offset="100%" stopColor="#121212" />
            </linearGradient>
          </defs>
          {/* Upper rubber gasket */}
          <rect x="24" y="12" width="72" height="5" rx="1" fill="#080808" />
          {/* Heavy Chrome Collar */}
          <rect x="20" y="17" width="80" height="12" rx="3.5" fill="url(#chrome-grad-bottom)" />
          {/* Curved Lower Support */}
          <path d="M 26 29 L 94 29 C 94 40 86 48 76 48 L 44 48 C 34 48 26 40 26 29 Z" fill="url(#chrome-grad-bottom)" />
          {/* Bottom Pedestal support */}
          <rect x="44" y="48" width="32" height="14" rx="2" fill="url(#chrome-grad-bottom)" />
          {/* Base bottom block */}
          <rect x="32" y="62" width="56" height="16" rx="4" fill="url(#chrome-grad-bottom)" />
        </svg>
      </div>
    </div>
  );
}
