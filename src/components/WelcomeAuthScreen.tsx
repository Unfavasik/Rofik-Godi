import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Shield, Truck, Star, Phone, Mail, User, ChevronRight } from 'lucide-react';

interface WelcomeAuthScreenProps {
  onContinueGoogle: () => void;
  onContinuePhone: () => void;
  onContinueEmail: () => void;
  onContinueGuest: () => void;
  onOpenTerms?: () => void;
  onOpenPrivacy?: () => void;
}

export const WelcomeAuthScreen: React.FC<WelcomeAuthScreenProps> = ({
  onContinueGoogle,
  onContinuePhone,
  onContinueEmail,
  onContinueGuest,
  onOpenTerms,
  onOpenPrivacy,
}) => {
  const [activeSlide, setActiveSlide] = useState(0);

  const showcaseSlides = [
    {
      image:
        'https://lh3.googleusercontent.com/aida-public/AB6AXuDb5u48v7PwFdzn4_BDUM6odmmk6dQ6EEFTBHcMU2Vvqmj-mj8_HCSFiKFjFHFE28XP0BEf29q0dNjhDNJWeg1YF6PXBX_ZDE4cNO5vnZNt8sXT1Gg1clWlo0JhPzMC6b8SW0xe55pAzGblTlmIYLFNO42qMW1tZll0FORMuLzrSyCzfeKOTsViJYDp698zO-5g-hSJWj67NhZWKkiMtBiEXY3ANGfMGU7GBpKmeFflSdXYihz2Tf9g',
      title: 'Diamond Quilted Rexine',
    },
    {
      image:
        'https://lh3.googleusercontent.com/aida-public/AB6AXuAXb-sDFoKe1hr9HZ8QJS-_Y5MZ1Vskn9GUIw74w5kxFEuO81OX2Th9U7J6vhCVUbMO8NeRulf7EghBpWwi6Uatj7ddzbViVQp2nUm085zPoLKcg4PntDCTe4HR7WVT_0GkQEbniLuknwt-Mjid1ejdW48pt2W1od3QWLE8inEBJzqRf534dmczQPBref_y-l3kgLfK7YxZvv1PwkaC8jDn5nehOFP2ilvgTCOdvFgFatyqcBXNjqa6',
      title: '3D Airflow Mesh Pad',
    },
    {
      image:
        'https://images.unsplash.com/photo-1558981403-c5f9899a28bc?auto=format&fit=crop&w=600&q=80',
      title: 'Toto Heavy-Duty Cushion',
    },
  ];

  return (
    <div className="min-h-screen w-full bg-[#F2F2F7] flex flex-col justify-between p-5 max-w-[440px] mx-auto select-none font-sans text-[#1C1C1E] antialiased animate-fade-in">
      {/* Top Header Row with Skip Button */}
      <div className="flex justify-end items-center pt-2">
        <button
          onClick={onContinueGuest}
          className="text-[15px] font-normal text-[#007AFF] hover:opacity-75 px-3 py-1 rounded-full transition-all active:scale-95"
        >
          Skip
        </button>
      </div>

      {/* Main Hero Header */}
      <div className="space-y-1.5 mt-2">
        <h1 className="text-[28px] sm:text-[32px] font-bold text-[#1C1C1E] tracking-[-0.025em] leading-[1.12]">
          Welcome to <br />
          <span className="text-[#007AFF]">Rofik Godi</span> Centre
        </h1>
        <p className="text-[14px] text-[#6E6E73] font-normal leading-relaxed">
          Premium seat covers for bike, toto and more.
        </p>

        {/* 3 Value Proposition Badges */}
        <div className="grid grid-cols-3 gap-2.5 pt-3">
          <div className="bg-white ring-1 ring-black/[0.05] rounded-2xl p-3 flex flex-col items-center text-center shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="ios-icon-tile w-8 h-8 rounded-[8px] bg-[#007AFF] flex items-center justify-center text-white mb-1.5">
              <Shield className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
            </div>
            <span className="text-[12px] font-semibold text-[#1C1C1E] leading-none">Durable</span>
            <span className="text-[10.5px] text-[#6E6E73] mt-0.5">Quality</span>
          </div>

          <div className="bg-white ring-1 ring-black/[0.05] rounded-2xl p-3 flex flex-col items-center text-center shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="ios-icon-tile w-8 h-8 rounded-[8px] bg-[#34C759] flex items-center justify-center text-white mb-1.5">
              <Truck className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
            </div>
            <span className="text-[12px] font-semibold text-[#1C1C1E] leading-none">Local</span>
            <span className="text-[10.5px] text-[#6E6E73] mt-0.5">Service</span>
          </div>

          <div className="bg-white ring-1 ring-black/[0.05] rounded-2xl p-3 flex flex-col items-center text-center shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="ios-icon-tile w-8 h-8 rounded-[8px] bg-[#FF9500] flex items-center justify-center text-white mb-1.5">
              <Star className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
            </div>
            <span className="text-[12px] font-semibold text-[#1C1C1E] leading-none">Trusted</span>
            <span className="text-[10.5px] text-[#6E6E73] mt-0.5">Store</span>
          </div>
        </div>
      </div>

      {/* Center Showcase Visual */}
      <div className="py-2 flex flex-col items-center">
        <motion.div
          key={activeSlide}
          initial={{ opacity: 0.8, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.3 }}
          className="relative w-full max-w-[280px] aspect-[1.3/1] flex items-center justify-center"
        >
          <div className="absolute inset-0 bg-white ring-1 ring-black/[0.05] rounded-[32px] scale-95 shadow-[0_2px_10px_rgba(0,0,0,0.04)]" />
          <img
            src={showcaseSlides[activeSlide].image}
            alt={showcaseSlides[activeSlide].title}
            className="w-[82%] h-auto object-contain drop-shadow-[0_12px_18px_rgba(0,0,0,0.12)] z-10 transition-transform duration-500 hover:scale-105"
          />
        </motion.div>

        {/* Carousel Pagination Dots */}
        <div className="flex items-center space-x-1.5 mt-3">
          {showcaseSlides.map((_, idx) => (
            <button
              key={idx}
              onClick={() => setActiveSlide(idx)}
              aria-label={`Slide ${idx + 1}`}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                activeSlide === idx ? 'w-5 bg-[#007AFF]' : 'w-1.5 bg-[#C7C7CC]'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Auth Action Buttons */}
      <div className="space-y-2.5 pb-2">
        <button
          onClick={onContinueGoogle}
          className="w-full h-12 bg-[#007AFF] hover:bg-[#0066D6] active:scale-[0.98] text-white rounded-[14px] flex items-center justify-center space-x-3 shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition-all font-semibold text-[15px]"
        >
          <div className="w-6 h-6 rounded-full bg-white flex items-center justify-center flex-shrink-0">
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
              />
            </svg>
          </div>
          <span>Continue with Google</span>
        </button>

        <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] divide-y divide-[#E5E5EA]">
          <button
            onClick={onContinuePhone}
            className="flex min-h-[50px] w-full items-center justify-between px-4 py-2.5 text-left transition-colors hover:bg-[#FAFAFC] active:bg-[#F2F2F7]"
          >
            <div className="flex items-center gap-3">
              <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#007AFF] text-white">
                <Phone className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
              </span>
              <span className="text-[15px] font-semibold text-[#1C1C1E]">Continue with Phone</span>
            </div>
            <ChevronRight className="h-4 w-4 text-[#C7C7CC]" aria-hidden="true" />
          </button>

          <button
            onClick={onContinueEmail}
            className="flex min-h-[50px] w-full items-center justify-between px-4 py-2.5 text-left transition-colors hover:bg-[#FAFAFC] active:bg-[#F2F2F7]"
          >
            <div className="flex items-center gap-3">
              <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#5856D6] text-white">
                <Mail className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
              </span>
              <span className="text-[15px] font-semibold text-[#1C1C1E]">Continue with Email</span>
            </div>
            <ChevronRight className="h-4 w-4 text-[#C7C7CC]" aria-hidden="true" />
          </button>

          <button
            onClick={onContinueGuest}
            className="flex min-h-[50px] w-full items-center justify-between px-4 py-2.5 text-left transition-colors hover:bg-[#FAFAFC] active:bg-[#F2F2F7]"
          >
            <div className="flex items-center gap-3">
              <span className="ios-icon-tile h-8 w-8 rounded-[8px] bg-[#8E8E93] text-white">
                <User className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
              </span>
              <span className="text-[15px] font-semibold text-[#007AFF]">Continue as Guest</span>
            </div>
            <ChevronRight className="h-4 w-4 text-[#C7C7CC]" aria-hidden="true" />
          </button>
        </div>

        <p className="text-[11.5px] text-center text-[#8E8E93] pt-1 leading-normal">
          By continuing, you agree to our{' '}
          <button
            onClick={onOpenTerms}
            className="text-[#007AFF] hover:underline font-medium"
          >
            Terms &amp; Conditions
          </button>{' '}
          and{' '}
          <button
            onClick={onOpenPrivacy}
            className="text-[#007AFF] hover:underline font-medium"
          >
            Privacy Policy
          </button>
        </p>
      </div>
    </div>
  );
};
