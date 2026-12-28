export type SupportedHolidayLang = 'ko' | 'en' | 'ja';

export type HolidayCountryCode =
  | 'KR'
  | 'ID'
  | 'JP'
  | 'US'
  | 'SG'
  | 'VN'
  | 'TH'
  | 'MY'
  | 'PH'
  | 'CN'
  | 'TW'
  | 'HK'
  | 'IN'
  | 'AE'
  | 'GB'
  | 'DE'
  | 'FR'
  | 'CH'
  | 'AU'
  | 'CA';

export interface HolidayCountryMeta {
  code: HolidayCountryCode;
  googleSlug: string;
  nameKo: string;
  nameEn: string;
  nameJa: string;
  /** Default timezones mapped to this country */
  timeZones: readonly string[];
}

export interface HolidayItem {
  id: string;
  country: HolidayCountryCode;
  /** YYYY-MM-DD */
  date: string;
  name: string;
  isObservance: boolean;
}

export const HOLIDAY_COUNTRIES: readonly HolidayCountryMeta[] = [
  {
    code: 'KR',
    googleSlug: 'south_korea',
    nameKo: '대한민국',
    nameEn: 'South Korea',
    nameJa: '韓国',
    timeZones: ['Asia/Seoul'],
  },
  {
    code: 'ID',
    googleSlug: 'indonesian',
    nameKo: '인도네시아',
    nameEn: 'Indonesia',
    nameJa: 'インドネシア',
    timeZones: ['Asia/Jakarta', 'Asia/Pontianak', 'Asia/Makassar', 'Asia/Jayapura'],
  },
  {
    code: 'JP',
    googleSlug: 'japanese',
    nameKo: '일본',
    nameEn: 'Japan',
    nameJa: '日本',
    timeZones: ['Asia/Tokyo'],
  },
  {
    code: 'US',
    googleSlug: 'usa',
    nameKo: '미국',
    nameEn: 'United States',
    nameJa: 'アメリカ',
    timeZones: [
      'America/New_York',
      'America/Chicago',
      'America/Denver',
      'America/Los_Angeles',
      'America/Anchorage',
      'America/Phoenix',
      'Pacific/Honolulu',
    ],
  },
  {
    code: 'SG',
    googleSlug: 'singapore',
    nameKo: '싱가포르',
    nameEn: 'Singapore',
    nameJa: 'シンガポール',
    timeZones: ['Asia/Singapore'],
  },
  {
    code: 'VN',
    googleSlug: 'vietnamese',
    nameKo: '베트남',
    nameEn: 'Vietnam',
    nameJa: 'ベトナム',
    timeZones: ['Asia/Ho_Chi_Minh', 'Asia/Saigon'],
  },
  {
    code: 'TH',
    googleSlug: 'thai',
    nameKo: '태국',
    nameEn: 'Thailand',
    nameJa: 'タイ',
    timeZones: ['Asia/Bangkok'],
  },
  {
    code: 'MY',
    googleSlug: 'malaysia',
    nameKo: '말레이시아',
    nameEn: 'Malaysia',
    nameJa: 'マレーシア',
    timeZones: ['Asia/Kuala_Lumpur', 'Asia/Kuching'],
  },
  {
    code: 'PH',
    googleSlug: 'philippines',
    nameKo: '필리핀',
    nameEn: 'Philippines',
    nameJa: 'フィリピン',
    timeZones: ['Asia/Manila'],
  },
  {
    code: 'CN',
    googleSlug: 'china',
    nameKo: '중국',
    nameEn: 'China',
    nameJa: '中国',
    timeZones: ['Asia/Shanghai', 'Asia/Urumqi', 'Asia/Chongqing'],
  },
  {
    code: 'TW',
    googleSlug: 'taiwan',
    nameKo: '대만',
    nameEn: 'Taiwan',
    nameJa: '台湾',
    timeZones: ['Asia/Taipei'],
  },
  {
    code: 'HK',
    googleSlug: 'hong_kong',
    nameKo: '홍콩',
    nameEn: 'Hong Kong',
    nameJa: '香港',
    timeZones: ['Asia/Hong_Kong'],
  },
  {
    code: 'IN',
    googleSlug: 'indian',
    nameKo: '인도',
    nameEn: 'India',
    nameJa: 'インド',
    timeZones: ['Asia/Kolkata', 'Asia/Calcutta'],
  },
  {
    code: 'AE',
    googleSlug: 'ae',
    nameKo: 'UAE',
    nameEn: 'United Arab Emirates',
    nameJa: 'アラブ首長国連邦',
    timeZones: ['Asia/Dubai'],
  },
  {
    code: 'GB',
    googleSlug: 'uk',
    nameKo: '영국',
    nameEn: 'United Kingdom',
    nameJa: 'イギリス',
    timeZones: ['Europe/London'],
  },
  {
    code: 'DE',
    googleSlug: 'german',
    nameKo: '독일',
    nameEn: 'Germany',
    nameJa: 'ドイツ',
    timeZones: ['Europe/Berlin', 'Europe/Busingen'],
  },
  {
    code: 'FR',
    googleSlug: 'french',
    nameKo: '프랑스',
    nameEn: 'France',
    nameJa: 'フランス',
    timeZones: ['Europe/Paris'],
  },
  {
    code: 'CH',
    googleSlug: 'ch',
    nameKo: '스위스',
    nameEn: 'Switzerland',
    nameJa: 'スイス',
    timeZones: ['Europe/Zurich'],
  },
  {
    code: 'AU',
    googleSlug: 'australian',
    nameKo: '호주',
    nameEn: 'Australia',
    nameJa: 'オーストラリア',
    timeZones: [
      'Australia/Sydney',
      'Australia/Melbourne',
      'Australia/Brisbane',
      'Australia/Perth',
      'Australia/Adelaide',
      'Australia/Darwin',
      'Australia/Hobart',
    ],
  },
  {
    code: 'CA',
    googleSlug: 'canadian',
    nameKo: '캐나다',
    nameEn: 'Canada',
    nameJa: 'カナダ',
    timeZones: [
      'America/Toronto',
      'America/Vancouver',
      'America/Edmonton',
      'America/Winnipeg',
      'America/Halifax',
      'America/St_Johns',
    ],
  },
] as const;

const COUNTRY_BY_CODE = new Map<HolidayCountryCode, HolidayCountryMeta>(
  HOLIDAY_COUNTRIES.map((c) => [c.code, c])
);

const COUNTRY_BY_TIMEZONE = new Map<string, HolidayCountryCode>();
for (const country of HOLIDAY_COUNTRIES) {
  for (const tz of country.timeZones) {
    COUNTRY_BY_TIMEZONE.set(tz, country.code);
  }
}

export function isSupportedHolidayCountry(raw: string): raw is HolidayCountryCode {
  return COUNTRY_BY_CODE.has(raw.toUpperCase() as HolidayCountryCode);
}

export function getHolidayCountryMeta(code: HolidayCountryCode): HolidayCountryMeta {
  return COUNTRY_BY_CODE.get(code) ?? HOLIDAY_COUNTRIES[0];
}

export function getLocalizedHolidayCountryName(
  code: HolidayCountryCode,
  lang: SupportedHolidayLang
): string {
  const meta = getHolidayCountryMeta(code);
  if (lang === 'en') return meta.nameEn;
  if (lang === 'ja') return meta.nameJa;
  return meta.nameKo;
}

/**
 * Infers the best matching supported holiday country from an IANA timezone name
 * without requiring browser geolocation permissions.
 */
export function detectCountryFromTimeZone(iana: string): HolidayCountryCode {
  const normalized = (iana || '').trim();
  const exact = COUNTRY_BY_TIMEZONE.get(normalized);
  if (exact) return exact;

  // Regional fallback heuristics for unlisted city aliases
  const lower = normalized.toLowerCase();
  if (lower.startsWith('america/')) return 'US';
  if (lower.startsWith('australia/')) return 'AU';
  if (lower.startsWith('europe/london') || lower.startsWith('europe/belfast')) return 'GB';
  if (lower.startsWith('asia/')) return 'KR';

  return 'KR';
}

export function sanitizeHolidayText(raw: string, maxLen = 120): string {
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function unescapeIcsValue(raw: string): string {
  return raw
    .replace(/\\n/gi, ' ')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\');
}

function parseYyyymmdd(val: string): string | null {
  const m = val.trim().match(/^(\d{4})(\d{2})(\d{2})/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function addOneDayIso(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}

function isOfficialHolidayDescription(description: string): boolean {
  const lower = description.toLowerCase();
  if (!lower) return true;

  // Explicitly recognized public / joint / substitute holidays
  const publicMarkers = [
    'public holiday',
    'national holiday',
    'bank holiday',
    'federal holiday',
    'statutory holiday',
    '공휴일',
    '법정',
    '대체',
    '임시',
    '祝日',
    '振替休日',
    '国民の休日',
    'hari libur',
    'cuti bersama',
  ];
  if (publicMarkers.some((marker) => lower.includes(marker))) {
    return true;
  }

  // Non-day-off observances (e.g. Valentine's, Halloween, Parents' Day)
  const observanceMarkers = [
    'observance',
    '기념일',
    '절기',
    '行事',
    '記念日',
    'peringatan',
  ];
  if (observanceMarkers.some((marker) => lower.includes(marker))) {
    return false;
  }

  return true;
}

/**
 * Parses Google Calendar's official public holiday `.ics` feed for a specific year.
 * Multi-day entries (exclusive DTEND) are expanded per day within the target year,
 * capped to 14 days per event to protect against malformed feeds.
 */
export function parseGoogleHolidayIcs(
  icsText: string,
  country: HolidayCountryCode,
  targetYear: number
): HolidayItem[] {
  const unfolded = icsText.replace(/\r?\n[ \t]/g, '');
  const lines = unfolded.split(/\r?\n/);

  const yearPrefix = `${targetYear}-`;
  const results: HolidayItem[] = [];
  const seenKeys = new Set<string>();

  let inEvent = false;
  let dtStart = '';
  let dtEnd = '';
  let summary = '';
  let description = '';
  let uid = '';

  const flushEvent = () => {
    if (!dtStart || !summary) return;
    const cleanName = sanitizeHolidayText(unescapeIcsValue(summary), 100);
    if (!cleanName) return;

    const cleanDesc = sanitizeHolidayText(unescapeIcsValue(description), 200);
    const isObservance = !isOfficialHolidayDescription(cleanDesc);

    const startDate = parseYyyymmdd(dtStart);
    if (!startDate) return;

    const endExclusive = dtEnd ? parseYyyymmdd(dtEnd) : null;
    let cursor = startDate;
    let guard = 0;

    while (guard < 14) {
      if (cursor.startsWith(yearPrefix)) {
        const dedupeKey = `${country}:${cursor}:${cleanName.toLowerCase()}`;
        if (!seenKeys.has(dedupeKey)) {
          seenKeys.add(dedupeKey);
          results.push({
            id: sanitizeHolidayText(`${country}-${cursor}-${uid || guard}`, 140),
            country,
            date: cursor,
            name: cleanName,
            isObservance,
          });
        }
      }
      if (!endExclusive) break;
      const next = addOneDayIso(cursor);
      if (next >= endExclusive) break;
      cursor = next;
      guard += 1;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line === 'BEGIN:VEVENT') {
      inEvent = true;
      dtStart = '';
      dtEnd = '';
      summary = '';
      description = '';
      uid = '';
      continue;
    }
    if (line === 'END:VEVENT') {
      if (inEvent) flushEvent();
      inEvent = false;
      continue;
    }
    if (!inEvent) continue;

    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0) continue;
    const head = line.slice(0, colonIdx).toUpperCase();
    const val = line.slice(colonIdx + 1);
    const propName = head.split(';')[0];

    if (propName === 'DTSTART') {
      dtStart = val;
    } else if (propName === 'DTEND') {
      dtEnd = val;
    } else if (propName === 'SUMMARY') {
      summary = val;
    } else if (propName === 'DESCRIPTION') {
      description = val;
    } else if (propName === 'UID') {
      uid = val;
    }
  }

  results.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
  return results;
}
