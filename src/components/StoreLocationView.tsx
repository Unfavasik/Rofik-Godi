import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigatr } from '@navigatr/web';
import type { NavigatrMap, NavigatrMarker, RouteResult } from '@navigatr/web';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bike,
  Car,
  CornerUpLeft,
  CornerUpRight,
  Crosshair,
  Flag,
  Footprints,
  MapPin,
  RotateCw,
  Star,
  TriangleAlert,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { WORKSHOP_INFO } from '../data/products';
import { useI18n } from '../lib/i18n';

const STORE_IMAGE = '/images/rofik-godi-store.webp';
const BRAND_ICON = '/images/rofik-center-splash.webp';
const NAV_CAR_ICON = '/images/nav-car.png';
const NAV_BIKE_ICON = '/images/nav-bike.png';
const MAP_CONTAINER_ID = 'store-location-map-host';
const ROUTE_TIMEOUT_MS = 15000;

type LatLng = { lat: number; lng: number };
type TravelModeKey = 'drive' | 'bike' | 'walk';
type LegInfo = { durationText: string; distanceText: string };
type CompassOrientationEvent = DeviceOrientationEvent & { webkitCompassHeading?: number };
type Maneuver = { instruction: string; type: string; distanceText: string; distanceMeters: number };

// The MapLibre map is cached across mounts: NavigatrMap exposes no destroy API,
// so re-creating it on every visit would leak a WebGL context per open. The
// host element is detached on unmount and re-attached on the next visit.
let cachedMap: NavigatrMap | null = null;
let cachedHost: HTMLDivElement | null = null;
let cachedStoreMarker: NavigatrMarker | null = null;
let cachedUserMarker: NavigatrMarker | null = null;

const haversineKm = (from: LatLng, to: LatLng) => {
  const radius = 6371;
  const dLat = ((to.lat - from.lat) * Math.PI) / 180;
  const dLng = ((to.lng - from.lng) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos((from.lat * Math.PI) / 180) * Math.cos((to.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return radius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const formatKm = (km: number) => (km < 1 ? `${Math.max(1, Math.round(km * 10) * 100)} m` : `${km.toFixed(1)} km`);

// Very short trips round to "0 mins" through the router's own text; show real
// seconds below a minute so a 55 m walk reads "40 sec" instead of "0 mins".
const formatDuration = (seconds: number, fallbackText: string) => {
  if (!Number.isFinite(seconds) || seconds <= 0) return fallbackText;
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))} sec`;
  return fallbackText;
};

const formatMeters = (meters: number) => (meters < 1000 ? `${Math.max(10, Math.round(meters / 10) * 10)} m` : `${(meters / 1000).toFixed(1)} km`);

const estimateLeg = (km: number, speedKmh: number): LegInfo => ({
  durationText: `${Math.max(1, Math.round((km / speedKmh) * 60))} min`,
  distanceText: formatKm(km),
});

const travelModes: { key: TravelModeKey; label: string; icon: React.ComponentType<{ className?: string }>; speedKmh: number }[] = [
  { key: 'drive', label: 'drive', icon: Car, speedKmh: 20 },
  { key: 'bike', label: 'bike', icon: Bike, speedKmh: 15 },
  { key: 'walk', label: 'walk', icon: Footprints, speedKmh: 4.5 },
];

const driverIconFor = (mode: TravelModeKey) => (mode === 'drive' ? 'car' : mode === 'bike' ? 'bike' : 'walk') as 'car' | 'bike' | 'walk';

const googleDirectionsUrl = (mode: TravelModeKey, store: LatLng) =>
  `https://www.google.com/maps/dir/?api=1&destination=${store.lat},${store.lng}&travelmode=${mode === 'drive' ? 'driving' : mode === 'bike' ? 'bicycling' : 'walking'}`;

const maneuverIcon = (type: string): React.ComponentType<{ className?: string; strokeWidth?: number }> => {
  if (type.includes('right')) return CornerUpRight;
  if (type.includes('left')) return CornerUpLeft;
  if (type.startsWith('destination')) return Flag;
  if (type.includes('roundabout')) return RotateCw;
  return ArrowUp;
};

const withTimeout = <T,>(promise: Promise<T>, ms: number, label: string): Promise<T> =>
  Promise.race([
    promise,
    new Promise<never>((_, reject) => window.setTimeout(() => reject(new Error(`${label} timed out`)), ms)),
  ]);

// Per-mode route styling from the navigation spec: car = solid blue 6px,
// bike = teal 5px, walking = blue 5px (the SDK style API has no dash option).
const routeStyleFor = (mode: TravelModeKey) =>
  mode === 'drive'
    ? { color: '#1A73E8', weight: 6 }
    : mode === 'bike'
      ? { color: '#00897B', weight: 5 }
      : { color: '#4285F4', weight: 5 };

// Reroute thresholds from the navigation spec: 30 m car / 20 m bike / 12 m
// walking, confirmed on 3 consecutive GPS ticks (4 for walking) before
// recalculating. A heading delta past the mode limit while moving also counts.
const MODE_SPECS: Record<TravelModeKey, {
  markerWidthPx: number;
  markerHeightPx: number;
  offRouteThresholdM: number;
  offRouteTicks: number;
  preTurnAnnounceM: number;
  finalTurnAnnounceM: number;
  oppositeDeltaDeg: number;
  minOppositeSpeedMps: number;
}> = {
  drive: { markerWidthPx: 24, markerHeightPx: 52, offRouteThresholdM: 30, offRouteTicks: 3, preTurnAnnounceM: 300, finalTurnAnnounceM: 40, oppositeDeltaDeg: 135, minOppositeSpeedMps: 10 / 3.6 },
  bike: { markerWidthPx: 18, markerHeightPx: 44, offRouteThresholdM: 20, offRouteTicks: 3, preTurnAnnounceM: 150, finalTurnAnnounceM: 25, oppositeDeltaDeg: 130, minOppositeSpeedMps: 8 / 3.6 },
  walk: { markerWidthPx: 24, markerHeightPx: 24, offRouteThresholdM: 12, offRouteTicks: 4, preTurnAnnounceM: 50, finalTurnAnnounceM: 10, oppositeDeltaDeg: 140, minOppositeSpeedMps: 2.5 / 3.6 },
};
const WALK_ANOMALY_SPEED_MPS = 20 / 3.6;

// Distance from a point to the route polyline in meters (equirectangular
// projection around the point — accurate enough at city scale), plus the
// compass bearing of the nearest route segment for heading-delta checks.
const locateOnRoute = (point: LatLng, polyline: LatLng[]): { distanceMeters: number; routeBearing: number | null } => {
  const latRad = (point.lat * Math.PI) / 180;
  const toXY = (p: LatLng) => ({
    x: (p.lng - point.lng) * 111320 * Math.cos(latRad),
    y: (p.lat - point.lat) * 110574,
  });
  const a = toXY(point);
  let min = Infinity;
  let bearingAtMin: number | null = null;
  for (let i = 0; i < polyline.length - 1; i++) {
    const b = toXY(polyline[i]);
    const c = toXY(polyline[i + 1]);
    const abx = c.x - b.x;
    const aby = c.y - b.y;
    const lenSq = abx * abx + aby * aby;
    const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((a.x - b.x) * abx + (a.y - b.y) * aby) / lenSq));
    const dx = a.x - (b.x + t * abx);
    const dy = a.y - (b.y + t * aby);
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < min) {
      min = dist;
      bearingAtMin = (Math.atan2(abx, aby) * 180) / Math.PI;
    }
  }
  return { distanceMeters: min, routeBearing: bearingAtMin === null ? null : (bearingAtMin + 360) % 360 };
};

const angularDiff = (a: number, b: number) => {
  const diff = Math.abs(a - b) % 360;
  return diff > 180 ? 360 - diff : diff;
};

// Marker scale shrinks slightly as speed rises so faster travel shows more road.
const markerScaleFor = (speedMps: number | null | undefined) => {
  const kmh = (speedMps ?? 0) * 3.6;
  if (kmh <= 6) return 1.0;
  if (kmh <= 25) return 0.95;
  if (kmh <= 50) return 0.9;
  if (kmh <= 80) return 0.85;
  return 0.8;
};

// --- Voice guidance (Web Speech API) --------------------------------------
// Bengali + English prompt bank from the navigation spec, with a 5-second
// deduplication cooldown so the same sentence never repeats back to back.
type SpeechLanguage = 'en' | 'bn';
let lastSpokenText = '';
let lastSpokenTime = 0;

const speak = (text: string, options: { priority?: boolean; language: SpeechLanguage } ) => {
  if (!('speechSynthesis' in window)) return;
  const now = Date.now();
  // The same sentence is never repeated within the cooldown — even at
  // priority. Priority only interrupts the queue when there is something
  // new to say, so near-destination events cannot loop the same phrase.
  if (text === lastSpokenText && now - lastSpokenTime < 5000) return;
  lastSpokenText = text;
  lastSpokenTime = now;
  if (options.priority) window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = options.language === 'bn' ? 'bn-IN' : 'en-IN';
  utterance.rate = 1.02;
  window.speechSynthesis.speak(utterance);
};

const maneuverDirection = (type: string, language: SpeechLanguage) => {
  if (type.includes('left')) return language === 'bn' ? 'বাম দিকে' : 'left';
  if (type.includes('right')) return language === 'bn' ? 'ডান দিকে' : 'right';
  return language === 'bn' ? 'সোজা' : 'straight';
};

const turnAnnouncement = (directionType: string, meters: number, immediate: boolean, language: SpeechLanguage) => {
  const direction = maneuverDirection(directionType, language);
  if (direction === 'straight' || directionType.startsWith('destination')) {
    return language === 'bn' ? 'সোজা এগিয়ে চলুন।' : 'Continue straight.';
  }
  if (immediate) {
    return language === 'bn' ? `এখনই ${direction} ঘুরুন।` : `Turn ${direction} now.`;
  }
  return language === 'bn' ? `${meters} মিটার পরে, ${direction} ঘুরুন।` : `In ${meters} meters, turn ${direction}.`;
};

const OFF_ROUTE_SPEECH: Record<SpeechLanguage, string> = {
  en: 'You are off route. Rerouting...',
  bn: 'আপনি নির্ধারিত রুট থেকে সরে গেছেন। নতুন রাস্তা ��োঁজা হচ্ছে...',
};
const WALKING_OPPOSITE_SPEECH: Record<SpeechLanguage, string> = {
  en: 'You are walking in the opposite direction. Please turn around.',
  bn: 'আপনি উল্টো দিকে হাঁটছেন। অনুগ্রহ করে ঘুরে বিপরীত দিকে চলুন।',
};
const ANOMALY_SPEECH: Record<SpeechLanguage, string> = {
  en: 'It looks like you are riding or driving. Would you like to switch from walking mode?',
  bn: 'আপনার গতি হাঁটার চেয়ে বেশি মনে হচ্ছে। আপনি কি বাইক বা কার মোডে পরিবর্তন করতে চান?',
};
const ARRIVAL_SPEECH: Record<SpeechLanguage, string> = {
  en: 'You have arrived at your destination.',
  bn: 'আপনি আপনার গন্তব্যে পৌঁছে গেছেন।',
};

// Callout card + red pin stacked above an invisible spacer: MapLibre centers
// the marker element on the coordinate, so the spacer keeps the pin tip on it.
const storeMarkerHtml = () => `
  <div style="display:flex;flex-direction:column;align-items:center;">
    <div style="display:flex;align-items:center;gap:8px;background:#ffffff;border-radius:14px;padding:7px 12px;box-shadow:0 4px 16px rgba(0,0,0,0.22);white-space:nowrap;">
      <img src="${BRAND_ICON}" alt="" style="width:28px;height:28px;border-radius:8px;object-fit:cover;" />
      <div>
        <div style="font-size:12px;font-weight:800;color:#0f172a;line-height:1.25;">Rofik Godi Centre</div>
        <div style="font-size:8px;font-weight:700;letter-spacing:0.12em;color:#94a3b8;">BIKE &bull; TOTO &bull; SEAT COVERS</div>
      </div>
    </div>
    <svg width="26" height="34" viewBox="0 0 24 32" style="margin-top:2px;filter:drop-shadow(0 2px 3px rgba(0,0,0,0.3));">
      <path d="M12 0C5.4 0 0 5.2 0 11.6 0 20.3 12 32 12 32s12-11.7 12-20.4C24 5.2 18.6 0 12 0z" fill="#E51E2B"/>
      <circle cx="12" cy="11.5" r="4.5" fill="#ffffff"/>
    </svg>
    <div style="height:80px;" aria-hidden="true"></div>
  </div>`;

const userMarkerHtml = () =>
  '<div style="width:16px;height:16px;border-radius:50%;background:#2563EB;border:3px solid #ffffff;box-shadow:0 1px 6px rgba(0,0,0,0.35);"></div>';

const STORE_POS: LatLng = { lat: WORKSHOP_INFO.lat, lng: WORKSHOP_INFO.lng };

const getCurrentPosition = (): Promise<LatLng> =>
  new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Location is not available on this device'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ lat: position.coords.latitude, lng: position.coords.longitude }),
      (error) => reject(new Error(error.code === error.PERMISSION_DENIED ? 'Location permission is turned off' : 'Location could not be determined')),
      { timeout: 10000, maximumAge: 30000, enableHighAccuracy: true },
    );
  });

interface StoreLocationViewProps {
  onClose: () => void;
  /** When true (routed at /store-map/navigation), turn-by-turn starts automatically once the location is known. */
  startInNavigation?: boolean;
  /** Routed flow: navigating to the dedicated navigation page instead of starting in place. */
  onStartNavigation?: () => void;
  /** Routed flow: leaving turn-by-turn returns to the store page. */
  onExitNavigation?: () => void;
}

export function StoreLocationView({ onClose, startInNavigation = false, onStartNavigation, onExitNavigation }: StoreLocationViewProps) {
  const hostWrapperRef = useRef<HTMLDivElement | null>(null);
  const navRef = useRef<Navigatr | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const unsubscribeEventsRef = useRef<(() => void) | null>(null);
  const latestPosRef = useRef<LatLng | null>(null);
  const reroutingRef = useRef(false);
  const activeModeRef = useRef<TravelModeKey>('drive');
  const navRouteRef = useRef<RouteResult | null>(null);
  const offRouteTicksRef = useRef(0);
  const lastAccuracyRef = useRef<number | null>(null);
  const lastRerouteAtRef = useRef(0);
  const previousDestinationDistanceRef = useRef<number | null>(null);
  const announcedStageRef = useRef<{ key: string; stage: 'pre' | 'final' } | null>(null);
  const latestSpeedRef = useRef<number | null>(null);
  const voiceEnabledRef = useRef(true);
  const deviceHeadingRef = useRef<number | null>(null);
  const orientationListenerRef = useRef<(() => void) | null>(null);
  const cameraBearingRef = useRef(0);
  const { language } = useI18n();
  const speechLanguage: SpeechLanguage = language === 'bn' ? 'bn' : 'en';
  const languageRef = useRef<SpeechLanguage>(speechLanguage);
  languageRef.current = speechLanguage;
  const storePosRef = useRef<LatLng>(STORE_POS);
  const [userPos, setUserPos] = useState<LatLng | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState('');
  const [activeMode, setActiveMode] = useState<TravelModeKey>('drive');
  const [legs, setLegs] = useState<Record<TravelModeKey, LegInfo | null>>({ drive: null, bike: null, walk: null });
  const [routeLoading, setRouteLoading] = useState(false);
  const [navigating, setNavigating] = useState(false);
  const [navRoute, setNavRoute] = useState<RouteResult | null>(null);
  const [banner, setBanner] = useState<{ instruction: string; distance: string; type: string } | null>(null);
  const [thenManeuver, setThenManeuver] = useState<Maneuver | null>(null);
  const [arrived, setArrived] = useState(false);
  const [offRoute, setOffRoute] = useState(false);
  const [locationNeeded, setLocationNeeded] = useState(false);
  const [routeError, setRouteError] = useState('');
  const [speedAnomaly, setSpeedAnomaly] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [liveSpeedKmh, setLiveSpeedKmh] = useState<number | null>(null);

  activeModeRef.current = activeMode;
  voiceEnabledRef.current = voiceEnabled;
  const speedAnomalyRef = useRef(false);
  speedAnomalyRef.current = speedAnomaly;

  const fallbackLegs = useMemo(() => {
    if (!userPos) return null;
    const km = haversineKm(userPos, STORE_POS);
    return {
      drive: estimateLeg(km, 20),
      bike: estimateLeg(km, 15),
      walk: estimateLeg(km, 4.5),
    } satisfies Record<TravelModeKey, LegInfo>;
  }, [userPos]);

  const clearWatch = () => {
    if (watchIdRef.current !== null) navigator.geolocation.clearWatch(watchIdRef.current);
    watchIdRef.current = null;
  };

  // Rotates the marker's inner rotor relative to the map's current rotation so
  // the marker points along its compass heading on screen. The camera bearing
  // is tracked from the SDK's own heading updates (it eases to each one).
  const applyMarkerRotation = useCallback((desiredCompass: number, scale?: number) => {
    const rotor = cachedHost?.querySelector('.nav-marker-rotor') as HTMLElement | null;
    if (!rotor) return;
    const relative = ((desiredCompass - cameraBearingRef.current) % 360 + 360) % 360;
    rotor.style.transform = scale !== undefined ? `rotate(${relative}deg) scale(${scale})` : `rotate(${relative}deg)`;
  }, []);

  // Compass tracking: the walking cone follows the phone's facing (like
  // Google Maps) while standing still. Only true-north sources are trusted —
  // iOS webkitCompassHeading and the absolute orientation event; the plain
  // relative alpha on Android drifts and points the wrong way. iOS requires
  // a permission request from a user gesture — handled in Get Directions.
  const startCompass = useCallback(() => {
    if (orientationListenerRef.current || !('DeviceOrientationEvent' in window)) return;
    const handler = (event: Event) => {
      const orientation = event as CompassOrientationEvent;
      let heading: number | null;
      if (typeof orientation.webkitCompassHeading === 'number') {
        heading = orientation.webkitCompassHeading;
      } else if (event.type === 'deviceorientationabsolute' && orientation.alpha !== null && orientation.alpha !== undefined) {
        heading = (360 - orientation.alpha) % 360;
      } else {
        return;
      }
      if (heading === null || Number.isNaN(heading)) return;
      deviceHeadingRef.current = heading;
      // While standing still the cone follows the phone's facing; while moving
      // the GPS course takes over (handled in the GPS tick).
      if (activeModeRef.current === 'walk' && navRouteRef.current && (latestSpeedRef.current === null || latestSpeedRef.current < 0.5)) {
        applyMarkerRotation(heading);
      }
    };
    window.addEventListener('deviceorientationabsolute', handler, true);
    window.addEventListener('deviceorientation', handler, true);
    orientationListenerRef.current = () => {
      window.removeEventListener('deviceorientationabsolute', handler, true);
      window.removeEventListener('deviceorientation', handler, true);
    };
  }, [applyMarkerRotation]);

  const stopCompass = useCallback(() => {
    orientationListenerRef.current?.();
    orientationListenerRef.current = null;
    deviceHeadingRef.current = null;
  }, []);

  const onExitNavigationRef = useRef<(() => void) | undefined>(undefined);
  onExitNavigationRef.current = onExitNavigation;

  const exitNavigation = useCallback(() => {
    clearWatch();
    stopCompass();
    unsubscribeEventsRef.current?.();
    unsubscribeEventsRef.current = null;
    cachedMap?.stopNavigation();
    cachedMap?.clearRoute();
    cachedMap?.removeDriverMarker();
    const lastPosition = latestPosRef.current;
    if (lastPosition && cachedMap) {
      cachedUserMarker?.remove();
      cachedUserMarker = cachedMap.addMarker({ lat: lastPosition.lat, lng: lastPosition.lng, iconHtml: userMarkerHtml() });
    }
    setNavigating(false);
    setNavRoute(null);
    setBanner(null);
    setThenManeuver(null);
    setArrived(false);
    setOffRoute(false);
    setSpeedAnomaly(false);
    setLiveSpeedKmh(null);
    navRouteRef.current = null;
    offRouteTicksRef.current = 0;
    // Routed flow: leaving turn-by-turn returns to the store page.
    onExitNavigationRef.current?.();
  }, [stopCompass]);

  const fetchTravelTimes = useCallback(async (nav: Navigatr, user: LatLng, store: LatLng) => {
    const results = await Promise.allSettled(
      (['drive', 'bike', 'walk'] as TravelModeKey[]).map(async (mode) => {
        const route = await withTimeout(nav.route({ origin: user, destination: store, mode }), ROUTE_TIMEOUT_MS, 'Route');
        return { mode, durationText: formatDuration(route.durationSeconds, route.durationText), distanceText: route.distanceText };
      }),
    );
    setLegs((current) => {
      const next = { ...current };
      results.forEach((result) => {
        if (result.status === 'fulfilled') next[result.value.mode] = { durationText: result.value.durationText, distanceText: result.value.distanceText };
      });
      return next;
    });
  }, []);

  const trackLivePosition = useCallback((onPosition: (position: LatLng, raw: GeolocationPosition) => void) => {
    if (!('geolocation' in navigator)) return;
    clearWatch();
    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => onPosition({ lat: position.coords.latitude, lng: position.coords.longitude }, position),
      () => undefined,
      { enableHighAccuracy: true, maximumAge: 5000 },
    );
  }, []);

  const rerouteFrom = useCallback(async (position: LatLng, mode: TravelModeKey, reason?: 'deviation' | 'opposite') => {
    const nav = navRef.current;
    const map = cachedMap;
    if (!nav || !map) return;
    if (reroutingRef.current) return;
    reroutingRef.current = true;
    setOffRoute(true);
    if (voiceEnabledRef.current) {
      const language = languageRef.current;
      speak(mode === 'walk' && reason === 'opposite' ? WALKING_OPPOSITE_SPEECH[language] : OFF_ROUTE_SPEECH[language], { priority: true, language });
    }
    try {
      const route = await withTimeout(nav.route({ origin: position, destination: STORE_POS, mode, maneuvers: true }), ROUTE_TIMEOUT_MS, 'Route');
      if (!reroutingRef.current) return;
      map.drawRoute(route.polyline, routeStyleFor(mode));
      map.startNavigation(route);
      map.updateDriverMarker({ lat: position.lat, lng: position.lng, icon: driverIconFor(mode) });
      navRouteRef.current = route;
      setNavRoute(route);
      setOffRoute(false);
      lastRerouteAtRef.current = Date.now();
    } catch {
      // Keep guiding with the old line; the next position update retries.
    } finally {
      window.setTimeout(() => { reroutingRef.current = false; }, 8000);
    }
  }, []);

  const adoptUserPosition = useCallback((user: LatLng) => {
    latestPosRef.current = user;
    setUserPos(user);
    const map = cachedMap;
    if (!map) return;
    cachedUserMarker?.remove();
    cachedUserMarker = map.addMarker({ lat: user.lat, lng: user.lng, iconHtml: userMarkerHtml() });
  }, []);

  // Boot (or re-attach) the cached map, place the store marker, refine the
  // position by geocoding the workshop address.
  useEffect(() => {
    const wrapper = hostWrapperRef.current;
    if (!wrapper) return;
    let cancelled = false;

    if (!cachedHost) {
      cachedHost = document.createElement('div');
      cachedHost.id = MAP_CONTAINER_ID;
      cachedHost.style.cssText = 'position:absolute;inset:0;';
    }
    wrapper.appendChild(cachedHost);

    const boot = async () => {
      try {
        const nav = navRef.current || new Navigatr();
        navRef.current = nav;
        if (!cachedMap) {
          // MapLibre accepts an HTMLElement container at runtime; the SDK type
          // only declares the string id form.
          cachedMap = nav.map({
            container: cachedHost as unknown as string,
            center: { lat: WORKSHOP_INFO.lat, lng: WORKSHOP_INFO.lng },
            zoom: 15,
          });
          // The SDK rebuilds its default green vehicle SVG on every position
          // update, so swap in the branded top-down marker right after each
          // rebuild. Rotation lives on an INNER rotor div — the marker element
          // itself is positioned by MapLibre via its transform, so writing a
          // rotate there (the SDK does this) makes the phone's compass clobber
          // the positioning translate and throw the marker off-screen.
          const originalUpdateDriverMarker = cachedMap.updateDriverMarker.bind(cachedMap);
          cachedMap.updateDriverMarker = (options) => {
            originalUpdateDriverMarker(options);
            const spec = MODE_SPECS[activeModeRef.current];
            const iconEl = cachedHost?.querySelector('.navigatr-driver-icon');
            if (!iconEl) return;
            const heading = options.heading ?? 0;
            if (activeModeRef.current === 'walk') {
              // Google Maps-style walking puck: blue dot with a 45-degree
              // view cone, rotated by the compass via the rotor.
              const rotor = document.createElement('div');
              rotor.className = 'nav-marker-rotor';
              rotor.style.cssText = 'position:relative;width:64px;height:64px;display:flex;align-items:center;justify-content:center;';
              const svgNS = 'http://www.w3.org/2000/svg';
              const coneSvg = document.createElementNS(svgNS, 'svg');
              coneSvg.setAttribute('width', '64');
              coneSvg.setAttribute('height', '64');
              coneSvg.setAttribute('viewBox', '0 0 64 64');
              coneSvg.setAttribute('aria-hidden', 'true');
              coneSvg.style.cssText = 'position:absolute;inset:0;';
              const conePath = document.createElementNS(svgNS, 'path');
              conePath.setAttribute('d', 'M32 32 L20.5 4.3 A30 30 0 0 1 43.5 4.3 Z');
              conePath.setAttribute('fill', 'rgba(26,115,232,0.28)');
              coneSvg.appendChild(conePath);
              const dot = document.createElement('div');
              dot.style.cssText = `position:relative;width:${spec.markerWidthPx}px;height:${spec.markerHeightPx}px;border-radius:50%;background:#1A73E8;border:3px solid #ffffff;box-shadow:0 1px 6px rgba(0,0,0,0.35);`;
              rotor.appendChild(coneSvg);
              rotor.appendChild(dot);
              iconEl.replaceChildren(rotor);
            } else {
              const iconUrl = activeModeRef.current === 'drive' ? NAV_CAR_ICON : NAV_BIKE_ICON;
              const rotor = document.createElement('div');
              rotor.className = 'nav-marker-rotor';
              rotor.style.cssText = 'display:flex;';
              const img = document.createElement('img');
              img.src = iconUrl;
              img.alt = '';
              img.draggable = false;
              img.style.cssText = `width:${spec.markerWidthPx}px;height:${spec.markerHeightPx}px;object-fit:contain;filter:drop-shadow(0 2px 5px rgba(0,0,0,0.4));`;
              rotor.appendChild(img);
              iconEl.replaceChildren(rotor);
            }
            // The camera eases to this heading; rotate the rotor relative to
            // the map's rotation so the marker points along the route on screen.
            applyMarkerRotation(heading, activeModeRef.current === 'walk' ? undefined : markerScaleFor(latestSpeedRef.current));
            cameraBearingRef.current = heading;
          };
        }
        if (cancelled) return;
        cachedStoreMarker?.remove();
        cachedStoreMarker = cachedMap.addMarker({
          lat: WORKSHOP_INFO.lat,
          lng: WORKSHOP_INFO.lng,
          iconHtml: storeMarkerHtml(),
        });
        setMapReady(true);
      } catch (error) {
        if (!cancelled) setMapError(error instanceof Error ? error.message : 'The map could not be loaded.');
      }
    };
    void boot();

    return () => {
      cancelled = true;
      clearWatch();
      unsubscribeEventsRef.current?.();
      unsubscribeEventsRef.current = null;
      cachedUserMarker?.remove();
      cachedUserMarker = null;
      if (cachedHost && cachedHost.parentElement === wrapper) wrapper.removeChild(cachedHost);
    };
  }, [applyMarkerRotation]);

  // Navigation events: upcoming turns drive the banner, leaving the route
  // triggers a re-route from the live position, arrival closes the session.
  useEffect(() => {
    if (!mapReady || !cachedMap) return;
    const unsubscribe = cachedMap.onNavigationEvent((event) => {
      if (event.type === 'turn_approaching') {
        setBanner({ instruction: event.maneuver.instruction, distance: formatMeters(event.distanceMeters), type: event.maneuver.type });
        const maneuvers = navRoute?.maneuvers || [];
        const index = maneuvers.findIndex((m) => m.instruction === event.maneuver.instruction);
        setThenManeuver(index >= 0 ? maneuvers[index + 1] || null : null);
        // Voice: pre-turn warning at the mode's announce distance, then the
        // immediate instruction close to the turn. Each stage speaks once.
        // The arrival maneuver is skipped here — the arrival event speaks it.
        const spec = MODE_SPECS[activeModeRef.current];
        const key = event.maneuver.instruction;
        const stage = event.distanceMeters <= spec.finalTurnAnnounceM ? 'final' : 'pre';
        const isArrivalManeuver = event.maneuver.type.startsWith('destination');
        if (!isArrivalManeuver && event.distanceMeters <= spec.preTurnAnnounceM && (announcedStageRef.current?.key !== key || announcedStageRef.current?.stage !== stage)) {
          announcedStageRef.current = { key, stage };
          if (voiceEnabledRef.current) {
            speak(
              turnAnnouncement(event.maneuver.type, Math.round(event.distanceMeters), stage === 'final', languageRef.current),
              { priority: stage === 'final', language: languageRef.current },
            );
          }
        }
        return;
      }
      if (event.type === 'arrived') {
        setArrived(true);
        setBanner(null);
        clearWatch();
        if (voiceEnabledRef.current) speak(ARRIVAL_SPEECH[languageRef.current], { priority: true, language: languageRef.current });
        window.setTimeout(() => exitNavigation(), 3000);
        return;
      }
      if (event.type === 'off_route') {
        // The SDK's own check uses a fixed 50 m on the raw GPS point and
        // ignores accuracy — the spec-based tick check in the GPS callback
        // governs rerouting instead, so phone noise cannot loop this.
      }
    });
    return unsubscribe;
  }, [mapReady, navRoute, exitNavigation, rerouteFrom, applyMarkerRotation]);

  // Pick up the visitor's location once the map exists for the ETA cards.
  useEffect(() => {
    if (!mapReady) return;
    let cancelled = false;
    getCurrentPosition()
      .then((user) => {
        if (cancelled) return;
        adoptUserPosition(user);
        const nav = navRef.current;
        if (nav) void fetchTravelTimes(nav, user, STORE_POS);
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady]);

  const handleLocate = () => {
    const map = cachedMap;
    if (!map) return;
    if (userPos) {
      map.panTo(userPos);
      return;
    }
    getCurrentPosition()
      .then((user) => {
        adoptUserPosition(user);
        map.panTo(user);
        const nav = navRef.current;
        if (nav) void fetchTravelTimes(nav, user, STORE_POS);
      })
      .catch(() => undefined);
  };

  const startTurnByTurn = useCallback(async (origin: LatLng) => {
    const nav = navRef.current;
    const map = cachedMap;
    if (!nav || !map) return;
    setRouteLoading(true);
    setRouteError('');
    try {
      const route = await withTimeout(nav.route({ origin, destination: storePosRef.current, mode: activeModeRef.current, maneuvers: true }), ROUTE_TIMEOUT_MS, 'Route');
      map.drawRoute(route.polyline, routeStyleFor(activeModeRef.current));
      map.fitRoute(route.polyline);
      map.startNavigation(route);
      map.updateDriverMarker({ lat: origin.lat, lng: origin.lng, icon: driverIconFor(activeModeRef.current) });
      // Walking mode: the view cone follows the phone's compass facing.
      if (activeModeRef.current === 'walk') startCompass();
      // The car marker now represents the user; the separate blue dot would
      // only duplicate it during navigation.
      cachedUserMarker?.remove();
      cachedUserMarker = null;
      const first = route.maneuvers?.[0] || null;
      navRouteRef.current = route;
      offRouteTicksRef.current = 0;
      setNavRoute(route);
      setBanner(first ? { instruction: first.instruction, distance: first.distanceText, type: first.type } : null);
      setThenManeuver(route.maneuvers?.[1] || null);
      setNavigating(true);
      trackLivePosition((position, raw) => {
        latestPosRef.current = position;
        setUserPos(position);
        map.updatePosition(position);
        // Walking cone: point along the GPS course while actually moving; the
        // compass takes over when standing still.
        if (activeModeRef.current === 'walk') {
          const course = raw.coords.heading;
          if (course !== null && course !== undefined && (raw.coords.speed ?? 0) > 0.5) {
            applyMarkerRotation(course);
          }
        }
        // GPS speed jitters by 1–2 km/h while the phone is stationary.
        // Treat sub-2 km/h movement as stopped so sitting still shows 0.
        const gpsSpeedKmh = raw.coords.speed !== null && raw.coords.speed !== undefined
          ? raw.coords.speed * 3.6
          : 0;
        setLiveSpeedKmh(gpsSpeedKmh < 2 ? 0 : gpsSpeedKmh);
        // Mode-aware deviation check per the spec: cross-track distance past
        // the mode threshold (30/20/12 m) OR a heading delta past the mode's
        // opposite-direction angle while moving, confirmed on consecutive
        // ticks (3 for vehicles, 4 for walking) before recalculating.
        // Suppressed within 30 m of the destination — GPS drift while standing
        // at the shop must not trigger reroute/arrival loops.
        const activeRoute = navRouteRef.current;
        const metersToDestination = haversineKm(position, STORE_POS) * 1000;
        const accuracyMeters = raw.coords.accuracy ?? 0;
        lastAccuracyRef.current = accuracyMeters;
        // Loop guards: skip deviation checks for a grace period after each
        // reroute, and never reroute while the user is actually getting
        // closer to the destination — GPS noise on the road must not loop
        // the "off route" banner and voice.
        const inRerouteGrace = Date.now() - lastRerouteAtRef.current < 20000;
        const previousDistance = previousDestinationDistanceRef.current;
        previousDestinationDistanceRef.current = metersToDestination;
        const makingProgress = previousDistance !== null && metersToDestination < previousDistance;
        if (activeRoute && activeRoute.polyline.length > 1 && metersToDestination > 30 && !inRerouteGrace) {
          const spec = MODE_SPECS[activeModeRef.current];
          const { distanceMeters, routeBearing } = locateOnRoute(position, activeRoute.polyline);
          const gpsHeading = raw.coords.heading;
          const speedMps = raw.coords.speed ?? 0;
          const headingDelta = gpsHeading !== null && gpsHeading !== 0 && routeBearing !== null ? angularDiff(gpsHeading, routeBearing) : 0;
          // Spec: judge deviation excluding GPS accuracy — a raw point 25 m off
          // with 30 m accuracy is still on the route. Without this, phone GPS
          // noise triggers "off route" constantly even when walking the line.
          const isDeviated = distanceMeters - accuracyMeters > spec.offRouteThresholdM;
          const isMovingOpposite = gpsHeading !== null && gpsHeading !== 0 && routeBearing !== null
            && headingDelta > spec.oppositeDeltaDeg && speedMps > spec.minOppositeSpeedMps
            && accuracyMeters < spec.offRouteThresholdM;
          // Poor GPS (accuracy above half the threshold) needs double the
          // confirmation ticks before a reroute.
          const requiredTicks = accuracyMeters > spec.offRouteThresholdM / 2 ? spec.offRouteTicks * 2 : spec.offRouteTicks;
          if (isDeviated || isMovingOpposite) {
            offRouteTicksRef.current += 1;
            if (offRouteTicksRef.current >= requiredTicks && !(isDeviated && makingProgress)) {
              offRouteTicksRef.current = 0;
              setOffRoute(true);
              void rerouteFrom(position, activeModeRef.current, isMovingOpposite && !isDeviated ? 'opposite' : 'deviation');
            }
          } else {
            offRouteTicksRef.current = 0;
            setOffRoute(false);
          }
        } else if (!inRerouteGrace) {
          offRouteTicksRef.current = 0;
          setOffRoute(false);
        }
        // Walking speed anomaly: if the user on foot moves like a vehicle,
        // suggest switching the travel mode (spoken once per detection).
        const speedMps = raw.coords.speed;
        latestSpeedRef.current = speedMps;
        if (activeModeRef.current === 'walk' && speedMps !== null && speedMps > WALK_ANOMALY_SPEED_MPS) {
          if (!speedAnomalyRef.current && voiceEnabledRef.current) speak(ANOMALY_SPEECH[languageRef.current], { priority: true, language: languageRef.current });
          setSpeedAnomaly(true);
        } else if (speedMps !== null && speedMps < 4 / 3.6) {
          setSpeedAnomaly(false);
        }
      });
    } catch (error) {
      setRouteError(error instanceof Error && error.message.includes('timed out')
        ? 'The routing service is slow right now. Please try again.'
        : 'The route could not be calculated. Check your connection and try again.');
    } finally {
      setRouteLoading(false);
    }
  }, [trackLivePosition, rerouteFrom, startCompass, applyMarkerRotation]);

  // Routed deep link (/store-map/navigation): begin turn-by-turn automatically as
  // soon as the map and the visitor's location are ready. If the position is
  // not known yet, request it once; on failure show the location prompt.
  const autoStartRef = useRef(false);
  const autoLocationRef = useRef(false);
  useEffect(() => {
    if (!startInNavigation) {
      autoStartRef.current = false;
      autoLocationRef.current = false;
      return;
    }
    if (autoStartRef.current || navigating || !mapReady) return;
    if (userPos) {
      autoStartRef.current = true;
      void startTurnByTurn(userPos);
      return;
    }
    if (autoLocationRef.current) return;
    autoLocationRef.current = true;
    getCurrentPosition()
      .then((user) => {
        adoptUserPosition(user);
        const nav = navRef.current;
        if (nav) void fetchTravelTimes(nav, user, STORE_POS);
      })
      .catch((error) => {
        setLocationNeeded(true);
        setRouteError(error instanceof Error ? error.message : 'Location is needed for directions.');
      });
  }, [startInNavigation, mapReady, userPos, navigating, startTurnByTurn, adoptUserPosition, fetchTravelTimes]);

  const handleGetDirections = async () => {
    if (navigating) {
      exitNavigation();
      return;
    }
    // iOS 13+ requires the compass permission to be requested from a user
    // gesture; this click is that gesture. Other platforms ignore it.
    const orientationApi = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<'granted' | 'denied'> };
    if (typeof orientationApi.requestPermission === 'function') {
      orientationApi.requestPermission().catch(() => undefined);
    }
    // Routed flow: the turn-by-turn view is its own page (/store-map/navigation);
    // this instance stays mounted and auto-starts once the route flips.
    if (onStartNavigation) {
      onStartNavigation();
      return;
    }
    if (userPos) {
      await startTurnByTurn(userPos);
      return;
    }
    setRouteLoading(true);
    setRouteError('');
    try {
      const user = await getCurrentPosition();
      adoptUserPosition(user);
      const nav = navRef.current;
      if (nav) void fetchTravelTimes(nav, user, STORE_POS);
      setLocationNeeded(false);
      await startTurnByTurn(user);
    } catch (error) {
      setLocationNeeded(true);
      setRouteError(error instanceof Error ? error.message : 'Location is needed for directions.');
    } finally {
      setRouteLoading(false);
    }
  };

  const arrivalTime = useMemo(() => {
    if (!navRoute) return null;
    return new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).format(
      new Date(Date.now() + navRoute.durationSeconds * 1000),
    );
  }, [navRoute]);

  // Switching the travel mode mid-navigation recalculates the route while
  // keeping the current position and the store destination untouched.
  const switchModeDuringNavigation = (mode: TravelModeKey) => {
    setActiveMode(mode);
    setSpeedAnomaly(false);
    offRouteTicksRef.current = 0;
    const origin = latestPosRef.current;
    if (origin) void rerouteFrom(origin, mode);
  };

  const BannerIcon = banner ? maneuverIcon(banner.type) : ArrowUp;

  return (
    <div className="ios-glass-canvas fixed inset-0 z-[95] flex flex-col overflow-x-hidden font-sans" role="dialog" aria-modal="true" aria-label="Visit our store">
      <header className="ios-glass-bar relative isolate flex shrink-0 items-center gap-3 overflow-hidden px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
        <button
          type="button"
          onClick={() => {
            if (navigating) {
              exitNavigation();
              return;
            }
            onClose();
          }}
          aria-label="Go back"
          className="ios-glass-pill relative z-10 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#1C1C1E] transition-transform hover:bg-white/95 active:scale-95"
        >
          <ArrowLeft className="h-5 w-5" strokeWidth={2.2} />
        </button>
        <img src={BRAND_ICON} alt="" className="relative z-10 h-9 w-9 rounded-xl object-cover ring-1 ring-black/[0.08] shadow-xs" />
        <div className="relative z-10 min-w-0">
          <h1 className="truncate text-base font-extrabold leading-tight tracking-tight text-[#1C1C1E]">ROFIK GODI CENTRE</h1>
          <p className="text-[9.5px] font-bold tracking-[0.14em] text-[#636366]">BIKE &bull; TOTO &bull; SEAT COVERS</p>
        </div>
      </header>

      <div className="relative min-h-0 flex-1">
        <div ref={hostWrapperRef} className="absolute inset-0" />
        {mapError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#F2F2F7] px-6 text-center">
            <span className="ios-icon-tile h-10 w-10 rounded-[10px] bg-[#FF3B30] text-white">
              <MapPin className="h-5 w-5" strokeWidth={2} />
            </span>
            <p className="text-sm font-bold text-[#1C1C1E]">The map could not be loaded</p>
            <p className="max-w-[280px] text-xs leading-relaxed text-[#636366]">{mapError}. Please check your connection and try again.</p>
          </div>
        )}

        {navigating && banner && !arrived && (
          <div className="absolute left-3 right-3 top-3 z-20" role="status" aria-live="assertive">
            <div className="flex items-center gap-3 rounded-2xl bg-slate-900/95 p-3.5 shadow-xl">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white">
                <BannerIcon className="h-6 w-6" strokeWidth={2.4} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-lg font-black leading-none text-white">{banner.distance}</p>
                <p className="mt-1 truncate text-[13px] font-medium text-white/90">{banner.instruction}</p>
              </div>
            </div>
            {thenManeuver && (
              <div className="mt-2 inline-flex items-center gap-2 rounded-xl bg-slate-900/85 px-3 py-1.5 text-[11px] font-bold text-white shadow-lg">
                Then
                {(() => {
                  const ThenIcon = maneuverIcon(thenManeuver.type);
                  return <ThenIcon className="h-3.5 w-3.5" strokeWidth={2.4} />;
                })()}
              </div>
            )}
          </div>
        )}

        {navigating && arrived && (
          <div className="absolute left-3 right-3 top-3 z-20" role="status">
            <div className="flex items-center gap-3 rounded-2xl bg-emerald-600 p-4 shadow-xl">
              <Flag className="h-6 w-6 shrink-0 text-white" />
              <p className="text-sm font-black text-white">You have arrived — Rofik Godi Centre</p>
            </div>
          </div>
        )}

        {navigating && (
          <div className="absolute bottom-3 left-3 z-10 flex items-baseline gap-1 rounded-xl bg-white px-3 py-2 shadow-lg" role="status" aria-label="Current speed">
            <span className="text-lg font-black leading-none text-slate-900">{liveSpeedKmh !== null ? Math.round(liveSpeedKmh) : '--'}</span>
            <span className="text-[10px] font-bold text-slate-500">km/h</span>
          </div>
        )}

        {navigating && offRoute && !arrived && (
          <div className="absolute bottom-20 left-3 right-3 z-20" role="alert">
            <div className="flex items-center gap-2.5 rounded-2xl bg-amber-500 p-3 shadow-xl">
              <TriangleAlert className="h-5 w-5 shrink-0 text-white" />
              <p className="text-xs font-bold text-white">Off route — finding a new way…</p>
            </div>
          </div>
        )}

        {navigating && speedAnomaly && !arrived && !offRoute && (
          <div className="absolute bottom-20 left-3 right-3 z-20" role="alert">
            <div className="flex flex-col gap-2 rounded-2xl bg-blue-600 p-3.5 shadow-xl">
              <p className="text-xs font-bold text-white">You are moving fast for walking mode. Switch to bike or car?</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => switchModeDuringNavigation('bike')} className="flex-1 rounded-xl bg-white/15 py-2 text-[11px] font-bold text-white transition-colors hover:bg-white/25">Use bike</button>
                <button type="button" onClick={() => switchModeDuringNavigation('drive')} className="flex-1 rounded-xl bg-white/15 py-2 text-[11px] font-bold text-white transition-colors hover:bg-white/25">Use car</button>
                <button type="button" onClick={() => setSpeedAnomaly(false)} className="rounded-xl bg-white/15 px-3 py-2 text-[11px] font-bold text-white transition-colors hover:bg-white/25">Dismiss</button>
              </div>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={handleLocate}
          aria-label="Show my location"
          className="absolute bottom-5 right-3 z-10 flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-lg transition-transform active:scale-95"
        >
          <Crosshair className="h-5 w-5" />
        </button>
      </div>

      {navigating ? (
        <section className="relative z-10 shrink-0 rounded-t-[28px] bg-white px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[0_-8px_30px_rgba(0,0,0,0.12)]">
          <div className="mx-auto flex w-full max-w-[440px] items-center justify-between gap-3">
            <button
              type="button"
              onClick={exitNavigation}
              aria-label="Exit navigation"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-800 transition-transform active:scale-95"
            >
              <X className="h-5 w-5" strokeWidth={2.4} />
            </button>
            <div className="min-w-0 flex-1 text-center">
              <p className="text-xl font-black leading-none text-emerald-600">{navRoute ? formatDuration(navRoute.durationSeconds, navRoute.durationText) : '--'}</p>
              <p className="mt-1 truncate text-[11px] font-medium text-slate-500">
                {navRoute?.distanceText || '--'}{arrivalTime ? ` • ${arrivalTime}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const next = !voiceEnabled;
                setVoiceEnabled(next);
                if (!next) window.speechSynthesis?.cancel();
              }}
              aria-label={voiceEnabled ? 'Mute voice guidance' : 'Unmute voice guidance'}
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full transition-colors ${voiceEnabled ? 'bg-[#007AFF]/12 text-[#007AFF]' : 'bg-[#F2F2F7] text-[#8E8E93]'}`}
            >
              {voiceEnabled ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
            </button>
          </div>
        </section>
      ) : (
        <section className="relative z-10 -mt-5 shrink-0 rounded-t-[28px] bg-white px-4 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[0_-8px_30px_rgba(0,0,0,0.12)]">
          <div className="mx-auto w-full max-w-[440px]">
            <div className="flex items-start gap-3">
              <img src={STORE_IMAGE} alt="Rofik Godi Centre storefront" className="h-16 w-16 shrink-0 rounded-2xl border border-[#E5E5EA] object-cover" />
              <div className="min-w-0">
                <h2 className="text-base font-black tracking-tight text-[#1C1C1E]">Rofik Godi Centre</h2>
                <p className="mt-0.5 flex items-center gap-1 text-xs text-[#636366]">
                  <Star className="h-3.5 w-3.5 fill-[#FF9500] text-[#FF9500]" />
                  <span className="font-bold text-[#1C1C1E]">{WORKSHOP_INFO.rating}</span>
                  <span className="text-[#8E8E93]">({WORKSHOP_INFO.reviewCount} reviews)</span>
                </p>
                <p className="mt-1 flex items-start gap-1.5 text-[11px] leading-snug text-[#636366]">
                  <span className="ios-icon-tile mt-0.5 h-4 w-4 rounded-[4px] bg-[#FF3B30] text-white">
                    <MapPin className="h-2.5 w-2.5" strokeWidth={2.2} />
                  </span>
                  <span>{WORKSHOP_INFO.address}</span>
                </p>
              </div>
            </div>

            {(locationNeeded || routeError) && (
              <div role="alert" className="mt-3 flex items-start gap-2.5 rounded-2xl border border-[#FF9500]/25 bg-[#FF9500]/[0.08] p-3">
                <span className="ios-icon-tile mt-0.5 h-6 w-6 rounded-[6px] bg-[#FF9500] text-white">
                  <TriangleAlert className="h-3.5 w-3.5" strokeWidth={2} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold leading-snug text-[#9A5200]">{routeError || 'Location is needed for turn-by-turn directions.'}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleGetDirections()}
                      className="rounded-full bg-[#FF9500] px-3 py-1.5 text-[10px] font-bold text-white"
                    >
                      Try again
                    </button>
                    <a
                      href={googleDirectionsUrl(activeMode, STORE_POS)}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-full border border-[#FF9500]/30 bg-white px-3 py-1.5 text-[10px] font-bold text-[#9A5200]"
                    >
                      Open in Google Maps
                    </a>
                  </div>
                </div>
              </div>
            )}

            <div className="mt-4 grid grid-cols-3 gap-2" role="tablist" aria-label="Travel mode">
              {travelModes.map(({ key, label, icon: Icon }) => {
                const leg = legs[key] || fallbackLegs?.[key] || null;
                const selected = activeMode === key;
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveMode(key)}
                    className={`flex min-h-[76px] flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-2.5 text-center transition-colors ${selected ? 'bg-[#007AFF] text-white shadow-[0_6px_16px_rgba(0,122,255,0.28)]' : 'border border-[#E5E5EA] bg-white text-[#1C1C1E]'}`}
                  >
                    <span className="flex items-center gap-1">
                      <Icon className={`h-4 w-4 ${selected ? 'text-white' : 'text-[#007AFF]'}`} />
                      <span className="text-[11px] font-bold">{label}</span>
                    </span>
                    <span className={`text-[11px] font-bold ${selected ? 'text-white' : 'text-[#1C1C1E]'}`}>{leg?.durationText || '--'}</span>
                    <span className={`text-[10px] ${selected ? 'text-white/85' : 'text-[#8E8E93]'}`}>{leg?.distanceText || '--'}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => void handleGetDirections()}
              disabled={routeLoading}
              className="group/cta mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#007AFF] py-3.5 text-sm font-bold text-white shadow-[0_8px_20px_rgba(0,122,255,0.28)] transition-all hover:bg-[#0066D6] active:scale-[0.98] disabled:opacity-70"
            >
              {routeLoading ? 'Finding route…' : 'Get Directions'}
              <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover/cta:translate-x-0.5" />
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
