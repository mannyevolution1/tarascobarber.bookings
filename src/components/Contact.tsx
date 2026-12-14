import { useBusinessSettings } from "../hooks/useBusinessSettings";
import { motion } from "motion/react";
import { Mail, MapPin, Sparkles, Send, Copy, Check } from "lucide-react";
import { useState } from "react";
import { Link } from "./Router";

export default function Contact() {
  const settings = useBusinessSettings();
  const [copied, setCopied] = useState(false);
  const emailAddress = "christian.larakdp@icloud.com";

  const handleCopyEmail = () => {
    navigator.clipboard.writeText(emailAddress);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="min-h-[calc(100vh-80px)] bg-[#050505] py-16 px-4 md:py-24 flex flex-col justify-center">
      <div className="max-w-4xl mx-auto w-full">
        <div className="grid md:grid-cols-2 gap-12 md:gap-16 items-center">
          {/* Column 1: Info and brand statement */}
          <div>
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="inline-flex items-center gap-2 mb-4 text-[#B11226] text-xs uppercase tracking-[0.25em]"
            >
              <Sparkles className="w-4 h-4 animate-pulse" />
              <span>Get In Touch</span>
            </motion.div>

            {/* Top Navigation Wordmark styled as heading */}
            <h2 className="font-anton text-5xl sm:text-6xl text-white uppercase tracking-wide leading-none mb-1">
              TARASCO
            </h2>
            <div className="font-anton text-xl text-[#B11226] tracking-[0.25em] uppercase mb-6">
              BARBER SHOP
            </div>

            <p className="text-[#A1A1A1] text-sm sm:text-base font-light leading-relaxed mb-8">
              Premium Barbering. Personalized Service. <br />
              Have questions, custom inquiries, or travel coordination requests? Reach out anytime. I am dedicated to elite craftsmanship and service quality.
            </p>

            <Link
              to="/book"
              className="inline-block px-8 py-4 bg-[#B11226] hover:bg-[#D11A2A] text-white font-semibold text-xs uppercase tracking-widest transition-all duration-300 shadow-xl shadow-[#B11226]/10"
            >
              Book Appointment
            </Link>
          </div>

          {/* Column 2: Specific Contacts */}
          <div className="space-y-6">
            {/* Contact Card: Email */}
            <div className="bg-[#0B0B0B] border border-white/5 p-6 hover:border-white/10 transition-colors">
              <div className="flex justify-between items-start mb-6">
                <div className="p-3 bg-[#111111] border border-white/5 text-[#B11226]">
                  <Mail className="w-5 h-5" />
                </div>
                <button
                  onClick={handleCopyEmail}
                  className="p-2 hover:bg-white/5 text-white/40 hover:text-white transition-colors"
                  title="Copy email to clipboard"
                >
                  {copied ? (
                    <Check className="w-4 h-4 text-green-500" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              </div>

              <span className="block text-[10px] uppercase tracking-widest text-[#A1A1A1] font-mono mb-1">
                Direct Email
              </span>
              <a
                href={`mailto:${emailAddress}`}
                className="text-base sm:text-lg font-bold text-white hover:text-[#B11226] transition-colors break-all"
              >
                {emailAddress}
              </a>
            </div>

            {/* Contact Card: Service Areas */}
            <div className="bg-[#0B0B0B] border border-white/5 p-6">
              <div className="p-3 bg-[#111111] border border-white/5 text-[#B11226] w-fit mb-6">
                <MapPin className="w-5 h-5" />
              </div>

              <span className="block text-[10px] uppercase tracking-widest text-[#A1A1A1] font-mono mb-1">
                Core Service Locations
              </span>
              <p className="text-sm text-white/90 font-light leading-relaxed">
                {settings.weekdayStudioLocation} (Mon–Fri Studio), {settings.weekendStudioLocation} (Sat–Sun Studio). Mobile visits in {settings.mobileServiceAreas.join(", ")}.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
