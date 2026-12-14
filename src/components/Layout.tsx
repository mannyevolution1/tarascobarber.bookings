import React, { useState } from "react";
import { Menu, X, Scissors, ShieldAlert, Sparkles, Terminal } from "lucide-react";
import { Link, useRouter } from "./Router";

interface LayoutProps {
  children: React.ReactNode;
}

export default function Layout({ children }: LayoutProps) {
  const { path, navigate } = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Filter out /admin from public navigation menu items
  const menuItems = [
    { label: "Home", to: "/" },
    { label: "Experience", to: "/experience" },
    { label: "Services", to: "/services" },
    { label: "Service Areas", to: "/areas" },
    { label: "Hours & Policies", to: "/hours" },
    { label: "Contact", to: "/contact" },
  ];

  const handleMobileNav = (to: string) => {
    setMobileMenuOpen(false);
    navigate(to);
  };

  const isAdminView = path === "/admin";

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#050505] selection:bg-[#B11226] selection:text-white">
      
      {/* Header Navigation */}
      <header className="sticky top-0 z-50 bg-[#050505]/95 backdrop-blur-md border-b border-white/5 py-4 px-4 sm:px-6 md:px-8">
        <div className="max-w-7xl mx-auto flex justify-between items-center">
          
          {/* Top-left Navigation Wordmark using Anton */}
          <Link to="/" className="flex flex-col items-start leading-none group select-none">
            <span className="font-anton text-2xl sm:text-3xl text-white uppercase tracking-wider font-bold transition-colors group-hover:text-white/90">
              TARASCO
            </span>
            <span className="font-anton text-[10px] sm:text-xs text-[#B11226] tracking-[0.25em] uppercase font-bold mt-0.5">
              BARBER SHOP
            </span>
          </Link>

          {/* Desktop Navigation Links */}
          <nav className="hidden lg:flex items-center gap-8">
            {menuItems.map((item) => {
              const isActive = path === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`text-xs uppercase tracking-widest font-semibold font-sans transition-all duration-300 relative py-1 hover:text-white ${
                    isActive ? "text-white" : "text-white/50"
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span className="absolute bottom-0 left-0 w-full h-[1.5px] bg-[#B11226]" />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Desktop Call To Action */}
          <div className="hidden lg:flex items-center">
            <Link
              to="/book"
              className="px-6 py-2.5 bg-[#B11226] hover:bg-[#D11A2A] text-white text-xs uppercase tracking-widest font-bold transition-all duration-300 shadow-lg shadow-[#B11226]/5 hover:shadow-[#B11226]/15 hover:-translate-y-0.5 active:translate-y-0"
            >
              Book Now
            </Link>
          </div>

          {/* Mobile Menu Trigger Button (Touch target 44px min) */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden p-3 text-white/80 hover:text-white focus:outline-none flex items-center justify-center min-w-[44px] min-h-[44px]"
            aria-label="Toggle Navigation Menu"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </header>

      {/* Mobile Slide-down Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 top-[69px] z-40 bg-[#050505] flex flex-col justify-between py-12 px-6 lg:hidden animate-fade-in border-t border-white/5">
          <nav className="flex flex-col gap-6">
            {menuItems.map((item, index) => {
              const isActive = path === item.to;
              return (
                <button
                  key={item.to}
                  onClick={() => handleMobileNav(item.to)}
                  className={`text-left text-2xl uppercase font-anton tracking-wider py-2 border-b border-white/5 flex justify-between items-center ${
                    isActive ? "text-[#B11226]" : "text-white"
                  }`}
                >
                  <span>{item.label}</span>
                  <span className="text-xs text-white/30 font-mono">0{index + 1}</span>
                </button>
              );
            })}
          </nav>

          <div className="space-y-6">
            <button
              onClick={() => handleMobileNav("/book")}
              className="w-full py-4.5 bg-[#B11226] hover:bg-[#D11A2A] text-white text-xs uppercase tracking-widest font-bold text-center flex items-center justify-center shadow-lg"
            >
              Book Appointment
            </button>
            <div className="text-center">
              <p className="text-[10px] text-white/30 font-mono uppercase tracking-widest">
                Long Beach • Costa Mesa • Orange County • CA
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Main View Area */}
      <main className="flex-grow">
        {children}
      </main>

      {/* Footer Area */}
      <footer className="bg-[#0B0B0B] border-t border-white/5 py-12 px-4 sm:px-6 md:px-8">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-8">
          
          {/* Brand & Copyright */}
          <div className="flex flex-col items-center md:items-start text-center md:text-left gap-2">
            <div className="flex flex-col items-center md:items-start leading-none select-none">
              <span className="font-anton text-lg text-white uppercase tracking-wider font-bold">
                TARASCO
              </span>
              <span className="font-anton text-[9px] text-[#B11226] tracking-[0.25em] uppercase font-bold mt-0.5">
                BARBER SHOP
              </span>
            </div>
            <p className="text-[10px] text-[#A1A1A1] font-light font-sans mt-2">
              © 2026 Tarasco Barber Shop. All rights reserved. Premium mobile & studio barbering.
            </p>
          </div>

          {/* Bottom Links & Hidden Terminal Entry */}
          <div className="flex flex-col items-center md:items-end gap-3 text-center md:text-right">
            <div className="flex gap-6 text-[10px] uppercase tracking-widest text-[#A1A1A1] font-semibold font-sans">
              <Link to="/" className="hover:text-white transition-colors">Home</Link>
              <Link to="/services" className="hover:text-white transition-colors">Services</Link>
              <Link to="/hours" className="hover:text-white transition-colors">Hours</Link>
              <Link to="/contact" className="hover:text-white transition-colors">Contact</Link>
            </div>

            {/* Subtle, highly discreet admin login portal */}
            <Link 
              to="/admin" 
              className="flex items-center gap-1 text-[9px] uppercase tracking-widest text-white/20 hover:text-[#B11226] font-mono mt-4 transition-colors"
              title="Administrator Secure Portal"
            >
              <Terminal className="w-3 h-3" />
              <span>Secure Access Gateway</span>
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
