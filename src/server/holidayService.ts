import type { Express } from 'express';
import {
  getHolidayCountryMeta,
  HolidayCountryCode,
  HolidayItem,
  isSupportedHolidayCountry,
  parseGoogleHolidayIcs,
  sanitizeHolidayText,
  SupportedHolidayLang,
} from '../shared/holidayCatalog';
import { apiRateLimiter } from './security';

const MIN_YEAR = 2020;
const MAX_YEAR = 2040;
const MAX_ICS_BYTES = 2 * 1024 * 1024; // 2 MB strict upper bound
const MAX_NAGER_BYTES = 512 * 1024; // 512 KB strict upper bound
const GOOGLE_FETCH_TIMEOUT_MS = 3_500;
const NAGER_FETCH_TIMEOUT_MS = 5_000;
const GOOGLE_CIRCUIT_COOLDOWN_MS = 5 * 60 * 1000; // 5m skip when Google ICS is unreachable
const SUCCESS_TTL_MS = 24 * 60 * 60 * 1000; // 24h in-memory cache
const FAILURE_TTL_MS = 5 * 60 * 1000; // 5m negative cache
const MAX_CACHE_ENTRIES = 240;

interface CacheEntry {
  holidays: HolidayItem[];
  sourceLang: SupportedHolidayLang;
  source: 'google-ics' | 'nager-date' | 'none';
  expiresAt: number;
  ok: boolean;
}

interface NagerHolidayRaw {
  date?: unknown;
  localName?: unknown;
  name?: unknown;
  countryCode?: unknown;
  global?: unknown;
  types?: unknown;
}

const holidayCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<CacheEntry>>();
let googleCircuitOpenUntil = 0;

function normalizeLang(raw: unknown): SupportedHolidayLang {
  if (raw === 'en' || raw === 'ja' || raw === 'ko') return raw;
  return 'ko';
}

function buildGoogleHolidayIcsUrl(
  langPrefix: SupportedHolidayLang,
  googleSlug: string
): string {
  // Strictly hardcoded host/path pattern using allowlisted country slugs only
  return `https://calendar.google.com/calendar/ical/${encodeURIComponent(
    `${langPrefix}.${googleSlug}`
  )}%23holiday%40group.v.calendar.google.com/public/basic.ics`;
}

function buildNagerHolidayUrl(country: HolidayCountryCode, year: number): string {
  // Strictly hardcoded host/path pattern using allowlisted country code and validated year integer
  return `https://date.nager.at/api/v3/PublicHolidays/${year}/${encodeURIComponent(country)}`;
}

function setBoundedCacheEntry(key: string, entry: CacheEntry): void {
  if (holidayCache.has(key)) {
    holidayCache.delete(key);
  } else if (holidayCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = holidayCache.keys().next().value;
    if (oldestKey) holidayCache.delete(oldestKey);
  }
  holidayCache.set(key, entry);
}

async function readTextWithLimit(res: Response, maxBytes: number): Promise<string | null> {
  const contentLengthHeader = res.headers.get('content-length');
  if (contentLengthHeader) {
    const parsedLen = Number(contentLengthHeader);
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      return null;
    }
  }

  if (!res.body) {
    const text = await res.text();
    return text.length > maxBytes ? null : text;
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }

  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder('utf-8').decode(combined);
}

function shouldPreferLocalName(
  country: HolidayCountryCode,
  lang: SupportedHolidayLang
): boolean {
  if (lang === 'ko' && country === 'KR') return true;
  if (lang === 'ja' && country === 'JP') return true;
  if (
    lang === 'en' &&
    (country === 'US' ||
      country === 'GB' ||
      country === 'AU' ||
      country === 'CA' ||
      country === 'SG' ||
      country === 'PH')
  ) {
    return true;
  }
  return false;
}

function parseNagerHolidays(
  jsonText: string,
  country: HolidayCountryCode,
  year: number,
  lang: SupportedHolidayLang
): HolidayItem[] {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];

  const yearPrefix = `${year}-`;
  const preferLocal = shouldPreferLocalName(country, lang);
  const results: HolidayItem[] = [];
  const seenKeys = new Set<string>();

  for (let i = 0; i < raw.length; i++) {
    const item = raw[i] as NagerHolidayRaw;
    if (!item || typeof item !== 'object') continue;
    const date = typeof item.date === 'string' ? item.date.trim() : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !date.startsWith(yearPrefix)) continue;

    const rawLocal = typeof item.localName === 'string' ? item.localName : '';
    const rawName = typeof item.name === 'string' ? item.name : '';
    const chosen = preferLocal ? rawLocal || rawName : rawName || rawLocal;
    const cleanName = sanitizeHolidayText(chosen, 100);
    if (!cleanName) continue;

    const types = Array.isArray(item.types)
      ? item.types.filter((t): t is string => typeof t === 'string')
      : [];
    const isOfficialType =
      types.length === 0 ||
      types.some((t) => t === 'Public' || t === 'Bank' || t === 'National');
    const isObservance = !isOfficialType;

    const dedupeKey = `${country}:${date}:${cleanName.toLowerCase()}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    results.push({
      id: sanitizeHolidayText(`${country}-${date}-nager-${i}`, 140),
      country,
      date,
      name: cleanName,
      isObservance,
    });
  }

  results.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
  return results;
}

async function tryFetchGoogleHolidayFeed(
  country: HolidayCountryCode,
  year: number,
  lang: SupportedHolidayLang
): Promise<CacheEntry | null> {
  if (Date.now() < googleCircuitOpenUntil) {
    return null;
  }

  const meta = getHolidayCountryMeta(country);
  const langCandidates: SupportedHolidayLang[] =
    lang === 'en' ? ['en'] : [lang, 'en'];

  for (const candidateLang of langCandidates) {
    const url = buildGoogleHolidayIcsUrl(candidateLang, meta.googleSlug);
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'text/calendar, text/plain;q=0.9',
          'User-Agent': 'VibeCalendar-HolidaySync/1.0',
        },
        signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
      });

      if (!res.ok) continue;

      const icsText = await readTextWithLimit(res, MAX_ICS_BYTES);
      if (!icsText || !icsText.includes('BEGIN:VCALENDAR')) continue;

      const parsed = parseGoogleHolidayIcs(icsText, country, year);
      if (parsed.length > 0) {
        return {
          holidays: parsed,
          sourceLang: candidateLang,
          source: 'google-ics',
          expiresAt: Date.now() + SUCCESS_TTL_MS,
          ok: true,
        };
      }
    } catch {
      // Trip short circuit breaker so subsequent requests immediately use the fast fallback
      googleCircuitOpenUntil = Date.now() + GOOGLE_CIRCUIT_COOLDOWN_MS;
      console.warn(
        `[Holiday Sync] Google ICS unavailable for ${country}/${candidateLang}; falling back to Nager.Date.`
      );
      return null;
    }
  }

  return null;
}

async function tryFetchNagerHolidayFeed(
  country: HolidayCountryCode,
  year: number,
  lang: SupportedHolidayLang
): Promise<CacheEntry | null> {
  const url = buildNagerHolidayUrl(country, year);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'VibeCalendar-HolidaySync/1.0',
      },
      signal: AbortSignal.timeout(NAGER_FETCH_TIMEOUT_MS),
    });

    if (!res.ok) return null;

    const jsonText = await readTextWithLimit(res, MAX_NAGER_BYTES);
    if (!jsonText) return null;

    const parsed = parseNagerHolidays(jsonText, country, year, lang);
    if (parsed.length > 0) {
      return {
        holidays: parsed,
        sourceLang: shouldPreferLocalName(country, lang) ? lang : 'en',
        source: 'nager-date',
        expiresAt: Date.now() + SUCCESS_TTL_MS,
        ok: true,
      };
    }
  } catch {
    console.warn(`[Holiday Sync] Nager.Date fallback unavailable for ${country}/${year}.`);
  }
  return null;
}

async function fetchHolidayFeedWithFallback(
  country: HolidayCountryCode,
  year: number,
  lang: SupportedHolidayLang
): Promise<CacheEntry> {
  const googleResult = await tryFetchGoogleHolidayFeed(country, year, lang);
  if (googleResult) return googleResult;

  const nagerResult = await tryFetchNagerHolidayFeed(country, year, lang);
  if (nagerResult) return nagerResult;

  return {
    holidays: [],
    sourceLang: lang,
    source: 'none',
    expiresAt: Date.now() + FAILURE_TTL_MS,
    ok: false,
  };
}

async function getCachedHolidays(
  country: HolidayCountryCode,
  year: number,
  lang: SupportedHolidayLang
): Promise<CacheEntry> {
  const cacheKey = `${country}:${year}:${lang}`;
  const cached = holidayCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached;
  }

  const existingPromise = inFlightRequests.get(cacheKey);
  if (existingPromise) {
    return existingPromise;
  }

  const promise = fetchHolidayFeedWithFallback(country, year, lang)
    .then((entry) => {
      setBoundedCacheEntry(cacheKey, entry);
      return entry;
    })
    .finally(() => {
      inFlightRequests.delete(cacheKey);
    });

  inFlightRequests.set(cacheKey, promise);
  return promise;
}

export function registerHolidayRoutes(app: Express): void {
  app.get('/api/holidays', apiRateLimiter, async (req, res) => {
    const rawCountry = String(req.query.country ?? '').trim().toUpperCase();
    const rawYear = Number(req.query.year);
    const lang = normalizeLang(req.query.lang);

    if (!isSupportedHolidayCountry(rawCountry)) {
      res.status(400).json({ error: '지원되지 않는 국가 코드입니다.' });
      return;
    }

    if (!Number.isInteger(rawYear) || rawYear < MIN_YEAR || rawYear > MAX_YEAR) {
      res.status(400).json({ error: '조회 연도 범위가 올바르지 않습니다.' });
      return;
    }

    const entry = await getCachedHolidays(rawCountry, rawYear, lang);

    if (!entry.ok) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(502).json({
        country: rawCountry,
        year: rawYear,
        lang,
        source: entry.source,
        holidays: [],
        error: '공휴일 피드를 일시적으로 불러오지 못했습니다.',
      });
      return;
    }

    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.json({
      country: rawCountry,
      year: rawYear,
      lang: entry.sourceLang,
      source: entry.source,
      holidays: entry.holidays,
    });
  });
}
