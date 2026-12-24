import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Scissors, Layers, ShoppingBag, Bike, CarFront, Type, Palette, Sparkles } from 'lucide-react';
import { VEHICLE_BRANDS } from '../data/products';
import { formatInr } from '../lib/i18n';
import { Product } from '../types';

interface CustomSeatBuilderProps {
  isOpen: boolean;
  onClose: () => void;
  onAddCustomSeatToCart: (customProduct: Product, color: { name: string; hex: string }, stitch: string, thickness: { label: string; extraPrice: number }, embroidery: string) => void;
}

export const CustomSeatBuilder: React.FC<CustomSeatBuilderProps> = ({
  isOpen,
  onClose,
  onAddCustomSeatToCart,
}) => {
  const [vehicleType, setVehicleType] = useState<'bike' | 'scooter' | 'toto'>('bike');
  const [brand, setBrand] = useState('Hero');
  const [model, setModel] = useState('Splendor Plus');
  const [foamDensity, setFoamDensity] = useState<'standard' | 'high_density' | 'gel_infused'>('high_density');
  const [material, setMaterial] = useState<'rexine' | 'carbon' | 'mesh' | 'leatherette'>('carbon');
  const [stitchPattern] = useState<'diamond' | 'ribbed' | 'racing' | 'plain'>('diamond');
  const [pipingColor, setPipingColor] = useState<{ name: string; hex: string }>({ name: 'Crimson Red', hex: '#D9232D' });
  const [embroideryText, setEmbroideryText] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Calculate dynamic price
  let basePrice = vehicleType === 'toto' ? 1499 : 899;
  if (foamDensity === 'high_density') basePrice += 150;
  if (foamDensity === 'gel_infused') basePrice += 350;
  if (material === 'carbon') basePrice += 120;
  if (material === 'mesh') basePrice += 80;
  if (material === 'leatherette') basePrice += 100;
  if (embroideryText.trim()) basePrice += 150;

  const availableBrands = VEHICLE_BRANDS[vehicleType] || [];
  const availableModels = availableBrands.find((b) => b.brand === brand)?.models || [];

  const handleCreateOrder = () => {
    const customProduct: Product = {
      id: `custom-seat-${Date.now()}`,
      title: `Custom Handcrafted ${brand} ${model || vehicleType.toUpperCase()} Godi`,
      slug: `custom-${vehicleType}-${Date.now()}`,
      category: vehicleType === 'toto' ? 'toto' : 'bike',
      categoryLabel: 'Custom Workshop Craft',
      price: basePrice,
      originalPrice: basePrice + 350,
      rating: 5.0,
      reviewCount: 1,
      image: 'https://lh3.googleusercontent.com/aida-public/AB6AXuDAjFNhnvx67fMNCi-wjG2VkzCG3eepkjtic7Nj24eji8Rrrv0Rhnq4KFU9wJHdrwp7784pw1GNs5VE2iGlugNVQrtIGk6nwTTvowkjY8kHDM2zCE8YTqybFSfNuN2izIuwMxn4TtVGcqv_KUOPTwarQZiJ2iyHkDx3puw-I78co_S8s6ediLq7o6imwneOjXgAJewkt8GehwmI63owlK3TU42a6TYoxu5FsZF_ndPdymgD2dZEzyG4',
      description: `Bespoke tailored seat with ${foamDensity.replace('_', ' ')} cushioning, ${material} finish, and ${stitchPattern} stitching.`,
      features: [
        `Custom contoured to ${brand} ${model}`,
        `${foamDensity.toUpperCase().replace('_', ' ')} anti-fatigue padding`,
        `Reinforced ${pipingColor.name} piping border`,
        embroideryText.trim() ? `Computerized embroidery: "${embroideryText}"` : 'Clean seamless finish',
      ],
      inStock: true,
      materials: [material, foamDensity],
      colors: [{ name: pipingColor.name, hex: pipingColor.hex, bgClass: 'bg-slate-900' }],
      stitchPatterns: [stitchPattern],
      compatibility: [`${brand} ${model}`],
      thicknessOptions: [{ label: foamDensity, extraPrice: 0 }],
    };

    onAddCustomSeatToCart(
      customProduct,
      pipingColor,
      stitchPattern,
      { label: foamDensity, extraPrice: 0 },
      embroideryText.trim()
    );
    onClose();
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/45 backdrop-blur-xs"
        />

        {/* Modal Sheet */}
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="custom-seat-builder-title"
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ type: 'spring', stiffness: 260, damping: 26 }}
          className="relative w-full max-w-full sm:max-w-[440px] h-full sm:h-auto sm:max-h-[92dvh] rounded-none sm:rounded-[28px] bg-[#F2F2F7] shadow-2xl ring-1 ring-black/[0.08] flex flex-col z-10 overflow-hidden overflow-x-hidden text-[#1C1C1E]"
        >
          {/* Apple iOS Frosted Top Bar */}
          <div className="ios-glass-bar relative isolate flex shrink-0 justify-between items-center gap-2.5 overflow-hidden border-b border-black/[0.08] px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 text-[#1C1C1E]">
            <div className="relative z-10 flex min-w-0 items-center gap-2.5">
              <div className="ios-icon-tile inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#007AFF] text-white shadow-xs">
                <Scissors className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h3 id="custom-seat-builder-title" className="text-[15px] font-bold tracking-[-0.015em] leading-tight truncate text-[#1C1C1E]">
                  Custom Seat &amp; Godi Studio
                </h3>
                <p className="text-[11px] text-[#6E6E73] truncate">Tailored by master craftsmen at Rofik Godi</p>
              </div>
            </div>
            <button
              onClick={onClose}
              aria-label="Close custom seat studio"
              className="ios-glass-pill relative z-10 h-9 w-9 shrink-0 rounded-full text-[#1C1C1E] hover:bg-white flex items-center justify-center transition-colors cursor-pointer active:scale-95"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Form Options Body */}
          <div className="relative min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto no-scrollbar bg-[#F2F2F7] text-[#1C1C1E]">
            <div className="relative z-10 px-4 pt-4 pb-5 space-y-4">
              {/* Step 1: Vehicle selection */}
              <div className="rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                <div className="flex items-center gap-2.5 mb-3">
                  <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#007AFF] text-white">
                    <Bike className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
                  </span>
                  <label className="text-[13px] font-bold text-[#1C1C1E]">
                    1. Select vehicle
                  </label>
                </div>
                <div className="grid grid-cols-3 gap-1.5 mb-2.5">
                  {(['bike', 'scooter', 'toto'] as const).map((t) => {
                    const VehicleIcon = t === 'toto' ? CarFront : Bike;
                    const label = t === 'bike' ? 'Bike' : t === 'scooter' ? 'Scooty' : 'Toto';
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => {
                          setVehicleType(t);
                          const bList = VEHICLE_BRANDS[t] || [];
                          if (bList.length > 0) {
                            setBrand(bList[0].brand);
                            setModel(bList[0].models[0] || '');
                          }
                        }}
                        className={`min-h-9.5 py-1.5 px-2 rounded-xl text-[11.5px] font-semibold border transition-colors inline-flex items-center justify-center gap-1.5 ${
                          vehicleType === t
                            ? 'border-[#007AFF] bg-[#007AFF] text-white shadow-xs'
                            : 'border-[#E5E5EA] bg-[#F2F2F7] text-[#1C1C1E] hover:bg-[#E5E5EA]/70'
                        }`}
                      >
                        <VehicleIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <select
                    value={brand}
                    onChange={(e) => {
                      setBrand(e.target.value);
                      const bObj = availableBrands.find((b) => b.brand === e.target.value);
                      if (bObj && bObj.models.length > 0) setModel(bObj.models[0]);
                    }}
                    className="min-h-10 min-w-0 w-full bg-[#F2F2F7] border border-[#E5E5EA] rounded-xl px-3 py-1.5 text-base sm:text-xs font-semibold text-[#1C1C1E] focus:bg-white focus:outline-none focus:border-[#007AFF]"
                  >
                    {availableBrands.map((b) => (
                      <option key={b.brand} value={b.brand}>
                        {b.brand}
                      </option>
                    ))}
                  </select>

                  <select
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    className="min-h-10 min-w-0 w-full bg-[#F2F2F7] border border-[#E5E5EA] rounded-xl px-3 py-1.5 text-base sm:text-xs font-semibold text-[#1C1C1E] focus:bg-white focus:outline-none focus:border-[#007AFF]"
                  >
                    {availableModels.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Step 2: Foam Density */}
              <div className="rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                <div className="flex items-center gap-2.5 mb-2.5">
                  <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#5856D6] text-white">
                    <Layers className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
                  </span>
                  <label className="text-[13px] font-bold text-[#1C1C1E]">
                    2. Foam cushioning core
                  </label>
                </div>
                <div className="overflow-hidden rounded-xl border border-[#E5E5EA] divide-y divide-[#E5E5EA]">
                  {[
                    { id: 'standard', title: 'Standard PU Foam (10mm)', desc: 'Daily short city commutes', price: 'Included' },
                    { id: 'high_density', title: 'High Density 32D Cushion (18mm)', desc: 'Pothole proof & tailbone support', price: '+₹150' },
                    { id: 'gel_infused', title: 'Touring Gel Matrix Core (25mm)', desc: 'Long highway & touring comfort', price: '+₹350' },
                  ].map((f) => {
                    const isSel = foamDensity === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setFoamDensity(f.id as 'standard' | 'high_density' | 'gel_infused')}
                        className={`w-full p-2.5 text-left flex items-center justify-between gap-2 transition-colors ${
                          isSel
                            ? 'bg-[#007AFF]/[0.08] text-[#1C1C1E]'
                            : 'bg-white text-[#6E6E73] hover:bg-[#F2F2F7]/65'
                        }`}
                      >
                        <div>
                          <div className="text-[12.5px] font-semibold text-[#1C1C1E]">{f.title}</div>
                          <div className="text-[11px] text-[#6E6E73]">{f.desc}</div>
                        </div>
                        <span className={`text-[11.5px] font-semibold shrink-0 tabular-nums ${isSel ? 'text-[#007AFF]' : 'text-[#6E6E73]'}`}>{f.price}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 3: Material Texture */}
              <div className="rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                <div className="flex items-center gap-2.5 mb-2.5">
                  <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#30B0C7] text-white">
                    <Sparkles className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
                  </span>
                  <label className="text-[13px] font-bold text-[#1C1C1E]">
                    3. Outer material finish
                  </label>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {[
                    { id: 'rexine', label: 'Classic Rexine', extra: 'Included' },
                    { id: 'carbon', label: 'Carbon Fiber Weave', extra: '+₹120' },
                    { id: 'mesh', label: '3D Air Mesh Layer', extra: '+₹80' },
                    { id: 'leatherette', label: 'Matte Nappa Leatherette', extra: '+₹100' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMaterial(m.id as 'rexine' | 'carbon' | 'mesh' | 'leatherette')}
                      className={`min-h-11 min-w-0 p-2.5 rounded-xl border text-[12px] font-semibold text-left flex flex-col justify-between transition-colors ${
                        material === m.id
                          ? 'border-[#007AFF] bg-[#007AFF]/[0.08] text-[#007AFF]'
                          : 'border-[#E5E5EA] bg-[#F2F2F7]/65 text-[#1C1C1E] hover:bg-white'
                      }`}
                    >
                      <span>{m.label}</span>
                      <span className="text-[10.5px] text-[#6E6E73] font-medium tabular-nums">{m.extra}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Step 4: Stitching & Piping Color */}
              <div className="rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                <div className="flex items-center gap-2.5 mb-2.5">
                  <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#AF52DE] text-white">
                    <Palette className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
                  </span>
                  <label className="text-[13px] font-bold text-[#1C1C1E]">
                    4. Piping border color
                  </label>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { name: 'Crimson Red', hex: '#D9232D' },
                    { name: 'Stealth Black', hex: '#111827' },
                    { name: 'Royal Blue', hex: '#2563EB' },
                    { name: 'Golden Yellow', hex: '#EAB308' },
                    { name: 'Silver White', hex: '#E5E7EB' },
                    { name: 'Tan Brown', hex: '#8C5A3C' },
                  ].map((col) => {
                    const isSel = pipingColor.name === col.name;
                    return (
                      <button
                        key={col.name}
                        type="button"
                        onClick={() => setPipingColor(col)}
                        className={`min-h-9 flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11.5px] font-semibold transition-colors ${
                          isSel ? 'border-[#007AFF] bg-[#007AFF]/[0.08] text-[#007AFF]' : 'border-[#E5E5EA] bg-white text-[#1C1C1E] hover:bg-[#F2F2F7]'
                        }`}
                      >
                        <span className="w-2.5 h-2.5 rounded-full border border-black/15" style={{ backgroundColor: col.hex }} />
                        <span>{col.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 5: Custom Name Embroidery */}
              <div className="rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-2.5">
                    <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#FF9500] text-white">
                      <Type className="h-[18px] w-[18px]" strokeWidth={2} />
                    </span>
                    <span className="text-[13px] font-bold text-[#1C1C1E]">
                      5. Name or number embroidery
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-[#6E6E73] tabular-nums">+₹150</span>
                </div>
                <p className="text-[11px] text-[#6E6E73] mb-2">
                  Machine-stitched on the rear side of your custom seat.
                </p>
                <input
                  type="text"
                  aria-label="Name or number embroidery"
                  maxLength={14}
                  value={embroideryText}
                  onChange={(e) => setEmbroideryText(e.target.value.toUpperCase())}
                  placeholder="Optional e.g. RIDER 07"
                  className="min-h-10 w-full bg-[#F2F2F7] text-[#1C1C1E] text-base sm:text-[13px] font-bold tracking-widest uppercase rounded-xl px-3 py-1.5 border border-[#E5E5EA] placeholder:text-[#8E8E93] focus:bg-white focus:outline-none focus:border-[#007AFF]"
                />
              </div>
            </div>
          </div>

          {/* Bottom Total & Order Button */}
          <div className="ios-glass-bar shrink-0 z-20 p-3.5 pb-[max(0.85rem,env(safe-area-inset-bottom))] border-t border-black/[0.08] flex items-center justify-between gap-3">
            <div className="shrink-0">
              <span className="text-[10.5px] text-[#6E6E73] font-semibold block">Estimated total</span>
              <div className="text-lg sm:text-xl font-bold text-[#1C1C1E] whitespace-nowrap tabular-nums">{formatInr(basePrice)}</div>
            </div>

            <motion.button
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={handleCreateOrder}
              className="banner-cta-shine group/cta min-h-11 min-w-0 flex-1 py-2.5 px-3.5 bg-[#007AFF] hover:bg-[#0066D6] text-white rounded-xl text-[13px] font-semibold shadow-[0_8px_20px_-6px_rgba(0,122,255,0.48)] flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
            >
              <ShoppingBag className="w-4 h-4 shrink-0 transition-transform duration-200 group-hover/cta:translate-x-0.5" />
              <span className="truncate">Add Custom Godi to Cart</span>
            </motion.button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
