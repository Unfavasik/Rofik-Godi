import type { UserProfile } from '../types';

export type GreetingTimePeriod = 'morning' | 'afternoon' | 'evening' | 'night_owl';

export type BaseGreetingLabel =
  | 'Good Morning'
  | 'Good Afternoon'
  | 'Good Evening'
  | 'Good Night';

export interface RiderTimeGreeting {
  period: GreetingTimePeriod;
  baseGreetingLabel: BaseGreetingLabel;
  /** The user's unique persona word from the 100-word rider dictionary (e.g., "Rider", "Night Owl", "Legend") */
  personaWord: string;
  /** Complete top-line greeting (e.g., "Good Morning, Rider" / "Good Evening, Legend" / "Good Night, Night Owl") */
  greetingLabel: string;
  riderDisplayName: string;
  riderFirstName: string;
  headlineText: string;
  /** Strictly a 6-word personalized rider note unique to the user's daily session */
  note: string;
  /** Alias for the daily session-unique 6-word rider quote */
  dailyQuote: string;
  /** Calendar day key (YYYY-MM-DD) used for daily quote rotation */
  dayKey: string;
  /** Unique session seed used to personalize quotes per user session */
  sessionSeed: string;
  /** Ordered per-user rotation of 6-word notes for this time slot */
  notesPool: readonly string[];
  accentHex: string;
  pillBgClass: string;
  pillTextClass: string;
  iconColorClass: string;
}

const RIDER_SESSION_SEED_STORAGE_KEY = 'rgc_rider_quote_session_seed_v1';
let inMemoryFallbackSessionSeed: string | null = null;

/**
 * Returns or creates a unique per-session seed so each user session receives
 * a distinct daily 6-word rider quote.
 */
export function getOrCreateRiderSessionSeed(
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null,
): string {
  const targetStorage =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined' && typeof window.sessionStorage !== 'undefined'
        ? window.sessionStorage
        : null;

  if (targetStorage) {
    try {
      const existing = targetStorage.getItem(RIDER_SESSION_SEED_STORAGE_KEY);
      if (existing && existing.trim().length > 0) {
        return existing.trim();
      }
      const generated = `sess-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      targetStorage.setItem(RIDER_SESSION_SEED_STORAGE_KEY, generated);
      return generated;
    } catch {
      // Fallback to in-memory session seed if sessionStorage is restricted
    }
  }

  if (!inMemoryFallbackSessionSeed) {
    inMemoryFallbackSessionSeed = `mem-${Math.random().toString(36).slice(2, 10)}`;
  }
  return inMemoryFallbackSessionSeed;
}

/**
 * Formats a Date into a local calendar day key (YYYY-MM-DD).
 */
export function getLocalDayKey(date: Date | number = new Date()): string {
  const d = typeof date === 'number' ? new Date(date) : date;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * 100 curated rider-style persona words (25 per time-of-day period = 100 total).
 * Each user receives a unique persona word tailored to their user seed and time period.
 */
export const RIDER_PERSONA_WORDS: Record<GreetingTimePeriod, readonly string[]> = {
  morning: [
    'Rider',
    'Cruiser',
    'Captain',
    'Voyager',
    'Explorer',
    'Trailblazer',
    'Pioneer',
    'Roadstar',
    'Champion',
    'Navigator',
    'Maverick',
    'Pathfinder',
    'Tourer',
    'Sprinter',
    'Pacer',
    'Nomad',
    'Pilot',
    'Scout',
    'Ace',
    'Legend',
    'Hero',
    'Leader',
    'Glider',
    'Strider',
    'Chaser',
  ],
  afternoon: [
    'Rider',
    'Roadstar',
    'Captain',
    'Cruiser',
    'Maverick',
    'Champion',
    'Explorer',
    'Voyager',
    'Legend',
    'Trailblazer',
    'Tourer',
    'Navigator',
    'Pacer',
    'Sprinter',
    'Pathfinder',
    'Nomad',
    'Ace',
    'Pilot',
    'Pro',
    'Chief',
    'Scout',
    'Glider',
    'Strider',
    'Hero',
    'Boss',
  ],
  evening: [
    'Rider',
    'Legend',
    'Cruiser',
    'Roadstar',
    'Captain',
    'Maverick',
    'Voyager',
    'Explorer',
    'Champion',
    'Tourer',
    'Nomad',
    'Navigator',
    'Trailblazer',
    'Pathfinder',
    'Drifter',
    'Ace',
    'Pilot',
    'Glider',
    'Pacer',
    'Hero',
    'Chief',
    'Scout',
    'Star',
    'Pro',
    'Chaser',
  ],
  night_owl: [
    'Night Owl',
    'Night Rider',
    'Moon Cruiser',
    'Star Rider',
    'Midnight Owl',
    'Night Captain',
    'Night Legend',
    'Night Voyager',
    'Moon Chaser',
    'Star Cruiser',
    'Night Maverick',
    'Midnight Pro',
    'Night Explorer',
    'Night Nomad',
    'Night Drifter',
    'Moon Rider',
    'Star Voyager',
    'Night Pilot',
    'Midnight Ace',
    'Night Tourer',
    'Star Captain',
    'Night Glider',
    'Moon Legend',
    'Night Scout',
    'Night Hero',
  ],
};

/**
 * Curated 6-word rider quotes for each time period (morning, afternoon, evening, night).
 * Every quote is strictly 6 words.
 */
export const RIDER_SIX_WORD_NOTES: Record<GreetingTimePeriod, readonly string[]> = {
  morning: [
    'Fresh morning roads await your ride',
    'Start today with pure riding comfort',
    'Crisp morning air fuels every mile',
    'Your seat is ready for sunrise',
    'Smooth morning miles bring better days',
    'Ride bright into this new morning',
    'Morning sunshine calls for smooth rides',
    'Every great ride starts this morning',
    'Sunrise streets welcome your smooth ride',
    'Early morning miles feel extra fresh',
    'Chase the sunrise with total comfort',
    'New morning horizons await every rider',
  ],
  afternoon: [
    'Stay cool on every afternoon ride',
    'Cruising smooth through bright midday streets',
    'Built for comfort under afternoon skies',
    'Keep rolling smoothly through your day',
    'Midday journeys feel effortless and cool',
    'Power through today with cushioned comfort',
    'Sunny roads deserve your best seat',
    'Enjoy smooth grip all afternoon long',
    'Bright afternoon miles need cool comfort',
    'Glide smoothly through busy midday traffic',
    'Every afternoon mile feels more balanced',
    'Ride confident under warm midday sun',
  ],
  evening: [
    'Golden evening streets welcome your ride',
    'Unwind easy on your evening commute',
    'Smooth sunset miles lead you home',
    'Cool evening breeze meets pure comfort',
    'Cruise home happy under twilight skies',
    'Sunset rides feel better in comfort',
    'Relax into your smooth evening journey',
    'Twilight roads call for effortless cruising',
    'Chasing golden horizons on evening roads',
    'Breezy sunset streets reward every rider',
    'Smooth comfort carries you home tonight',
    'Evening city lights guide your ride',
  ],
  night_owl: [
    'Quiet night roads belong to riders',
    'Late night miles feel extra smooth',
    'Ride safe under calm starlit skies',
    'Night owl riders own the street',
    'Moonlit streets await your smooth ride',
    'Cruising calm through quiet midnight hours',
    'Starlight guides every late night rider',
    'Peaceful night journeys start with comfort',
    'Midnight highways welcome every night owl',
    'Cool night air makes riding effortless',
    'Calm starlit miles bring pure focus',
    'Smooth midnight cruising under silver moonlight',
  ],
};

const VEHICLE_SIX_WORD_NOTES: Record<
  'bike' | 'scooter' | 'toto',
  Record<GreetingTimePeriod, string>
> = {
  bike: {
    morning: 'Your bike is ready for sunrise',
    afternoon: 'Smooth afternoon grip for your bike',
    evening: 'Evening streets call your bike home',
    night_owl: 'Night roads await your custom bike',
  },
  scooter: {
    morning: 'Glide easy on your morning scooter',
    afternoon: 'Breezy midday comfort for your scooter',
    evening: 'Smooth twilight cruising on your scooter',
    night_owl: 'Quiet night streets fit your scooter',
  },
  toto: {
    morning: 'All day cushion for morning trips',
    afternoon: 'Extra afternoon comfort for every passenger',
    evening: 'Smooth evening rides for every trip',
    night_owl: 'Rest easy after long night shifts',
  },
};

const PERIOD_META: Record<
  GreetingTimePeriod,
  {
    baseLabel: BaseGreetingLabel;
    accentHex: string;
    pillBgClass: string;
    pillTextClass: string;
    iconColorClass: string;
  }
> = {
  morning: {
    baseLabel: 'Good Morning',
    accentHex: '#FF9500',
    pillBgClass: 'bg-[#FF9500]/12 ring-1 ring-[#FF9500]/22',
    pillTextClass: 'text-[#B25E00]',
    iconColorClass: 'text-[#FF9500]',
  },
  afternoon: {
    baseLabel: 'Good Afternoon',
    accentHex: '#007AFF',
    pillBgClass: 'bg-[#007AFF]/10 ring-1 ring-[#007AFF]/20',
    pillTextClass: 'text-[#0062CC]',
    iconColorClass: 'text-[#007AFF]',
  },
  evening: {
    baseLabel: 'Good Evening',
    accentHex: '#5856D6',
    pillBgClass: 'bg-[#5856D6]/12 ring-1 ring-[#5856D6]/22',
    pillTextClass: 'text-[#4745B5]',
    iconColorClass: 'text-[#5856D6]',
  },
  night_owl: {
    baseLabel: 'Good Night',
    accentHex: '#AF52DE',
    pillBgClass: 'bg-[#AF52DE]/12 ring-1 ring-[#AF52DE]/24',
    pillTextClass: 'text-[#7D34A3]',
    iconColorClass: 'text-[#AF52DE]',
  },
};

/**
 * Determines the current time-of-day greeting period:
 * - Morning:   05:00 – 11:59 -> "Good Morning, <Persona>"
 * - Afternoon: 12:00 – 16:59 -> "Good Afternoon, <Persona>"
 * - Evening:   17:00 – 20:59 -> "Good Evening, <Persona>"
 * - Night Owl: 21:00 – 04:59 -> "Good Night, <Night Owl Persona>"
 */
export function getGreetingTimePeriod(date: Date | number = new Date()): GreetingTimePeriod {
  const d = typeof date === 'number' ? new Date(date) : date;
  const hour = d.getHours();

  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night_owl';
}

export function hashRiderGreetingSeed(seed: string): number {
  const clean = (seed || 'guest-rider').trim().toLowerCase();
  let h = 2166136261 >>> 0;
  for (let i = 0; i < clean.length; i++) {
    h ^= clean.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

function detectVehicleKind(vehicle?: string): 'bike' | 'scooter' | 'toto' | null {
  if (!vehicle) return null;
  const lower = vehicle.toLowerCase();
  if (lower.includes('toto') || lower.includes('rickshaw')) return 'toto';
  if (lower.includes('scooter') || lower.includes('scooty') || lower.includes('activa')) {
    return 'scooter';
  }
  if (lower.includes('bike') || lower.trim().length > 0) return 'bike';
  return null;
}

/**
 * Daily random rider-themed quote generator that returns a 6-word note
 * based on the current time of day (morning, afternoon, evening/night),
 * uniquely seeded per user session and calendar day.
 */
export function getDailyRiderQuote(options?: {
  user?: Partial<UserProfile>;
  date?: Date | number;
  sessionSeed?: string;
  step?: number;
}): {
  period: GreetingTimePeriod;
  quote: string;
  notesPool: readonly string[];
  dayKey: string;
  sessionSeed: string;
} {
  const date = options?.date ?? new Date();
  const user = options?.user;
  const step = options?.step ?? 0;
  const period = getGreetingTimePeriod(date);
  const dayKey = getLocalDayKey(date);
  const activeSessionSeed =
    options?.sessionSeed !== undefined
      ? options.sessionSeed
      : getOrCreateRiderSessionSeed();

  const rawName = user?.isGuest ? 'Guest Rider' : user?.name?.trim() || 'Rider';
  const userIdentitySeed = [
    user?.id?.trim(),
    user?.email?.trim(),
    rawName,
    user?.vehicle?.trim(),
  ]
    .filter(Boolean)
    .join('|') || 'guest-rider';

  const combinedHash = hashRiderGreetingSeed(
    `${userIdentitySeed}::${dayKey}::${period}::${activeSessionSeed}`,
  );

  const baseNotes = [...RIDER_SIX_WORD_NOTES[period]];
  const vehicleKind = detectVehicleKind(user?.vehicle);
  if (vehicleKind) {
    baseNotes.unshift(VEHICLE_SIX_WORD_NOTES[vehicleKind][period]);
  }

  const total = baseNotes.length;
  const startIndex = combinedHash % total;
  const candidateStride = ((combinedHash >>> 8) % Math.max(1, total - 1)) + 1;
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const stride = gcd(candidateStride, total) === 1 ? candidateStride : 1;

  const notesPool: string[] = [];
  for (let i = 0; i < total; i++) {
    const idx = (startIndex + i * stride) % total;
    notesPool.push(baseNotes[idx]!);
  }

  const normalizedStep = Math.abs(Math.floor(step)) % notesPool.length;
  const quote = notesPool[normalizedStep] ?? baseNotes[0]!;

  return {
    period,
    quote,
    notesPool,
    dayKey,
    sessionSeed: activeSessionSeed,
  };
}

export function buildRiderTimeGreeting(
  user?: Partial<UserProfile>,
  date: Date | number = new Date(),
  noteStep = 0,
  sessionSeed = '',
): RiderTimeGreeting {
  const period = getGreetingTimePeriod(date);
  const meta = PERIOD_META[period];
  const dayKey = getLocalDayKey(date);

  const rawName = user?.isGuest ? 'Guest Rider' : user?.name?.trim() || 'Rider';
  const firstToken = rawName.split(/\s+/)[0] || 'Rider';

  const userIdentitySeed = [
    user?.id?.trim(),
    user?.email?.trim(),
    rawName,
    user?.vehicle?.trim(),
  ]
    .filter(Boolean)
    .join('|') || 'guest-rider';

  const seedSuffix = sessionSeed ? `::${dayKey}::${sessionSeed}` : '';
  const userHash = hashRiderGreetingSeed(`${userIdentitySeed}::${period}${seedSuffix}`);

  // Select a unique persona word for this user from the 25-word period pool (100 words total across 4 periods)
  const personaList = RIDER_PERSONA_WORDS[period];
  const personaStartIdx = userHash % personaList.length;
  const personaStrideCandidate = ((userHash >>> 7) % Math.max(1, personaList.length - 1)) + 1;
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const personaStride = gcd(personaStrideCandidate, personaList.length) === 1 ? personaStrideCandidate : 1;
  const personaIdx =
    (personaStartIdx + Math.abs(Math.floor(noteStep)) * personaStride) % personaList.length;
  const personaWord = personaList[personaIdx] ?? personaList[0]!;

  const greetingLabel = `${meta.baseLabel}, ${personaWord}`;

  const dailyQuoteData = getDailyRiderQuote({
    user,
    date,
    sessionSeed,
    step: noteStep,
  });

  return {
    period,
    baseGreetingLabel: meta.baseLabel,
    personaWord,
    greetingLabel,
    riderDisplayName: rawName,
    riderFirstName: firstToken,
    headlineText: `${greetingLabel} · ${rawName}`,
    note: dailyQuoteData.quote,
    dailyQuote: dailyQuoteData.quote,
    dayKey,
    sessionSeed: dailyQuoteData.sessionSeed,
    notesPool: dailyQuoteData.notesPool,
    accentHex: meta.accentHex,
    pillBgClass: meta.pillBgClass,
    pillTextClass: meta.pillTextClass,
    iconColorClass: meta.iconColorClass,
  };
}
