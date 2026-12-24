import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Ellipsis,
  Eye,
  EyeOff,
  ImagePlus,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import type { Product } from '../types';
import {
  createCategory,
  deleteCategory,
  loadStorefrontCategories,
  slugifyCategoryKey,
  updateCategory,
  uploadCategoryImage,
  type StorefrontCategory,
} from '../lib/supabaseCategories';
import { useUploadProgress } from '../lib/useUploadProgress';
import { UploadProgressBar } from './UploadProgressBar';
import { readSwrCache, writeSwrCache } from '../lib/swrCache';

type Props = {
  products: Product[];
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
};

function isMissingTableError(error: unknown) {
  return Boolean(
    error &&
      typeof error === 'object' &&
      'code' in error &&
      (error as { code?: string }).code === '42P01',
  );
}

export function AdminCategoriesManager({ products, notify }: Props) {
  const [categories, setCategories] = useState<StorefrontCategory[]>(
    () => readSwrCache<StorefrontCategory[]>('admin:categories') ?? [],
  );
  const [loading, setLoading] = useState(
    () => readSwrCache('admin:categories') === undefined,
  );
  const [tableMissing, setTableMissing] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const createImageInputRef = useRef<HTMLInputElement | null>(null);
  const editImageInputRef = useRef<HTMLInputElement | null>(null);
  const createUploadProgress = useUploadProgress('category image');
  const replaceUploadProgress = useUploadProgress('category image');

  const refresh = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    const result = await loadStorefrontCategories({ includeHidden: true });
    if (result.error) {
      const missing = isMissingTableError(result.error);
      setTableMissing(missing);
      if (missing) setCategories([]);
      else notify(`Could not load categories: ${result.error.message}`, 'error');
    } else {
      setTableMissing(false);
      writeSwrCache('admin:categories', result.data);
      setCategories(result.data);
    }
    setLoading(false);
  }, [notify]);

  useEffect(() => {
    void refresh(readSwrCache('admin:categories') !== undefined);
  }, [refresh]);

  const addCategory = async () => {
    const cleanName = name.trim();
    if (!cleanName) return notify('Category name is required', 'error');
    if (imageFile && imageFile.size > 5 * 1024 * 1024) return notify('Choose an image smaller than 5MB', 'error');
    if (imageFile && !['image/jpeg', 'image/png', 'image/webp'].includes(imageFile.type)) return notify('Choose a JPG, PNG or WEBP image', 'error');
    setCreating(true);
    let created: StorefrontCategory | null = null;
    try {
      const sortOrder = categories.length + 1;
      created = await createCategory({ key: slugifyCategoryKey(cleanName), name: cleanName, description, sortOrder });
      const pendingFile = imageFile;
      setName(''); setDescription(''); setImageFile(null);
      if (pendingFile) {
        createUploadProgress.startUpload(pendingFile.name, { baseLabel: 'category image' });
        await uploadCategoryImage(created.id, pendingFile);
        createUploadProgress.finishUpload('Category image uploaded');
      }
      await refresh(true);
      notify('Category added to Supabase', 'success');
    } catch (error) {
      createUploadProgress.resetUpload();
      await refresh(true);
      notify(error instanceof Error ? (created ? `Category added, but image upload failed: ${error.message}` : error.message) : 'Could not add category', 'error');
    } finally {
      setCreating(false);
    }
  };

  const startEdit = (category: StorefrontCategory) => {
    setEditingId(category.id);
    setEditName(category.name);
    setEditDescription(category.description);
  };

  const saveEdit = async (category: StorefrontCategory) => {
    if (!editName.trim()) return notify('Category name is required', 'error');
    setSavingId(category.id);
    try {
      await updateCategory(category.id, { name: editName.trim(), description: editDescription });
      setEditingId(null);
      await refresh(true);
      notify('Category changes saved', 'success');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not save category', 'error');
    } finally {
      setSavingId(null);
    }
  };

  const toggleCategory = async (category: StorefrontCategory) => {
    try {
      await updateCategory(category.id, { isActive: !category.isActive });
      await refresh(true);
      notify(category.isActive ? 'Category hidden from customers' : 'Category visible to customers', 'success');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not update visibility', 'error');
    }
  };

  const replaceImage = async (event: React.ChangeEvent<HTMLInputElement>, category: StorefrontCategory) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return notify('Choose an image smaller than 5MB', 'error');
    setUploadingId(category.id);
    replaceUploadProgress.startUpload(file.name, { baseLabel: 'category image' });
    try {
      const result = await uploadCategoryImage(category.id, file);
      replaceUploadProgress.finishUpload('Category image uploaded');
      await refresh(true);
      notify(`Image saved as WebP (${Math.round(result.bytes / 1024)} KB)`, 'success');
    } catch (error) {
      replaceUploadProgress.resetUpload();
      notify(error instanceof Error ? error.message : 'Could not upload category image', 'error');
    } finally {
      setUploadingId(null);
    }
  };

  const removeCategory = async (category: StorefrontCategory) => {
    const productCount = products.filter((product) => product.category === category.key).length;
    const warning = productCount > 0 ? ` ${productCount} ${productCount === 1 ? 'product uses' : 'products use'} this category and will stay in the catalog.` : '';
    if (!window.confirm(`Delete ${category.name} from the storefront?${warning}`)) return;
    setDeletingId(category.id);
    try {
      await deleteCategory(category.id);
      await refresh(true);
      notify('Category deleted', 'success');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not delete category', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section className="space-y-4">
      <div className="overflow-hidden rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#6E6E73]">
              Catalog structure
            </p>
            <h2 className="mt-0.5 text-[24px] font-bold tracking-[-0.025em] text-[#1C1C1E] sm:text-[28px]">
              Categories
            </h2>
            <p className="mt-1 text-[13px] text-[#6E6E73]">
              Create, organize, and customize storefront product categories and thumbnails.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#F2F2F7] px-3 py-1.5 text-[12px] font-semibold text-[#1C1C1E] tabular-nums">
              {categories.length} {categories.length === 1 ? 'category' : 'categories'}
            </span>
            <button
              type="button"
              onClick={() => void refresh()}
              aria-label="Refresh categories"
              className="grid size-9 place-items-center rounded-full bg-[#F2F2F7] text-[#007AFF] transition hover:bg-[#E5E5EA]"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-[#007AFF]' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {tableMissing && (
        <div className="rounded-2xl bg-[#FF9500]/10 p-3.5 text-xs font-medium leading-relaxed text-[#9A5B00] ring-1 ring-[#FF9500]/25">
          <b className="font-bold">Categories table is not set up yet.</b> Run migration{' '}
          <code className="rounded bg-[#FF9500]/15 px-1.5 py-0.5 font-mono text-[11px]">20261102190000_storefront_categories.sql</code>{' '}
          in the Supabase SQL editor, then reload this page.
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_1fr] lg:items-start">
        <div className="min-w-0 rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
          <div className="mb-3.5 flex items-center gap-2.5">
            <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#007AFF] text-white">
              <Plus className="h-[18px] w-[18px] stroke-[2]" />
            </span>
            <div>
              <h3 className="text-[15px] font-bold leading-tight text-[#1C1C1E]">
                Add a New Category
              </h3>
              <p className="mt-0.5 text-[12px] text-[#6E6E73]">
                Create a storefront category with name and image.
              </p>
            </div>
          </div>
          <div className="space-y-3">
            <label className="block">
              <span className="mb-1 block text-[12px] font-semibold text-[#1C1C1E]">
                Category Name <b className="text-[#FF3B30]">*</b>
              </span>
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Category name"
                maxLength={80}
                className="min-h-10 w-full rounded-xl bg-[#F2F2F7] px-3.5 py-2 text-base font-medium text-[#1C1C1E] outline-none ring-1 ring-black/[0.05] transition placeholder:font-normal placeholder:text-[#8E8E93] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-[13px]"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[12px] font-semibold text-[#1C1C1E]">
                Description <span className="font-normal text-[#8E8E93]">(Optional)</span>
              </span>
              <input
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Short description"
                maxLength={140}
                className="min-h-10 w-full rounded-xl bg-[#F2F2F7] px-3.5 py-2 text-base font-medium text-[#1C1C1E] outline-none ring-1 ring-black/[0.05] transition placeholder:font-normal placeholder:text-[#8E8E93] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-[13px]"
              />
            </label>
            <div>
              <p className="mb-1 text-[12px] font-semibold text-[#1C1C1E]">
                Category Image <span className="font-normal text-[#8E8E93]">(Optional)</span>
              </p>
              <button
                type="button"
                onClick={() => createImageInputRef.current?.click()}
                className="flex min-h-[76px] w-full flex-col items-center justify-center rounded-xl border border-dashed border-[#007AFF]/40 bg-[#007AFF]/[0.04] px-3 py-3 text-center transition hover:border-[#007AFF] hover:bg-[#007AFF]/[0.08]"
              >
                <ImagePlus className="h-5 w-5 text-[#007AFF]" />
                <span className="mt-1 text-[12px] font-semibold text-[#1C1C1E]">
                  {imageFile?.name || 'Tap to upload image'}
                </span>
                <span className="text-[11px] text-[#8E8E93]">
                  JPG, PNG or WEBP (Max 5MB)
                </span>
              </button>
              <input
                ref={createImageInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => {
                  setImageFile(event.target.files?.[0] || null);
                  event.target.value = '';
                }}
                className="hidden"
                aria-label="Choose category image"
              />
              <UploadProgressBar state={createUploadProgress.state} compact className="mt-2" />
            </div>
            <button
              type="button"
              onClick={() => void addCategory()}
              disabled={creating}
              className="group/cta inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-[14px] bg-[#007AFF] py-2.5 text-[14px] font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6] active:scale-[0.98] disabled:cursor-wait disabled:opacity-60"
            >
              {creating ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              {creating ? 'Adding category…' : 'Add Category'}
            </button>
          </div>
        </div>

        <div className="min-w-0">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[13px] font-bold text-[#1C1C1E]">
              Categories{' '}
              <span className="text-[12px] font-medium text-[#8E8E93] tabular-nums">
                ({categories.length} total)
              </span>
            </p>
            <span className="text-[11px] font-medium text-[#8E8E93]">
              Manage visibility, thumbnails &amp; labels
            </span>
          </div>
          {loading ? (
            <div className="space-y-2.5 rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <p className="sr-only">Loading categories…</p>
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="flex items-center gap-3 py-1.5">
                  <div className="skeleton-shimmer h-11 w-14 shrink-0 rounded-xl bg-black/[0.08]" />
                  <div className="flex-1 space-y-1.5">
                    <div className="skeleton-shimmer h-3.5 w-36 rounded-lg bg-black/[0.08]" />
                    <div className="skeleton-shimmer h-3 w-48 rounded-lg bg-[#F2F2F7]" />
                  </div>
                </div>
              ))}
            </div>
          ) : categories.length === 0 ? (
            <div className="rounded-2xl bg-white px-4 py-10 text-center ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <span className="ios-icon-tile mx-auto inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#007AFF] text-white">
                <Tag className="h-[18px] w-[18px] stroke-[2]" />
              </span>
              <p className="mt-3 text-sm font-bold text-[#1C1C1E]">No categories yet</p>
              <p className="mt-1 text-xs text-[#6E6E73]">
                Add your first category with the form on the left.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E5E5EA] overflow-visible rounded-2xl bg-white px-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              {categories.map((category) => {
                const productCount = products.filter((product) => product.category === category.key).length;
                const editing = editingId === category.id;
                return (
                  <div
                    key={category.id}
                    className={`py-3 transition-colors ${category.isActive ? '' : 'opacity-70'}`}
                  >
                    {editing ? (
                      <div className="space-y-2.5">
                        <div className="flex items-center gap-2.5">
                          <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#007AFF] text-white">
                            <Pencil className="h-[18px] w-[18px] stroke-[2]" />
                          </span>
                          <p className="flex-1 text-[13px] font-bold text-[#1C1C1E]">Edit Category</p>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            aria-label="Cancel editing"
                            className="grid size-8 place-items-center rounded-full bg-[#F2F2F7] text-[#6E6E73] hover:bg-[#E5E5EA]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <input
                          value={editName}
                          onChange={(event) => setEditName(event.target.value)}
                          maxLength={80}
                          aria-label="Category name"
                          className="min-h-10 w-full rounded-xl bg-[#F2F2F7] px-3 py-1.5 text-base font-medium text-[#1C1C1E] outline-none ring-1 ring-black/[0.05] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-[13px]"
                        />
                        <input
                          value={editDescription}
                          onChange={(event) => setEditDescription(event.target.value)}
                          maxLength={140}
                          placeholder="Short description (optional)"
                          aria-label="Category description"
                          className="min-h-10 w-full rounded-xl bg-[#F2F2F7] px-3 py-1.5 text-base font-medium text-[#1C1C1E] outline-none ring-1 ring-black/[0.05] placeholder:font-normal placeholder:text-[#8E8E93] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-[13px]"
                        />
                        <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                          <button
                            type="button"
                            onClick={() => editImageInputRef.current?.click()}
                            disabled={uploadingId === category.id}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-[#007AFF]/10 px-3 py-1.5 text-[12px] font-semibold text-[#007AFF] transition hover:bg-[#007AFF]/15 disabled:opacity-60"
                          >
                            {uploadingId === category.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <ImagePlus className="h-3.5 w-3.5" />
                            )}
                            {uploadingId === category.id ? 'Uploading…' : 'Replace Image'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void saveEdit(category)}
                            disabled={savingId === category.id}
                            className="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-[12px] bg-[#007AFF] px-3.5 py-1.5 text-[13px] font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6] active:scale-[0.98] disabled:opacity-60"
                          >
                            {savingId === category.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Check className="h-3.5 w-3.5" />
                            )}
                            {savingId === category.id ? 'Saving…' : 'Save Changes'}
                          </button>
                        </div>
                        {uploadingId === category.id && (
                          <UploadProgressBar state={replaceUploadProgress.state} compact />
                        )}
                        <input
                          ref={editImageInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(event) => void replaceImage(event, category)}
                          className="hidden"
                          aria-label="Replace category image"
                        />
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2.5 sm:gap-3">
                        {category.image ? (
                          <img
                            src={category.image}
                            alt={category.name}
                            className="h-11 w-14 shrink-0 rounded-xl bg-[#F2F2F7] object-cover ring-1 ring-black/[0.05]"
                          />
                        ) : (
                          <div className="flex h-11 w-14 shrink-0 items-center justify-center rounded-xl bg-[#F2F2F7] ring-1 ring-black/[0.05]">
                            <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#007AFF] text-white">
                              <Tag className="h-[18px] w-[18px] stroke-[2]" />
                            </span>
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14px] font-semibold leading-snug text-[#1C1C1E]">
                            {category.name}
                          </p>
                          {category.description && (
                            <p className="mt-0.5 truncate text-[12px] font-normal text-[#6E6E73]">
                              {category.description}
                            </p>
                          )}
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                category.isActive
                                  ? 'bg-[#34C759]/12 text-[#248A3D]'
                                  : 'bg-[#F2F2F7] text-[#8E8E93]'
                              }`}
                            >
                              {category.isActive ? (
                                <Eye className="h-2.5 w-2.5" />
                              ) : (
                                <EyeOff className="h-2.5 w-2.5" />
                              )}
                              {category.isActive ? 'Visible' : 'Hidden'}
                            </span>
                            <span className="inline-flex items-center rounded-full bg-[#F2F2F7] px-2 py-0.5 text-[10px] font-semibold text-[#6E6E73] tabular-nums">
                              {productCount} {productCount === 1 ? 'product' : 'products'}
                            </span>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEdit(category)}
                            aria-label={`Edit ${category.name}`}
                            className="grid size-9 place-items-center rounded-xl bg-[#007AFF]/10 text-[#007AFF] transition hover:bg-[#007AFF]/15"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <details className="relative">
                            <summary
                              aria-label={`More actions for ${category.name}`}
                              className="grid size-9 cursor-pointer list-none place-items-center rounded-xl bg-[#F2F2F7] text-[#6E6E73] transition hover:bg-[#E5E5EA] [&::-webkit-details-marker]:hidden"
                            >
                              <Ellipsis className="h-4 w-4" />
                            </summary>
                            <div className="absolute right-0 top-10 z-20 w-44 max-w-[calc(100vw-2rem)] rounded-2xl bg-white p-1.5 ring-1 ring-black/[0.08] shadow-xl">
                              <button
                                type="button"
                                onClick={(event) => {
                                  event.currentTarget.closest('details')?.removeAttribute('open');
                                  void toggleCategory(category);
                                }}
                                className="flex min-h-9 w-full items-center gap-2 rounded-xl px-3 py-1.5 text-left text-xs font-semibold text-[#1C1C1E] hover:bg-[#F2F2F7]"
                              >
                                {category.isActive ? (
                                  <EyeOff className="h-3.5 w-3.5" />
                                ) : (
                                  <Eye className="h-3.5 w-3.5" />
                                )}
                                {category.isActive ? 'Hide category' : 'Show category'}
                              </button>
                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.currentTarget.closest('details')?.removeAttribute('open');
                                    void removeCategory(category);
                                  }}
                                  disabled={deletingId === category.id}
                                  className="flex min-h-9 w-full items-center gap-2 rounded-xl px-3 py-1.5 text-left text-xs font-semibold text-[#FF3B30] hover:bg-[#FF3B30]/10 disabled:opacity-50"
                                >
                                  {deletingId === category.id ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Trash2 className="h-3.5 w-3.5" />
                                  )}
                                  {deletingId === category.id ? 'Deleting…' : 'Delete category'}
                                </button>
                            </div>
                          </details>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
