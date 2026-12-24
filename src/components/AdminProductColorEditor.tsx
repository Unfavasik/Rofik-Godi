import React, { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Loader2, Plus, Trash2, Upload, Wand2, X } from 'lucide-react';
import type { Product } from '../types';
import { autofillProductDetailsFromImage } from '../lib/productImageAutofill';
import {
  getColorBgClass,
  getColorNameFromHex,
  isValidProductColorValue,
  toColorPickerValue,
} from '../lib/productColors';
import { BottomSheet } from './BottomSheet';
import { DEFAULT_INSTALLATION } from '../lib/productColors';
import { useUploadProgress } from '../lib/useUploadProgress';
import { UploadProgressBar } from './UploadProgressBar';

type ProductColor = Product['colors'][number];
type LocalColor = ProductColor & { nameTouched?: boolean };
export type ProductDetailDefaults = {
  subtitle: string;
  features: string[];
  compatibility: string[];
  materials: string[];
  stitchPatterns: string[];
  packageIncludes: string[];
  installation: string;
};
type Props = {
  colors: Product['colors'];
  onChange: (colors: Product['colors']) => void;
  onUploadFiles?: (files: File[]) => Promise<string[]>;
  productDefaults: ProductDetailDefaults;
  notify: (message: string) => void;
};
const listValue = (value: string) =>
  value
    .split('\n')
    .map((item) => item.trim())
    .filter(Boolean);
const listText = (value?: string[]) => (value || []).join('\n');

export const AdminProductColorEditor: React.FC<Props> = ({
  colors,
  onChange,
  onUploadFiles,
  productDefaults,
  notify,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploadingIndex, setUploadingIndex] = useState<number | null>(null);
  const [autoFillIndex, setAutoFillIndex] = useState<number | null>(null);
  const [urlDrafts, setUrlDrafts] = useState<Record<number, string>>({});
  const [detailsIndex, setDetailsIndex] = useState<number | null>(null);
  const [copyFrom, setCopyFrom] = useState('');
  const uploadProgress = useUploadProgress('images');
  const coverColorIndex = colors.findIndex((color) => (color.images || []).some(Boolean));
  const getLocal = (color: ProductColor): LocalColor => {
    const local = color as LocalColor;
    if (local.nameTouched !== undefined) return local;
    const autoName = getColorNameFromHex(color.hex);
    return { ...local, nameTouched: Boolean(color.name.trim() && color.name.trim() !== autoName) };
  };
  const updateColor = (index: number, patch: Partial<LocalColor>) =>
    onChange(
      colors.map((color, colorIndex) =>
        colorIndex === index ? ({ ...color, ...patch } as ProductColor) : color,
      ),
    );
  const updateImages = (index: number, images: string[]) =>
    updateColor(index, { images: images.filter(Boolean) });
  const setColorPrimary = (colorIndex: number, imageIndex: number) => {
    const images = colors[colorIndex]?.images || [];
    if (imageIndex <= 0 || imageIndex >= images.length) return;
    updateImages(colorIndex, [
      images[imageIndex],
      ...images.filter((_, index) => index !== imageIndex),
    ]);
  };
  const changeHex = (index: number, hex: string) => {
    const color = getLocal(colors[index]);
    updateColor(index, {
      hex,
      bgClass: getColorBgClass(hex),
      ...(color.nameTouched ? {} : { name: getColorNameFromHex(hex) }),
    });
  };
  const openFilePicker = (index: number) => {
    fileRef.current?.setAttribute('data-color-index', String(index));
    fileRef.current?.click();
  };
  const uploadFiles = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const index = Number(event.currentTarget.getAttribute('data-color-index'));
    const files = Array.from(event.currentTarget.files || []);
    event.currentTarget.value = '';
    if (!Number.isInteger(index) || !files.length || !onUploadFiles) return;
    setUploadingIndex(index);
    uploadProgress.startUpload(files[0].name, {
      totalCount: files.length,
      baseLabel: files.length === 1 ? 'image' : 'images',
    });
    try {
      const urls = await onUploadFiles(files);
      updateImages(index, [...(colors[index]?.images || []), ...urls]);
      uploadProgress.finishUpload(files.length === 1 ? 'Image uploaded' : 'Images uploaded');
    } catch (error) {
      uploadProgress.resetUpload();
      notify(error instanceof Error ? error.message : 'Image upload failed.');
    } finally {
      setUploadingIndex(null);
    }
  };
  const addUrl = (index: number) => {
    const value = (urlDrafts[index] || '').trim();
    if (!value) return;
    try {
      const parsed = new URL(value);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        notify('Enter an http:// or https:// image URL.');
        return;
      }
    } catch {
      notify('Enter a valid image URL.');
      return;
    }
    updateImages(index, [...(colors[index]?.images || []), value]);
    setUrlDrafts((current) => ({ ...current, [index]: '' }));
  };
  const activeColor = detailsIndex === null ? null : colors[detailsIndex];
  const summary = (color: ProductColor) =>
    `${color.features?.length || 0} features · ${color.compatibility?.length || 0} vehicles · ${color.materials?.length || 0} materials · ${color.stitchPatterns?.length || 0} stitches · ${color.packageIncludes?.length || 0} in package · ${color.stock == null ? 'stock not tracked' : `${color.stock} in stock`}`;
  const saveDetails = (patch: Partial<ProductColor>) => {
    if (detailsIndex !== null) updateColor(detailsIndex, patch);
    setDetailsIndex(null);
  };
  const autoFillDetails = async (index: number) => {
    const imageUrl = colors[index]?.images?.[0];
    if (!imageUrl) {
      notify('Upload a colour image first.');
      return;
    }
    setAutoFillIndex(index);
    try {
      const details = await autofillProductDetailsFromImage(imageUrl);
      updateColor(index, {
        subtitle: details.subtitle,
        features: details.features,
        materials: details.materials,
        stitchPatterns: details.stitch_patterns,
        packageIncludes: ['1 Seat Cover'],
        installation: 'Easy (DIY)',
      });
      notify('AI details added. Please check them before saving.');
    } catch (error) {
      notify(
        `Could not auto-fill details: ${error instanceof Error ? error.message : 'Please try again.'}`,
      );
    } finally {
      setAutoFillIndex(null);
    }
  };
  const copyDetails = () => {
    if (detailsIndex === null || !copyFrom) return;
    const source = colors[Number(copyFrom)];
    if (!source) return;
    saveDetails({
      subtitle: source.subtitle,
      features: source.features ? [...source.features] : undefined,
      compatibility: source.compatibility ? [...source.compatibility] : undefined,
      materials: source.materials ? [...source.materials] : undefined,
      stitchPatterns: source.stitchPatterns ? [...source.stitchPatterns] : undefined,
      packageIncludes: source.packageIncludes ? [...source.packageIncludes] : undefined,
      installation: source.installation,
    });
    setCopyFrom('');
  };
  return (
    <section
      aria-label="Product color options"
      className="rounded-2xl bg-[#F2F2F7] p-3.5 ring-1 ring-black/[0.05]"
    >
      <div className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-2.5">
        <div className="min-w-0">
          <h3 className="text-[13px] font-bold text-[#1C1C1E]">Product color options</h3>
          <p className="mt-0.5 max-w-xl text-[11px] leading-relaxed text-[#6E6E73]">
            Each colour holds its own photos. The first image of a colour is its main image, and the
            first colour with photos also becomes the product cover. Colours without photos reuse
            that default gallery.
          </p>
        </div>
        <button
          type="button"
          disabled={autoFillIndex !== null}
          onClick={() => {
            const hex = '#D9232D';
            // New colours carry no detail overrides, so they inherit the
            // product-level defaults until this colour edits its own values.
            onChange([
              ...colors,
              {
                name: getColorNameFromHex(hex),
                hex,
                bgClass: getColorBgClass(hex),
                images: [],
              },
            ]);
          }}
          className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[12px] font-semibold text-[#007AFF] ring-1 ring-black/[0.06] transition hover:bg-[#E5E5EA]/60"
        >
          <Plus className="h-3.5 w-3.5" />
          Add color
        </button>
      </div>
      <input
        ref={fileRef}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(event) => {
          void uploadFiles(event);
        }}
      />
      <div className="mt-3 space-y-2.5">
        {colors.map((color, index) => {
          const validColor = isValidProductColorValue(color.hex);
          const images = color.images || [];
          return (
            <div
              // A stable key is critical: keying by color.name remounts the card
              // on every keystroke and dismisses the mobile keyboard mid-edit.
              key={index}
              className="rounded-2xl bg-white p-3 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8E8E93]">
                  Color {index + 1}
                </p>
                {colors.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      updateColor(index, { showOnHome: color.showOnHome === false })
                    }
                    disabled={autoFillIndex !== null || uploadingIndex !== null}
                    aria-pressed={color.showOnHome !== false}
                    title={
                      color.showOnHome === false
                        ? 'Hidden from home page. Tap to show this colour as its own card on Home.'
                        : 'Shown on the home page as its own card. Tap to hide it.'
                    }
                    className={`inline-flex min-h-7 shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-semibold ring-1 transition ${
                      color.showOnHome === false
                        ? 'bg-[#F2F2F7] text-[#8E8E93] ring-black/[0.06] hover:text-[#1C1C1E]'
                        : 'bg-[#34C759]/12 text-[#248A3D] ring-[#34C759]/30 hover:bg-[#34C759]/20'
                    }`}
                  >
                    {color.showOnHome === false ? (
                      <EyeOff className="h-3 w-3" />
                    ) : (
                      <Eye className="h-3 w-3" />
                    )}
                    {color.showOnHome === false ? 'Hidden from home' : 'Show on home page'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onChange(colors.filter((_, colorIndex) => colorIndex !== index))}
                  disabled={colors.length <= 1 || autoFillIndex !== null || uploadingIndex !== null}
                  aria-label={`Remove color ${color.name || index + 1}`}
                  className="rounded-lg p-1.5 text-[#8E8E93] transition hover:bg-[#FF3B30]/10 hover:text-[#FF3B30] disabled:opacity-30"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_88px_auto] sm:items-end">
                <label className="min-w-0">
                  <span className="mb-1 block text-[11px] font-semibold text-[#6E6E73]">
                    Display name
                  </span>
                  <input
                    value={color.name}
                    onChange={(event) =>
                      updateColor(index, { name: event.target.value, nameTouched: true })
                    }
                    placeholder="Crimson Red"
                    aria-label={`Color name ${index + 1}`}
                    className="min-h-9 w-full rounded-xl bg-[#F2F2F7] px-3 py-1.5 text-base font-medium text-[#1C1C1E] ring-1 ring-black/[0.05] outline-none focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-xs"
                  />
                </label>
                <label className="min-w-0">
                  <span className="mb-1 block text-[11px] font-semibold text-[#6E6E73]">
                    Hex code or CSS color name
                  </span>
                  <input
                    value={color.hex}
                    onChange={(event) => changeHex(index, event.target.value)}
                    placeholder="#D9232D or navy"
                    aria-label={`Color code or CSS name ${index + 1}`}
                    aria-invalid={!validColor}
                    className="min-h-9 w-full rounded-xl bg-[#F2F2F7] px-3 py-1.5 text-base font-medium text-[#1C1C1E] ring-1 ring-black/[0.05] outline-none focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-xs"
                  />
                </label>
                <label className="min-w-0">
                  <span className="mb-1 block text-[11px] font-semibold text-[#6E6E73]">
                    Stock
                  </span>
                  <input
                    type="number"
                    min="0"
                    value={color.stock ?? ''}
                    onChange={(event) =>
                      updateColor(index, {
                        stock:
                          event.target.value === ''
                            ? null
                            : Math.max(0, Number(event.target.value)),
                      })
                    }
                    placeholder="Not tracked"
                    aria-label={`Stock for color ${index + 1}`}
                    className="min-h-9 w-full rounded-xl bg-[#F2F2F7] px-3 py-1.5 text-base font-medium text-[#1C1C1E] ring-1 ring-black/[0.05] outline-none focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-xs"
                  />
                </label>
                <label className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-xl ring-1 ring-black/10">
                  <input
                    type="color"
                    value={toColorPickerValue(color.hex)}
                    onChange={(event) => changeHex(index, event.target.value)}
                    aria-label={`Choose color ${index + 1}`}
                    className="h-12 w-12"
                  />
                </label>
              </div>
              {!validColor && (
                <p role="alert" className="mt-1 text-[11px] font-semibold text-[#FF3B30]">
                  Enter a valid color.
                </p>
              )}
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E5EA] pt-2.5">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-[#1C1C1E]">Colour details</p>
                  <p className="break-words text-[10.5px] text-[#8E8E93]">
                    {color.subtitle || 'No subtitle'} · {summary(color)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCopyFrom('');
                    setDetailsIndex(index);
                  }}
                  className="min-h-8 shrink-0 rounded-lg bg-[#007AFF] px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#0066D6]"
                >
                  Edit details
                </button>
              </div>
              <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => openFilePicker(index)}
                  disabled={!onUploadFiles || uploadingIndex !== null}
                  className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl bg-[#F2F2F7] px-3 py-1.5 text-xs font-semibold text-[#1C1C1E] ring-1 ring-black/[0.06] transition hover:bg-[#E5E5EA]"
                >
                  {uploadingIndex === index ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#007AFF]" />
                  ) : (
                    <Upload className="h-3.5 w-3.5 text-[#007AFF]" />
                  )}
                  Upload images
                </button>
                <div className="flex min-w-0 flex-1 gap-1.5">
                  <input
                    value={urlDrafts[index] || ''}
                    onChange={(event) =>
                      setUrlDrafts((current) => ({ ...current, [index]: event.target.value }))
                    }
                    placeholder="Paste image URL"
                    className="min-h-9 min-w-0 flex-1 rounded-xl bg-[#F2F2F7] px-3 py-1.5 text-base ring-1 ring-black/[0.05] outline-none focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => addUrl(index)}
                    aria-label="Add image URL"
                    className="grid min-h-9 min-w-9 shrink-0 place-items-center rounded-xl bg-[#007AFF] px-2 text-white transition hover:bg-[#0066D6]"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>
              {uploadingIndex === index && (
                <UploadProgressBar state={uploadProgress.state} compact className="mt-2" />
              )}
              <div className="mt-2.5">
                <button
                  type="button"
                  onClick={() => void autoFillDetails(index)}
                  disabled={!images.length || autoFillIndex !== null || uploadingIndex !== null}
                  className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-[#F2F2F7] px-3 py-1.5 text-[11px] font-semibold text-[#1C1C1E] ring-1 ring-black/[0.05] transition-colors hover:bg-[#E5E5EA] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {autoFillIndex === index ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#5856D6]" />
                  ) : (
                    <Wand2 className="h-3.5 w-3.5 text-[#5856D6]" />
                  )}
                  {autoFillIndex === index ? 'Analyzing image…' : 'Auto-fill details from image'}
                </button>
                <p className="mt-1 text-[10px] leading-relaxed text-[#8E8E93]">
                  AI-generated, please check before saving.
                </p>
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#E5E5EA] pt-2.5">
                <div className="flex items-center gap-2">
                  <p className="text-[11px] font-bold text-[#1C1C1E]">Photos · {images.length}</p>
                  {coverColorIndex === index && (
                    <span className="rounded-full bg-[#34C759]/12 px-2 py-0.5 text-[9.5px] font-semibold text-[#248A3D]">
                      Product cover
                    </span>
                  )}
                </div>
                {images.length > 0 && (
                  <span className="text-[10px] text-[#8E8E93]">First image = main</span>
                )}
              </div>
              {images.length === 0 && (
                <p className="mt-1.5 rounded-xl bg-[#F2F2F7] px-2.5 py-2 text-[10.5px] leading-relaxed text-[#6E6E73]">
                  {coverColorIndex === index
                    ? 'No photos yet. Upload one to make this the product cover.'
                    : `Customers see the default gallery from ${coverColorIndex >= 0 ? colors[coverColorIndex]?.name : 'the first colour with photos'}.`}
                </p>
              )}
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {images.map((image, imageIndex) => (
                  <div
                    key={`${image}-${imageIndex}`}
                    className="overflow-hidden rounded-xl bg-[#F2F2F7] ring-1 ring-black/[0.06]"
                  >
                    <div className="relative aspect-square">
                      <img
                        src={image}
                        alt={`${color.name} ${imageIndex + 1}`}
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateImages(
                            index,
                            images.filter((_, itemIndex) => itemIndex !== imageIndex),
                          )
                        }
                        aria-label={`Remove ${color.name} image ${imageIndex + 1}`}
                        className="absolute right-1.5 top-1.5 grid h-8 w-8 place-items-center rounded-full bg-black/65 text-white backdrop-blur-sm"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {imageIndex === 0 ? (
                      <div className="bg-[#007AFF] px-1 py-1.5 text-center text-[9px] font-semibold text-white">
                        Colour main
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setColorPrimary(index, imageIndex)}
                        className="w-full bg-white px-1 py-1.5 text-[9px] font-semibold text-[#007AFF] hover:bg-[#007AFF]/5"
                      >
                        Set as main
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <BottomSheet
        open={activeColor !== null}
        title="Edit colour details"
        onClose={() => setDetailsIndex(null)}
      >
        <ColorDetailsForm
          color={activeColor || { name: '', hex: '', bgClass: '' }}
          colors={colors}
          productDefaults={productDefaults}
          copyFrom={copyFrom}
          setCopyFrom={setCopyFrom}
          onCopy={copyDetails}
          onSave={saveDetails}
          onCancel={() => setDetailsIndex(null)}
        />
      </BottomSheet>
    </section>
  );
};

const ColorDetailsForm: React.FC<{
  color: Product['colors'][number];
  colors: Product['colors'];
  productDefaults: ProductDetailDefaults;
  copyFrom: string;
  setCopyFrom: (value: string) => void;
  onCopy: () => void;
  onSave: (patch: Partial<Product['colors'][number]>) => void;
  onCancel: () => void;
}> = ({ color, colors, productDefaults, copyFrom, setCopyFrom, onCopy, onSave, onCancel }) => {
  const [subtitle, setSubtitle] = useState(color.subtitle || '');
  const [features, setFeatures] = useState(listText(color.features));
  const [compatibility, setCompatibility] = useState(listText(color.compatibility));
  const [materials, setMaterials] = useState(listText(color.materials));
  const [stitchPatterns, setStitchPatterns] = useState(listText(color.stitchPatterns));
  const [packageIncludes, setPackageIncludes] = useState(listText(color.packageIncludes));
  const [installation, setInstallation] = useState(color.installation || '');
  useEffect(() => {
    setSubtitle(color.subtitle || '');
    setFeatures(listText(color.features));
    setCompatibility(listText(color.compatibility));
    setMaterials(listText(color.materials));
    setStitchPatterns(listText(color.stitchPatterns));
    setPackageIncludes(listText(color.packageIncludes));
    setInstallation(color.installation || '');
  }, [color]);
  // An empty field means "inherit from the product", so the saved colour only
  // carries the values this colour actually overrides.
  const ownList = (value: string) => (listValue(value).length ? listValue(value) : undefined);
  const listFields = [
    ['Features', features, setFeatures, productDefaults.features],
    ['Suitable For (vehicle models)', compatibility, setCompatibility, productDefaults.compatibility],
    ['Materials', materials, setMaterials, productDefaults.materials],
    ['Stitch patterns', stitchPatterns, setStitchPatterns, productDefaults.stitchPatterns],
    ['Package Includes', packageIncludes, setPackageIncludes, productDefaults.packageIncludes],
  ] as const;
  return (
    <div className="space-y-3">
      <p className="text-[12px] leading-relaxed text-[#6E6E73]">
        Empty fields use the product default. Fill a field to give this colour its own value.
      </p>
      <label className="block text-[12px] font-semibold text-[#1C1C1E]">
        Copy details from another colour
        <select
          value={copyFrom}
          onChange={(event) => setCopyFrom(event.target.value)}
          className="mt-1 min-h-10 w-full rounded-xl bg-[#F2F2F7] px-3 py-1.5 text-base font-medium text-[#1C1C1E] ring-1 ring-black/[0.05] outline-none focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-xs"
        >
          <option value="">Choose colour</option>
          {colors.map(
            (item, index) =>
              item !== color && (
                <option key={index} value={index}>
                  {item.name || `Colour ${index + 1}`}
                </option>
              ),
          )}
        </select>
      </label>
      <button
        type="button"
        onClick={onCopy}
        disabled={!copyFrom}
        className="min-h-9 rounded-xl bg-[#007AFF]/10 px-3 py-1.5 text-xs font-semibold text-[#007AFF] disabled:opacity-40 sm:text-[11px]"
      >
        Apply copied details
      </button>
      <label className="block text-[12px] font-semibold text-[#1C1C1E]">
        Short subtitle
        <input
          value={subtitle}
          onChange={(event) => setSubtitle(event.target.value)}
          className="mt-1 min-h-10 w-full rounded-xl bg-[#F2F2F7] px-3 py-1.5 text-base font-medium text-[#1C1C1E] ring-1 ring-black/[0.05] outline-none focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-xs"
          placeholder={productDefaults.subtitle || 'Product default subtitle'}
        />
      </label>
      {listFields.map(([label, value, setter, fallback]) => (
        <label key={label} className="block text-[12px] font-semibold text-[#1C1C1E]">
          {label}
          <textarea
            rows={3}
            value={value}
            onChange={(event) => setter(event.target.value)}
            className="mt-1 w-full rounded-xl bg-[#F2F2F7] px-3 py-2 text-base font-medium text-[#1C1C1E] ring-1 ring-black/[0.05] outline-none focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-xs"
            placeholder={fallback.length ? fallback.join('\n') : 'One per line'}
          />
        </label>
      ))}
      <label className="block text-[12px] font-semibold text-[#1C1C1E]">
        Installation
        <input
          value={installation}
          onChange={(event) => setInstallation(event.target.value)}
          className="mt-1 min-h-10 w-full rounded-xl bg-[#F2F2F7] px-3 py-1.5 text-base font-medium text-[#1C1C1E] ring-1 ring-black/[0.05] outline-none focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-xs"
          placeholder={productDefaults.installation || DEFAULT_INSTALLATION}
        />
      </label>
      <div className="flex justify-end gap-2 pt-2">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-10 rounded-[12px] bg-white px-4 py-1.5 text-xs font-semibold text-[#1C1C1E] ring-1 ring-black/[0.08]"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() =>
            onSave({
              subtitle: subtitle.trim() || undefined,
              features: ownList(features),
              compatibility: ownList(compatibility),
              materials: ownList(materials),
              stitchPatterns: ownList(stitchPatterns),
              packageIncludes: ownList(packageIncludes),
              installation: installation.trim() || undefined,
            })
          }
          className="min-h-10 rounded-[12px] bg-[#007AFF] px-4 py-2 text-[13px] font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6] active:scale-[0.98]"
        >
          Save details
        </button>
      </div>
    </div>
  );
};
