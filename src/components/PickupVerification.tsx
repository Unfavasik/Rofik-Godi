import React, { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, QrCode, X } from 'lucide-react';
import { verifyStorePickupToken } from '../lib/supabaseAdminOrders';

type BarcodeDetectorLike = {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
};

type BarcodeDetectorConstructor = new () => BarcodeDetectorLike;

type BarcodeWindow = Window & { BarcodeDetector?: BarcodeDetectorConstructor };

interface PickupVerificationProps {
  onVerified: () => void;
}

export const PickupVerification: React.FC<PickupVerificationProps> = ({ onVerified }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [token, setToken] = useState('');
  const [message, setMessage] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanFrameRef = useRef<number | null>(null);

  const stopScanner = () => {
    if (scanFrameRef.current !== null) cancelAnimationFrame(scanFrameRef.current);
    scanFrameRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setIsScanning(false);
  };

  useEffect(() => stopScanner, []);

  const [isErrorMessage, setIsErrorMessage] = useState(false);

  const startScanner = async () => {
    const BarcodeDetector = (window as BarcodeWindow).BarcodeDetector;
    if (!BarcodeDetector) {
      setIsErrorMessage(true);
      setMessage('Camera QR scanning is not supported here. Enter the pickup token manually.');
      return;
    }
    try {
      setIsErrorMessage(false);
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      if (!videoRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      videoRef.current.srcObject = stream;
      setIsScanning(true);
      await videoRef.current.play();
      const detector = new BarcodeDetector();
      const scan = async () => {
        if (!videoRef.current || !streamRef.current) return;
        try {
          const results = await detector.detect(videoRef.current as unknown as ImageBitmapSource);
          const value = results.find((result) => result.rawValue)?.rawValue;
          if (value) {
            setToken(value);
            setIsErrorMessage(false);
            setMessage('QR token captured. Verify it to record pickup and complete the order.');
            stopScanner();
            return;
          }
        } catch {
          // Continue scanning while the camera is active.
        }
        scanFrameRef.current = requestAnimationFrame(() => { void scan(); });
      };
      void scan();
    } catch {
      setIsErrorMessage(true);
      setMessage('Unable to access the camera. Enter the pickup token manually.');
      stopScanner();
    }
  };

  const verify = async () => {
    if (!token.trim()) {
      setIsErrorMessage(true);
      setMessage('Scan the customer QR code or enter the pickup token.');
      return;
    }
    setIsBusy(true);
    setIsErrorMessage(false);
    setMessage('Verifying pickup token…');
    try {
      const result = await verifyStorePickupToken(token);
      if (result.error) {
        setIsErrorMessage(true);
        setMessage(result.error.message || 'Pickup token could not be verified.');
        return;
      }
      setIsErrorMessage(false);
      setMessage(`Order #${result.data?.order_number || ''} completed after verified pickup.`);
      setToken('');
      onVerified();
    } catch (error) {
      setIsErrorMessage(true);
      setMessage(error instanceof Error ? error.message : 'Pickup token could not be verified.');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <>
      <button type="button" onClick={() => { setIsOpen(true); setMessage(''); setIsErrorMessage(false); }} className="group/cta inline-flex min-h-9 items-center gap-1.5 rounded-[12px] bg-[#007AFF] px-3.5 py-2 text-xs font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6] active:scale-95">
        <QrCode className="h-3.5 w-3.5 transition-transform duration-200 group-hover/cta:scale-105" /> Scan pickup QR
      </button>
      {isOpen && <div className="fixed inset-0 z-50 flex items-end justify-center overflow-x-hidden bg-black/40 p-0 backdrop-blur-xs sm:items-center sm:p-4">
        <div className="max-h-[92dvh] w-full max-w-full overflow-x-hidden overflow-y-auto rounded-t-[24px] bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl sm:max-w-md sm:rounded-[24px]">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex min-w-0 flex-1 items-start gap-2.5">
              <span className="ios-icon-tile mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#007AFF] text-white shadow-xs">
                <QrCode className="h-[18px] w-[18px]" strokeWidth={2} />
              </span>
              <div className="min-w-0 flex-1"><h3 className="text-[16px] font-bold text-[#1C1C1E]">Verify store pickup</h3><p className="mt-0.5 text-[12px] text-[#6E6E73]">A valid one-time QR records pickup and completes the order.</p></div>
            </div>
            <button type="button" onClick={() => { stopScanner(); setIsOpen(false); }} aria-label="Close pickup verification" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#F2F2F7] text-[#6E6E73] hover:bg-[#E5E5EA]"><X className="h-4 w-4" /></button>
          </div>
          <div className="mt-3 overflow-hidden rounded-2xl bg-[#1C1C1E]">
            <video ref={videoRef} muted playsInline className={`aspect-video w-full object-cover ${isScanning ? 'block' : 'hidden'}`} />
            {!isScanning && <div className="flex aspect-video items-center justify-center px-3 text-center text-xs font-semibold text-[#8E8E93]"><Camera className="mr-2 h-4 w-4 shrink-0" />Camera preview starts when you scan</div>}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => void startScanner()} disabled={isScanning || isBusy} className="min-h-10 flex-1 rounded-[12px] bg-[#F2F2F7] px-3 py-2 text-xs font-semibold text-[#1C1C1E] transition hover:bg-[#E5E5EA] disabled:opacity-50"><Camera className="mr-1 inline h-3.5 w-3.5 text-[#007AFF]" />{isScanning ? 'Scanning…' : 'Scan QR'}</button>
            {isScanning && <button type="button" onClick={stopScanner} className="min-h-10 rounded-[12px] bg-[#F2F2F7] px-3.5 py-2 text-xs font-semibold text-[#636366]">Stop</button>}
          </div>
          <label className="mt-3 block text-[11px] font-semibold text-[#636366]">Pickup token<input value={token} onChange={(event) => setToken(event.target.value)} placeholder="Paste or type the customer pickup token" className="mt-1 min-h-10 w-full rounded-[12px] bg-[#F2F2F7] px-3 py-2 text-base text-[#1C1C1E] ring-1 ring-black/[0.05] sm:text-xs outline-none focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35" /></label>
          <button type="button" onClick={() => void verify()} disabled={isBusy || !token.trim()} className="mt-3 min-h-11 w-full rounded-[14px] bg-[#007AFF] py-2 text-[14px] font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6] active:scale-[0.98] disabled:opacity-50">{isBusy ? 'Verifying…' : 'Verify & Complete Order'}</button>
          {message && <p className={`mt-2.5 flex items-start gap-2 rounded-xl px-3 py-2 text-[11px] font-medium break-words ${isErrorMessage ? 'bg-[#FF3B30]/10 text-[#B42318]' : 'bg-[#F2F2F7] text-[#1C1C1E]'}`}><CheckCircle2 className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${isErrorMessage ? 'text-[#D70015]' : 'text-[#1B7A37]'}`} />{message}</p>}
        </div>
      </div>}
    </>
  );
};
