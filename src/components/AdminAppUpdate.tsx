import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileArchive,
  Loader2,
  RefreshCw,
  Rocket,
  ShieldAlert,
  Smartphone,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {
  extractApkMetadata,
  formatApkBytes,
  validateApkFile,
  validateReleaseDraft,
  type ParsedApkMetadata,
} from '../lib/apkManifest';
import {
  announceRelease,
  fetchLatestRelease,
  publishRelease,
  uploadApk,
  uploadApkIcon,
  type ApkUploadProgress,
  type AppRelease,
} from '../lib/supabaseAppRelease';
import { sanitizeUrl } from '../lib/security';

type UploadStage = 'idle' | 'validating' | 'uploading' | 'publishing' | 'done';

const formatUpdatedAt = (value?: string) => {
  if (!value) return 'Just now';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return 'Recently updated';
  return parsed.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
};

/** Admin panel section: upload a new APK, auto-read its manifest, track upload processing, and publish to Android users. */
export const AdminAppUpdate = ({ notify }: { notify: (message: string) => void }) => {
  const [current, setCurrent] = useState<AppRelease | null>(null);
  const [loadingLive, setLoadingLive] = useState(true);
  const [liveError, setLiveError] = useState<string | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [readingMetadata, setReadingMetadata] = useState(false);
  const [parseProgress, setParseProgress] = useState(0);
  const [metadata, setMetadata] = useState<ParsedApkMetadata | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [manualOverride, setManualOverride] = useState(false);

  const [versionName, setVersionName] = useState('');
  const [versionCode, setVersionCode] = useState('');
  const [notes, setNotes] = useState('');
  const [force, setForce] = useState(false);
  const [push, setPush] = useState(true);

  const [uploadStage, setUploadStage] = useState<UploadStage>('idle');
  const [uploadProgress, setUploadProgress] = useState<ApkUploadProgress>({
    loaded: 0,
    total: 0,
    percent: 0,
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadLiveRelease = useCallback(async (showToast = false) => {
    setLoadingLive(true);
    setLiveError(null);
    try {
      const latest = await fetchLatestRelease();
      setCurrent(latest);
      if (showToast) {
        notify(latest ? `Live version synced: ${latest.versionName} (code ${latest.versionCode})` : 'No live release published yet');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not load current release';
      setLiveError(message);
    } finally {
      setLoadingLive(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadLiveRelease(false);
  }, [loadLiveRelease]);

  const clearSelectedFile = () => {
    setFile(null);
    setMetadata(null);
    setParseError(null);
    setParseProgress(0);
    setManualOverride(false);
    setVersionName('');
    setVersionCode('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleApkSelection = async (selectedFile: File | undefined) => {
    if (!selectedFile) return;

    const basicError = validateApkFile(selectedFile);
    if (basicError) {
      setFile(null);
      setMetadata(null);
      setParseError(basicError);
      setVersionName('');
      setVersionCode('');
      notify(basicError);
      return;
    }

    setFile(selectedFile);
    setMetadata(null);
    setParseError(null);
    setManualOverride(false);
    setReadingMetadata(true);
    setParseProgress(28);

    const progressTimer = window.setInterval(() => {
      setParseProgress((prev) => (prev < 86 ? Math.min(86, prev + 18) : prev));
    }, 90);

    try {
      setParseProgress(54);
      const parsed = await extractApkMetadata(selectedFile);
      window.clearInterval(progressTimer);
      setParseProgress(100);
      setMetadata(parsed);
      setVersionName(parsed.versionName);
      setVersionCode(String(parsed.versionCode));
      notify(`Detected APK v${parsed.versionName} (code ${parsed.versionCode})`);
    } catch (error) {
      window.clearInterval(progressTimer);
      setParseProgress(0);
      setMetadata(null);
      setManualOverride(true);
      setVersionName('');
      setVersionCode('');
      const message =
        error instanceof Error
          ? error.message
          : 'Could not read AndroidManifest.xml from this APK';
      setParseError(message);
      notify(`Could not auto-read APK version: ${message}`);
    } finally {
      setReadingMetadata(false);
    }
  };

  const liveVersionCode = current?.versionCode ?? 0;
  const validation = useMemo(
    () =>
      validateReleaseDraft({
        file,
        versionName,
        versionCode,
        liveVersionCode,
      }),
    [file, versionName, versionCode, liveVersionCode],
  );

  const busy = uploadStage === 'validating' || uploadStage === 'uploading' || uploadStage === 'publishing';
  const parsedNotes = useMemo(
    () => notes.split('\n').map((line) => line.trim()).filter(Boolean),
    [notes],
  );

  const publish = async () => {
    if (!file || !validation.valid || busy || loadingLive || liveError) return;
    setUploadStage('validating');
    setUploadProgress({ loaded: 0, total: file.size, percent: 6 });

    try {
      setUploadStage('uploading');
      const apkUrl = await uploadApk(file, versionName.trim(), (progress) => {
        // Scale storage transfer across 10% -> 90% so publishing occupies 90% -> 100%
        const scaledPercent = Math.max(10, Math.min(90, Math.round(10 + progress.percent * 0.8)));
        setUploadProgress({
          loaded: progress.loaded,
          total: progress.total || file.size,
          percent: scaledPercent,
        });
      });

      setUploadStage('publishing');
      setUploadProgress({ loaded: file.size, total: file.size, percent: 94 });

      // Store the APK's own launcher icon so the update card shows the real
      // app icon; failure is non-fatal and keeps the previous card icon.
      await uploadApkIcon(file, versionName.trim());

      const release = {
        versionCode: validation.codeNumber,
        versionName: versionName.trim(),
        minVersionCode: force ? validation.codeNumber : 0,
        apkUrl,
        title: 'New update available',
        notes: parsedNotes,
      };
      let cleanupError: string | null = null;
      await publishRelease(release, {
        onCleanupWarning: (warning) => {
          cleanupError = warning;
        },
      });

      setUploadProgress({ loaded: file.size, total: file.size, percent: 100 });
      setUploadStage('done');
      setCurrent({ ...release, updatedAt: new Date().toISOString() });
      clearSelectedFile();
      setNotes('');
      setForce(false);
      let message = cleanupError
        ? `Update published, but old APK cleanup failed: ${cleanupError}`
        : 'Update published. Installed apps will show it on next open.';
      if (push) {
        try {
          const sent = await announceRelease({ versionName: release.versionName, notes: release.notes });
          message = cleanupError
            ? `Update published and notification sent to ${sent} user(s) (old APK cleanup warning: ${cleanupError}).`
            : `Update published and notification sent to ${sent} user(s).`;
        } catch (pushError) {
          message = `Update published, but the notification failed: ${pushError instanceof Error ? pushError.message : 'unknown error'}`;
        }
      }
      notify(message);

      window.setTimeout(() => {
        setUploadStage('idle');
      }, 2400);
    } catch (error) {
      setUploadStage('idle');
      notify(error instanceof Error ? error.message : 'Could not publish the update');
    }
  };

  const safeLiveApkUrl = current ? sanitizeUrl(current.apkUrl, { allowRelative: false }) : null;
  const copyLiveLink = async () => {
    if (!safeLiveApkUrl) return;
    try {
      await navigator.clipboard.writeText(safeLiveApkUrl);
      notify('APK download link copied');
    } catch {
      notify('Could not copy link to clipboard');
    }
  };

  const fieldsLocked = Boolean(file && metadata && !manualOverride);
  const previewVersion = versionName.trim() || current?.versionName || '1.1.59';
  const previewNotes = parsedNotes.length
    ? parsedNotes
    : ['Faster catalog loading', 'Improved order & notification updates'];

  return (
    <section className="space-y-5">
      {/* Page Intro Header */}
      <div className="rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <p className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#6E6E73]">
              Android distribution
            </p>
            <h2 className="mt-0.5 text-[24px] font-bold tracking-[-0.025em] text-[#1C1C1E] sm:text-[28px]">
              App Update Manager
            </h2>
            <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-[#6E6E73]">
              Drop a signed APK to auto-fill version metadata, monitor upload progress, and ship an over-the-air update prompt to installed Android devices.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadLiveRelease(true)}
            disabled={loadingLive || busy}
            className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 self-start rounded-full bg-[#007AFF]/10 px-4 py-2 text-[13px] font-semibold text-[#007AFF] transition hover:bg-[#007AFF]/15 disabled:opacity-50 sm:self-auto whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingLive ? 'animate-spin' : ''}`} />
            Refresh live status
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* Primary Column: Release Composer & Upload Pipeline */}
        <div className="rounded-2xl bg-white p-5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] lg:col-span-7">
          <div className="flex items-center justify-between gap-3 border-b border-[#E5E5EA] pb-3.5">
            <div className="flex items-center gap-3">
              <span className="ios-icon-tile inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#007AFF] text-white">
                <Rocket className="h-[18px] w-[18px] stroke-[2]" />
              </span>
              <div>
                <h3 className="text-[16px] font-bold text-[#1C1C1E]">
                  Publish new Android update
                </h3>
                <p className="text-[12px] text-[#6E6E73]">
                  Version name and code populate automatically when an APK is chosen.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-3.5 space-y-3.5">
            {/* Interactive APK Dropzone */}
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="admin-apk-file-input"
                  className="text-xs font-semibold text-[#1C1C1E]"
                >
                  APK file (max 50 MB)
                </label>
                {file && !busy && (
                  <button
                    type="button"
                    onClick={clearSelectedFile}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF3B30] transition hover:opacity-80"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear file
                  </button>
                )}
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!busy) setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  if (busy) return;
                  const dropped = e.dataTransfer.files?.[0];
                  void handleApkSelection(dropped);
                }}
                className={`relative rounded-2xl border-2 border-dashed transition-colors ${
                  dragActive
                    ? 'border-[#007AFF] bg-[#007AFF]/10'
                    : file
                      ? 'border-[#E5E5EA] bg-[#F2F2F7]/70'
                      : 'border-[#007AFF]/35 bg-[#007AFF]/[0.03] hover:border-[#007AFF] hover:bg-[#007AFF]/[0.06]'
                }`}
              >
                <input
                  ref={fileInputRef}
                  id="admin-apk-file-input"
                  type="file"
                  accept=".apk,application/vnd.android.package-archive"
                  disabled={busy}
                  onChange={(e) => void handleApkSelection(e.target.files?.[0])}
                  className="sr-only"
                />

                {!file && !readingMetadata ? (
                  <label
                    htmlFor="admin-apk-file-input"
                    className="flex cursor-pointer flex-col items-center justify-center px-4 py-5 text-center"
                  >
                    <span className="ios-icon-tile inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#007AFF] text-white">
                      <UploadCloud className="h-[18px] w-[18px] stroke-[2]" />
                    </span>
                    <span className="mt-2.5 text-[14px] font-semibold text-[#1C1C1E]">
                      Drop your signed APK here, or click to browse
                    </span>
                    <span className="mt-0.5 text-[12px] text-[#6E6E73]">
                      .apk archive up to 50 MB · Auto-reads AndroidManifest.xml
                    </span>
                    <span className="mt-3 inline-flex min-h-10 items-center justify-center gap-2 rounded-[14px] bg-[#007AFF] px-4 py-2 text-[13px] font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6]">
                      <UploadCloud className="h-[18px] w-[18px] stroke-[2]" />
                      <span>Choose APK file</span>
                    </span>
                  </label>
                ) : (
                  <div className="p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="ios-icon-tile inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#007AFF] text-white">
                          {readingMetadata ? (
                            <Loader2 className="h-[18px] w-[18px] animate-spin stroke-[2]" />
                          ) : (
                            <FileArchive className="h-[18px] w-[18px] stroke-[2]" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-[14px] font-semibold text-[#1C1C1E]" title={file?.name}>
                            {file?.name || 'Inspecting APK…'}
                          </p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[12px] text-[#6E6E73] tabular-nums">
                            <span>{formatApkBytes(file?.size ?? 0)}</span>
                            {metadata?.packageName && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono text-[11px] text-[#6E6E73]">{metadata.packageName}</span>
                              </>
                            )}
                            {metadata?.targetSdkVersion && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>SDK {metadata.minSdkVersion ?? '?'}–{metadata.targetSdkVersion}</span>
                              </>
                            )}
                          </p>
                        </div>
                      </div>

                      <label
                        htmlFor="admin-apk-file-input"
                        className={`inline-flex min-h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-white px-4 py-2 text-[12px] font-semibold text-[#007AFF] ring-1 ring-black/[0.08] transition hover:bg-[#F2F2F7] whitespace-nowrap ${
                          busy ? 'pointer-events-none opacity-50' : ''
                        }`}
                      >
                        Replace APK
                      </label>
                    </div>

                    {/* Manifest Extraction Processing Bar */}
                    {readingMetadata && (
                      <div className="mt-3 border-t border-[#E5E5EA] pt-3" role="status" aria-live="polite">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-[#6E6E73]">
                          <span>Reading AndroidManifest.xml &amp; extracting version…</span>
                          <span className="font-mono tabular-nums">{parseProgress}%</span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E5EA]">
                          <div
                            className="h-full rounded-full bg-[#007AFF] transition-[width] duration-150 ease-out"
                            style={{ width: `${parseProgress}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Manifest Extracted Feedback */}
                    {!readingMetadata && metadata && (
                      <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#E5E5EA] pt-2.5 text-xs font-semibold text-[#1E7E34]">
                        <span className="flex items-center gap-1.5">
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#34C759]" />
                          Manifest verified · Auto-filled v{metadata.versionName} (code {metadata.versionCode})
                        </span>
                      </div>
                    )}

                    {!readingMetadata && parseError && (
                      <div className="mt-3 flex items-start gap-2 border-t border-[#E5E5EA] pt-2.5 text-xs font-medium text-[#B25E00]">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF9500]" />
                        <span>{parseError}. Enter version name and code manually below.</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Version Name & Version Code Inputs */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="apk-version-name" className="text-xs font-semibold text-[#1C1C1E]">
                    Version name
                  </label>
                  {metadata && (
                    <button
                      type="button"
                      onClick={() => setManualOverride((prev) => !prev)}
                      className="text-[11px] font-semibold text-[#007AFF] underline-offset-2 hover:underline"
                    >
                      {manualOverride ? 'Lock to APK' : 'Edit manually'}
                    </button>
                  )}
                </div>
                <input
                  id="apk-version-name"
                  value={versionName}
                  readOnly={fieldsLocked}
                  disabled={busy}
                  onChange={(e) => setVersionName(e.target.value)}
                  placeholder="1.1.59"
                  className="mt-1.5 min-h-11 w-full rounded-xl bg-[#F2F2F7] px-3.5 font-mono text-sm font-semibold text-[#1C1C1E] ring-1 ring-black/[0.05] placeholder:text-[#8E8E93] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/35 read-only:opacity-80"
                />
                <p className="mt-1 text-[11px] text-[#6E6E73]">
                  {fieldsLocked ? 'Auto-filled from APK manifest' : 'Matches android:versionName'}
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="apk-version-code" className="text-xs font-semibold text-[#1C1C1E]">
                    Version code (must be higher)
                  </label>
                  <span className="text-[11px] font-medium text-[#6E6E73] tabular-nums">
                    Live: {liveVersionCode}
                  </span>
                </div>
                <input
                  id="apk-version-code"
                  value={versionCode}
                  readOnly={fieldsLocked}
                  disabled={busy}
                  onChange={(e) => setVersionCode(e.target.value.replace(/\D/g, ''))}
                  inputMode="numeric"
                  placeholder={String(liveVersionCode + 1)}
                  className={`mt-1.5 min-h-11 w-full rounded-xl bg-[#F2F2F7] px-3.5 font-mono text-sm font-semibold tabular-nums focus:bg-white focus:outline-none focus:ring-2 read-only:opacity-80 ${
                    versionCode && !validation.isHigherThanLive
                      ? 'text-[#D70015] ring-1 ring-[#FF3B30]/40 focus:ring-[#FF3B30]/35'
                      : 'text-[#1C1C1E] ring-1 ring-black/[0.05] focus:ring-[#007AFF]/35'
                  }`}
                />
                <p
                  className={`mt-1 text-[11px] font-medium tabular-nums ${
                    versionCode && !validation.isHigherThanLive
                      ? 'text-[#FF3B30]'
                      : validation.isHigherThanLive
                        ? 'text-[#248A3D]'
                        : 'text-[#6E6E73]'
                  }`}
                >
                  {versionCode
                    ? validation.isHigherThanLive
                      ? `Valid · Higher than live build (${liveVersionCode})`
                      : `Must be greater than live build (${liveVersionCode})`
                    : `Next build must be ≥ ${liveVersionCode + 1}`}
                </p>
              </div>
            </div>

            {/* Release Notes */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="apk-release-notes" className="text-xs font-semibold text-[#1C1C1E]">
                  What&apos;s new (one line each)
                </label>
                <span className="text-[11px] font-medium text-[#6E6E73] tabular-nums">
                  {parsedNotes.length} {parsedNotes.length === 1 ? 'highlight' : 'highlights'}
                </span>
              </div>
              <textarea
                id="apk-release-notes"
                value={notes}
                disabled={busy}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                placeholder={'Faster catalog & seat cover previews\nSmoother checkout and order tracking'}
                className="mt-1.5 w-full rounded-xl bg-[#F2F2F7] p-3 text-sm leading-relaxed text-[#1C1C1E] ring-1 ring-black/[0.05] placeholder:text-[#8E8E93] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/35"
              />
            </div>

            {/* Force Update Toggle */}
            <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-2xl bg-[#F2F2F7] p-3.5 transition hover:bg-[#E5E5EA]/70">
              <input
                type="checkbox"
                checked={force}
                disabled={busy}
                onChange={(e) => setForce(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[#007AFF]"
              />
              <div className="min-w-0">
                <span className="block text-[14px] font-semibold text-[#1C1C1E]">
                  Force update (hide the &ldquo;Later&rdquo; button)
                </span>
                <span className="mt-0.5 block text-[12px] text-[#6E6E73]">
                  Enable for critical fixes so customers on older versions must install before continuing.
                </span>
              </div>
            </label>

            {/* Push Notification Toggle (ON by default) */}
            <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-2xl bg-[#F2F2F7] p-3.5 transition hover:bg-[#E5E5EA]/70">
              <input
                type="checkbox"
                checked={push}
                disabled={busy}
                onChange={(e) => setPush(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[#007AFF]"
              />
              <div className="min-w-0">
                <span className="block text-[14px] font-semibold text-[#1C1C1E]">
                  Send a push notification with a Download button to all users
                </span>
                <span className="mt-0.5 block text-[12px] text-[#6E6E73]">
                  Tapping Download opens the app directly into the in-app installer.
                </span>
              </div>
            </label>

            {/* Upload Processing & Progress Panel */}
            {uploadStage !== 'idle' && (
              <div
                role="status"
                aria-live="polite"
                className="rounded-2xl bg-[#F2F2F7] p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    {uploadStage === 'done' ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#34C759]" />
                    ) : (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#007AFF]" />
                    )}
                    <span className="truncate text-xs font-semibold text-[#1C1C1E]">
                      {uploadStage === 'validating' && 'Preparing APK package…'}
                      {uploadStage === 'uploading' && 'Uploading APK to Supabase Storage…'}
                      {uploadStage === 'publishing' && 'Publishing release & cleaning old APKs…'}
                      {uploadStage === 'done' && 'Release published successfully'}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-xs font-semibold text-[#1C1C1E] tabular-nums">
                    {uploadProgress.percent}%
                  </span>
                </div>

                <div
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={uploadProgress.percent}
                  aria-label="APK upload progress"
                  className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E5E5EA]"
                >
                  <div
                    className={`h-full rounded-full transition-[width] duration-200 ease-out ${
                      uploadStage === 'done'
                        ? 'bg-[#34C759]'
                        : 'bg-[#007AFF] skeleton-shimmer'
                    }`}
                    style={{ width: `${uploadProgress.percent}%` }}
                  />
                </div>

                <div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-[#E5E5EA] pt-2 text-[11px] font-medium tabular-nums">
                  {[
                    { key: 'validating', label: '1. Validate APK', done: uploadStage !== 'validating', active: uploadStage === 'validating' },
                    { key: 'uploading', label: '2. Upload binary', done: uploadStage === 'publishing' || uploadStage === 'done', active: uploadStage === 'uploading' },
                    { key: 'publishing', label: '3. Publish live', done: uploadStage === 'done', active: uploadStage === 'publishing' },
                  ].map((step) => (
                    <span
                      key={step.key}
                      className={`flex items-center gap-1 truncate ${
                        step.done
                          ? 'font-semibold text-[#248A3D]'
                          : step.active
                            ? 'font-semibold text-[#007AFF]'
                            : 'text-[#8E8E93]'
                      }`}
                    >
                      {step.done ? (
                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                      ) : step.active ? (
                        <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
                      ) : (
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
                      )}
                      <span className="truncate">{step.label}</span>
                    </span>
                  ))}
                </div>

                <p className="mt-1.5 text-[11px] text-[#6E6E73] tabular-nums">
                  {uploadProgress.total > 0
                    ? `${formatApkBytes(uploadProgress.loaded)} / ${formatApkBytes(uploadProgress.total)} transferred`
                    : 'Starting upload…'}
                </p>
              </div>
            )}

            {/* Submit Button */}
            <div className="pt-1">
              <button
                type="button"
                disabled={!validation.valid || busy || readingMetadata}
                onClick={() => void publish()}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-[14px] bg-[#007AFF] px-5 py-3 text-[15px] font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <UploadCloud className="h-4 w-4" />
                )}
                <span>
                  {busy
                    ? uploadStage === 'publishing'
                      ? 'Publishing release…'
                      : `Uploading APK (${uploadProgress.percent}%)…`
                    : 'Upload and publish'}
                </span>
              </button>
              <p className="mt-2 text-center text-[11.5px] font-medium text-[#6E6E73]">
                {validation.reason && file
                  ? validation.reason
                  : 'The new version code must be higher than the live one, and match the versionCode inside the APK.'}
              </p>
            </div>
          </div>
        </div>

        {/* Secondary Column: Live Status & Android Prompt Preview */}
        <div className="space-y-5 lg:col-span-5">
          {/* Live Release Card */}
          <div className="rounded-2xl bg-white p-5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[13px] font-semibold text-[#6E6E73]">
                Live production build
              </h3>
              {current && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    current.minVersionCode >= current.versionCode
                      ? 'bg-[#FF9500]/14 text-[#B25E00]'
                      : 'bg-[#34C759]/12 text-[#1E7E34]'
                  }`}
                >
                  {current.minVersionCode >= current.versionCode ? (
                    <>
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Mandatory
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Optional
                    </>
                  )}
                </span>
              )}
            </div>

            {loadingLive ? (
              <div className="mt-4 space-y-2.5" aria-hidden="true">
                <div className="h-7 w-40 rounded-lg bg-black/[0.08] animate-shimmer" />
                <div className="h-4 w-56 rounded-lg bg-black/[0.06] animate-shimmer" />
                <div className="h-10 w-full rounded-xl bg-black/[0.05] animate-shimmer" />
              </div>
            ) : liveError ? (
              <div className="mt-3 flex items-start gap-2 rounded-xl bg-[#FF3B30]/10 p-3 text-xs font-medium text-[#D70015] ring-1 ring-[#FF3B30]/20">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF3B30]" />
                <span>{liveError}</span>
              </div>
            ) : current ? (
              <div className="mt-3">
                <p className="text-2xl font-bold tracking-tight text-[#1C1C1E] tabular-nums">
                  v{current.versionName}
                </p>
                <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs font-medium text-[#6E6E73] tabular-nums">
                  <span>Version code {current.versionCode}</span>
                  <span aria-hidden="true">·</span>
                  <span>Updated {formatUpdatedAt(current.updatedAt)}</span>
                </p>

                {current.notes?.length > 0 && (
                  <ul className="mt-3.5 space-y-1.5 border-t border-[#E5E5EA] pt-3 text-xs font-medium text-[#636366]">
                    {current.notes.map((note) => (
                      <li key={note} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#007AFF]" />
                        <span>{note}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {safeLiveApkUrl && (
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#E5E5EA] pt-3.5">
                    <a
                      href={safeLiveApkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-[12px] bg-[#F2F2F7] px-3.5 py-2 text-xs font-semibold text-[#1C1C1E] transition hover:bg-[#E5E5EA] whitespace-nowrap"
                    >
                      <Download className="h-4 w-4 text-[#007AFF]" />
                      Download APK
                    </a>
                    <button
                      type="button"
                      onClick={() => void copyLiveLink()}
                      className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-[12px] bg-[#F2F2F7] px-3.5 py-2 text-xs font-semibold text-[#007AFF] transition hover:bg-[#E5E5EA] whitespace-nowrap"
                    >
                      <Copy className="h-4 w-4" />
                      Copy link
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-3 rounded-xl bg-[#F2F2F7] p-4 text-center">
                <p className="text-sm font-semibold text-[#1C1C1E]">Nothing published yet</p>
                <p className="mt-1 text-xs font-medium text-[#6E6E73]">
                  Upload your first signed APK on the left to enable in-app updates.
                </p>
              </div>
            )}
          </div>

          {/* Live Android Update Prompt Preview */}
          <div className="rounded-2xl bg-white p-5 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#5856D6] text-white">
                  <Smartphone className="h-[18px] w-[18px] stroke-[2]" />
                </span>
                <h3 className="text-[13px] font-semibold text-[#1C1C1E]">
                  Android prompt preview
                </h3>
              </div>
              <span className="text-[11px] font-medium text-[#6E6E73]">
                {force ? 'Forced modal' : 'Dismissible'}
              </span>
            </div>

            <div className="mt-3.5 rounded-2xl bg-[#F2F2F7] p-3.5 ring-1 ring-black/[0.05]">
              <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.06] shadow-[0_4px_16px_rgba(0,0,0,0.06)]">
                <div className="border-b border-[#E5E5EA] bg-[#F2F2F7]/80 px-4 py-3.5 text-[#1C1C1E]">
                  <div className="flex items-center gap-3">
                    <div className="ios-icon-tile inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#007AFF] text-white">
                      <Rocket className="h-[18px] w-[18px] stroke-[2]" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-[#6E6E73] tabular-nums">
                        Rofik Godi Center · version {previewVersion}
                      </p>
                      <p className="text-[15px] font-bold text-[#1C1C1E]">New update available</p>
                    </div>
                  </div>
                </div>

                <div className="p-3.5">
                  <ul className="space-y-1.5 rounded-xl bg-[#F2F2F7] p-3 text-xs leading-snug text-[#1C1C1E]">
                    {previewNotes.map((line, index) => (
                      <li key={`${line}-${index}`} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#007AFF]" />
                        <span className={parsedNotes.length === 0 ? 'text-[#8E8E93]' : ''}>{line}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-3 flex gap-2">
                    {!force && (
                      <span className="flex min-h-10 flex-1 items-center justify-center rounded-[12px] bg-[#F2F2F7] text-xs font-semibold text-[#1C1C1E]">
                        Later
                      </span>
                    )}
                    <span className="flex min-h-10 flex-[1.4] items-center justify-center gap-1.5 rounded-[12px] bg-[#007AFF] text-xs font-semibold text-white">
                      <Download className="h-3.5 w-3.5" />
                      Update now
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
