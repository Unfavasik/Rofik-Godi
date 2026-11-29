import React, { useEffect, useRef, useState } from 'react';
import {
  Bike,
  Building2,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  CloudUpload,
  EllipsisVertical,
  Eye,
  Image as ImageIcon,
  Info,
  Link2,
  Loader2,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  deleteVehicleModel,
  loadVehicleModels,
  slugifyVehicleModelName,
  updateVehicleModel,
  uploadVehicleModelImage,
  type VehicleCatalogModel,
  type VehicleCatalogType,
} from '../lib/supabaseVehicleCatalog';
import { useUploadProgress } from '../lib/useUploadProgress';
import { UploadProgressBar } from './UploadProgressBar';
import { readSwrCache, writeSwrCache } from '../lib/swrCache';
import { subscribePullToRefresh } from '../lib/pullToRefresh';

type Props = {
  modelId: string;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
};

const MAX_DESCRIPTION_LENGTH = 200;

export function AdminVehicleModelEdit({ modelId, notify }: Props) {
  const navigate = useNavigate();
  const cachedModels = readSwrCache<VehicleCatalogModel[]>('admin:vehicle-models');
  const cachedFound = cachedModels?.find((item) => item.id === modelId) || null;
  const [model, setModel] = useState<VehicleCatalogModel | null>(cachedFound);
  const [brand, setBrand] = useState(cachedFound?.brand || '');
  const [name, setName] = useState(cachedFound?.name || '');
  const [type, setType] = useState<VehicleCatalogType>(cachedFound?.type || 'bike');
  const [slug, setSlug] = useState(cachedFound?.slug || slugifyVehicleModelName(cachedFound?.name || ''));
  const [slugEdited, setSlugEdited] = useState(false);
  const [description, setDescription] = useState(cachedFound?.shortDescription || '');
  const [isActive, setIsActive] = useState(Boolean(cachedFound?.isActive ?? true));
  const [allBrands, setAllBrands] = useState<string[]>(() =>
    cachedModels ? Array.from(new Set(cachedModels.map((item) => item.brand))).sort() : [],
  );
  const [loading, setLoading] = useState(!cachedFound);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [removingImage, setRemovingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imageUploadProgress = useUploadProgress('model image');

  const isDirtyRef = useRef(false);
  isDirtyRef.current = Boolean(
    model &&
      (brand !== model.brand ||
        name !== model.name ||
        type !== model.type ||
        description !== (model.shortDescription || '') ||
        isActive !== Boolean(model.isActive)),
  );

  useEffect(() => {
    let active = true;
    const cached = readSwrCache<VehicleCatalogModel[]>('admin:vehicle-models');
    const cachedMatch = cached?.find((item) => item.id === modelId) || null;
    if (cachedMatch) {
      setModel(cachedMatch);
      setBrand(cachedMatch.brand);
      setName(cachedMatch.name);
      setType(cachedMatch.type);
      setSlug(cachedMatch.slug || slugifyVehicleModelName(cachedMatch.name));
      setDescription(cachedMatch.shortDescription || '');
      setIsActive(Boolean(cachedMatch.isActive));
      if (cached) setAllBrands(Array.from(new Set(cached.map((item) => item.brand))).sort());
      setLoading(false);
    }
    const fetchModel = (preserveDirty = false) =>
      loadVehicleModels({ includeHidden: true }).then(({ data, error }) => {
        if (!active) return;
        if (error) {
          if (!cachedMatch && !preserveDirty) notify(`Could not load model: ${error.message}`, 'error');
        } else {
          writeSwrCache('admin:vehicle-models', data);
          const found = data.find((item) => item.id === modelId) || null;
          setAllBrands(Array.from(new Set(data.map((item) => item.brand))).sort());
          if (!preserveDirty || !isDirtyRef.current) {
            setModel(found);
            setBrand(found?.brand || '');
            setName(found?.name || '');
            setType(found?.type || 'bike');
            setSlug(found?.slug || slugifyVehicleModelName(found?.name || ''));
            setDescription(found?.shortDescription || '');
            setIsActive(Boolean(found?.isActive));
          }
          if (!found && !preserveDirty) notify('Vehicle model not found', 'error');
        }
        setLoading(false);
      }).catch((error: unknown) => {
        if (!active) return;
        if (!cachedMatch && !preserveDirty) notify(error instanceof Error ? error.message : 'Could not load vehicle model', 'error');
        setLoading(false);
      });
    void fetchModel(false);
    const unsubscribePtr = subscribePullToRefresh(() => fetchModel(true));
    return () => {
      active = false;
      unsubscribePtr();
    };
  }, [modelId, notify]);

  const handleNameChange = (value: string) => {
    setName(value);
    if (!slugEdited) setSlug(slugifyVehicleModelName(value));
  };

  const saveChanges = async () => {
    if (!model || !brand.trim() || !name.trim()) {
      notify('Company and model name are required', 'error');
      return;
    }
    setSaving(true);
    try {
      const updated = await updateVehicleModel(model.id, {
        brand: brand.trim(),
        name: name.trim(),
        type,
        isActive,
        slug: slug.trim() || slugifyVehicleModelName(name),
        shortDescription: description,
      });
      setModel(updated);
      setBrand(updated.brand);
      setName(updated.name);
      setType(updated.type);
      setSlug(updated.slug || '');
      setDescription(updated.shortDescription || '');
      setIsActive(Boolean(updated.isActive));
      notify('Vehicle model changes saved', 'success');
      // Mirror the profile-edit flow: save, then return to the model list.
      navigate('/admin/Vehicle');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not save vehicle model', 'error');
    } finally {
      setSaving(false);
    }
  };

  const uploadImage = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !model) return;
    if (file.size > 5 * 1024 * 1024) {
      notify('Choose an image smaller than 5MB', 'error');
      return;
    }
    setUploading(true);
    imageUploadProgress.startUpload(file.name, { baseLabel: 'model image' });
    try {
      const result = await uploadVehicleModelImage(model.id, file);
      imageUploadProgress.finishUpload('Model image uploaded');
      setModel((current) => current ? { ...current, image: result.url } : current);
      notify(`Image saved as WebP (${Math.round(result.bytes / 1024)} KB)`, 'success');
    } catch (error) {
      imageUploadProgress.resetUpload();
      notify(error instanceof Error ? error.message : 'Could not upload model image', 'error');
    } finally {
      setUploading(false);
    }
  };

  const removeImage = async () => {
    if (!model || !model.image) return;
    setRemovingImage(true);
    try {
      await updateVehicleModel(model.id, { image: '' });
      setModel((current) => current ? { ...current, image: '' } : current);
      notify('Model image removed', 'success');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not remove model image', 'error');
    } finally {
      setRemovingImage(false);
    }
  };

  const removeModel = async () => {
    if (!model || !window.confirm(`Delete ${model.brand} ${model.name} from the vehicle catalog?`)) return;
    setDeleting(true);
    try {
      await deleteVehicleModel(model.id);
      notify('Vehicle model deleted', 'success');
      navigate('/admin/Vehicle', { replace: true });
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not delete vehicle model', 'error');
      setDeleting(false);
    }
  };

  if (loading) {
    return <div className="flex min-h-[420px] items-center justify-center rounded-2xl bg-white ring-1 ring-black/[0.05]"><Loader2 className="h-6 w-6 animate-spin text-[#007AFF]" /></div>;
  }

  if (!model) {
    return <div className="mx-auto max-w-2xl rounded-2xl border border-[#FF3B30]/25 bg-[#FF3B30]/10 p-6 text-sm font-semibold text-[#D70015]">This vehicle model could not be found.</div>;
  }

  const displayName = name || model.name;
  const displayBrand = brand || model.brand;

  return (
    <section className="ios-glass-canvas min-h-full w-full max-w-full overflow-x-hidden bg-[#F2F2F7] text-[#1C1C1E]">
      <header className="ios-glass-bar relative isolate overflow-hidden px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3.5 text-[#1C1C1E] sm:px-5">
        <div className="relative z-10 flex items-center gap-2 sm:gap-2.5">
          <button type="button" onClick={() => navigate('/admin/Vehicle')} aria-label="Back to vehicle models" className="-ml-1 inline-flex min-h-9 shrink-0 items-center gap-0.5 rounded-full px-1.5 text-[15px] font-medium text-[#007AFF] transition active:opacity-60">
            <ChevronLeft className="h-5 w-5 stroke-[2.2]" />
            <span>Back</span>
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[17px] font-bold tracking-[-0.015em] text-[#1C1C1E]">Edit Vehicle Model</h1>
            <p className="mt-0.5 truncate text-[11px] text-[#6E6E73]">Update model details, image and status</p>
          </div>
          <details className="relative shrink-0">
            <summary aria-label="More options" className="grid size-9 cursor-pointer list-none place-items-center rounded-full bg-black/[0.05] text-[#1C1C1E] transition hover:bg-black/[0.08] [&::-webkit-details-marker]:hidden">
              <EllipsisVertical className="h-4 w-4" />
            </summary>
            <div className="absolute right-0 top-10 z-30 w-44 max-w-[calc(100vw-2rem)] rounded-2xl bg-white p-1.5 text-[#1C1C1E] ring-1 ring-black/[0.08] shadow-xl">
              <button type="button" onClick={(event) => { event.currentTarget.closest('details')?.removeAttribute('open'); void removeModel(); }} className="flex min-h-9 w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-semibold text-[#FF3B30] hover:bg-[#FF3B30]/10">
                <Trash2 className="h-3.5 w-3.5" />Delete model
              </button>
            </div>
          </details>
        </div>
      </header>

      <div className="relative">
        <div className="relative z-10 mx-auto w-full max-w-[440px] space-y-3 px-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3.5 sm:px-4">
        <section className="rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]" aria-label="Vehicle summary">
          <div className="flex flex-col items-start gap-3 sm:flex-row sm:gap-3">
            <button type="button" onClick={() => fileInputRef.current?.click()} aria-label="Change model image" className="relative h-[72px] w-[96px] shrink-0 overflow-hidden rounded-xl bg-[#F2F2F7] ring-1 ring-black/[0.05]">
              {model.image ? (
                <img src={model.image} alt={`${displayBrand} ${displayName}`} className="h-full w-full object-cover" />
              ) : (
                <span className="grid h-full w-full place-items-center"><ImageIcon className="h-7 w-7 text-[#AEAEB2]" /></span>
              )}
              <span className="absolute bottom-1 right-1 grid size-7 place-items-center rounded-full border-2 border-white bg-[#007AFF] text-white shadow-sm">
                <Camera className="h-3 w-3" />
              </span>
            </button>
            <div className="w-full min-w-0 flex-1">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h2 className="min-w-0 truncate pt-0.5 text-base font-bold leading-tight tracking-tight text-[#1C1C1E]">{displayName}</h2>
                <label className="inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[#007AFF]/10 px-2.5 py-1 text-[11px] font-semibold text-[#007AFF] transition hover:bg-[#007AFF]/15">
                  {uploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Pencil className="h-3 w-3" />}
                  {uploading ? 'Uploading…' : 'Change Image'}
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadImage} disabled={uploading} className="hidden" aria-label="Change vehicle model image" />
                </label>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6E6E73]"><Building2 className="h-3.5 w-3.5 text-[#8E8E93]" />{displayBrand}</span>
                <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${isActive ? 'bg-[#34C759]/12 text-[#248A3D]' : 'bg-[#F2F2F7] text-[#6E6E73]'}`}>
                  <Eye className="h-3 w-3" />{isActive ? 'Visible' : 'Hidden'}
                </span>
              </div>
            </div>
          </div>
        </section>

        <section className="space-y-3 rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center gap-2.5">
            <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#007AFF] text-white"><Pencil className="h-[18px] w-[18px] stroke-[2]" /></span>
            <h3 className="text-[14px] font-bold text-[#1C1C1E]">Model Information</h3>
          </div>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-[#1C1C1E]">Vehicle Type <span className="text-[#FF3B30]">*</span></span>
            <span className="relative block">
              <Bike className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#007AFF]" />
              <select value={type} onChange={(event) => setType(event.target.value as VehicleCatalogType)} className="min-h-10 w-full appearance-none rounded-[12px] bg-[#F2F2F7] py-1.5 pl-9 pr-9 text-base font-medium text-[#1C1C1E] ring-1 ring-black/[0.05] outline-none focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-xs">
                <option value="bike">Bike</option>
                <option value="scooter">Scooty / Scooter</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8E8E93]" />
            </span>
          </label>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <label className="block min-w-0">
              <span className="mb-1 block text-xs font-semibold text-[#1C1C1E]">Company <span className="text-[#FF3B30]">*</span></span>
              <span className="relative block">
                <select value={brand} onChange={(event) => setBrand(event.target.value)} className="min-h-10 w-full appearance-none rounded-[12px] bg-[#F2F2F7] py-1.5 pl-3 pr-8 text-base font-medium text-[#1C1C1E] ring-1 ring-black/[0.05] outline-none focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-xs">
                  {brand && !allBrands.includes(brand) && <option value={brand}>{brand}</option>}
                  {allBrands.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8E8E93]" />
              </span>
            </label>
            <label className="block min-w-0">
              <span className="mb-1 block text-xs font-semibold text-[#1C1C1E]">Model Name <span className="text-[#FF3B30]">*</span></span>
              <input value={name} onChange={(event) => handleNameChange(event.target.value)} required maxLength={120} className="min-h-10 w-full rounded-[12px] bg-[#F2F2F7] px-3 py-1.5 text-base font-medium text-[#1C1C1E] ring-1 ring-black/[0.05] outline-none focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-xs" />
            </label>
          </div>
          <label className="block">
            <span className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#1C1C1E]">Model Slug (URL) <Info className="h-3.5 w-3.5 text-[#8E8E93]" /></span>
            <span className="relative block">
              <Link2 className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8E8E93]" />
              <input value={slug} onChange={(event) => { setSlugEdited(true); setSlug(event.target.value); }} placeholder="model-url-slug" maxLength={140} className="min-h-10 w-full rounded-[12px] bg-[#F2F2F7] py-1.5 pl-9 pr-3 text-base font-medium text-[#1C1C1E] ring-1 ring-black/[0.05] outline-none placeholder:font-normal placeholder:text-[#8E8E93] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-xs" />
            </span>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-[#1C1C1E]">Short Description <span className="font-normal text-[#8E8E93]">(Optional)</span></span>
            <span className="relative block">
              <textarea value={description} onChange={(event) => setDescription(event.target.value.slice(0, MAX_DESCRIPTION_LENGTH))} maxLength={MAX_DESCRIPTION_LENGTH} rows={3} placeholder="Write a short description for this model..." className="w-full resize-none rounded-[12px] bg-[#F2F2F7] px-3 py-2 pb-6 text-base font-normal leading-relaxed text-[#1C1C1E] ring-1 ring-black/[0.05] outline-none placeholder:text-[#8E8E93] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-xs" />
              <span className="pointer-events-none absolute bottom-2 right-3 text-[10.5px] font-medium text-[#8E8E93]">{description.length}/{MAX_DESCRIPTION_LENGTH}</span>
            </span>
          </label>
        </section>

        <section className="space-y-2.5 rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center gap-2.5">
            <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#5856D6] text-white"><ImageIcon className="h-[18px] w-[18px] stroke-[2]" /></span>
            <h3 className="text-[14px] font-bold text-[#1C1C1E]">Model Image</h3>
          </div>
          <p className="text-[11px] font-medium text-[#6E6E73]">Update the model image — any size works, auto-cropped to 800×600 WebP (Max 5MB)</p>
          <div className="flex flex-col items-stretch gap-2.5 rounded-xl border border-dashed border-[#007AFF]/30 bg-[#F2F2F7] p-2.5 sm:flex-row sm:items-center">
            {model.image ? (
              <div className="relative mx-auto aspect-[4/3] w-full max-w-[140px] shrink-0 overflow-hidden rounded-lg bg-white ring-1 ring-black/[0.05] sm:mx-0 sm:h-[72px] sm:w-[96px]">
                <img src={model.image} alt="Current model preview" className="h-full w-full object-cover" />
                <button type="button" onClick={() => void removeImage()} disabled={removingImage} aria-label="Remove model image" className="absolute right-1 top-1 grid size-7 place-items-center rounded-full bg-white text-[#6E6E73] shadow transition hover:text-[#FF3B30] disabled:opacity-50">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <div className="mx-auto grid h-[72px] w-[96px] shrink-0 place-items-center rounded-lg bg-white text-[#AEAEB2] ring-1 ring-black/[0.05] sm:mx-0"><ImageIcon className="h-6 w-6" /></div>
            )}
            <button type="button" onClick={() => fileInputRef.current?.click()} disabled={uploading} className="flex min-h-9 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-center transition hover:opacity-80 disabled:opacity-60">
              {uploading ? <Loader2 className="h-7 w-7 animate-spin text-[#007AFF]" /> : <CloudUpload className="h-7 w-7 text-[#007AFF]" />}
              <span className="text-xs font-semibold text-[#1C1C1E]">{uploading ? 'Uploading…' : 'Replace Image'}</span>
              <span className="text-[10.5px] font-medium text-[#8E8E93]">Tap to upload or choose from gallery</span>
            </button>
          </div>
          <UploadProgressBar state={imageUploadProgress.state} compact />
        </section>

        <section className="space-y-2.5 rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center gap-2.5">
            <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#34C759] text-white"><Eye className="h-[18px] w-[18px] stroke-[2]" /></span>
            <h3 className="text-[14px] font-bold text-[#1C1C1E]">Visibility</h3>
          </div>
          <p className="text-[11px] font-medium text-[#6E6E73]">Control whether this model is visible to users.</p>
          <div className="flex items-center justify-between gap-3 rounded-xl bg-[#F2F2F7] p-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#34C759] text-white"><Eye className="h-[18px] w-[18px] stroke-[2]" /></span>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[#1C1C1E]">Visible to Users</p>
                <p className="mt-0.5 truncate text-[10.5px] font-medium text-[#8E8E93]">Show this model in the public catalog</p>
              </div>
            </div>
            <button type="button" role="switch" aria-checked={isActive} aria-label="Visible to users" onClick={() => setIsActive((value) => !value)} className={`relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors ${isActive ? 'bg-[#34C759]' : 'bg-[#E5E5EA]'}`}>
              <span className={`absolute top-[2px] h-[27px] w-[27px] rounded-full bg-white shadow transition-all ${isActive ? 'left-[22px]' : 'left-[2px]'}`} />
            </button>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2 sm:gap-3">
          <button type="button" onClick={() => void removeModel()} disabled={deleting || saving} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[14px] bg-[#FF3B30]/10 px-3 py-2 text-xs font-semibold text-[#FF3B30] transition hover:bg-[#FF3B30]/15 disabled:opacity-50">
            {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
            {deleting ? 'Deleting…' : 'Delete Model'}
          </button>
          <button type="button" onClick={() => void saveChanges()} disabled={saving || deleting || !brand.trim() || !name.trim()} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[14px] bg-[#007AFF] px-3 py-2 text-xs font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6] active:scale-[0.98] disabled:opacity-50">
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}{saving ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
      </div>
      </div>

      <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadImage} className="hidden" aria-label="Upload vehicle model image" />
    </section>
  );
}
