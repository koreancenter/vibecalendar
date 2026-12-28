import type { Express } from 'express';
import {
  getHolidayCountryMeta,
  HolidayCountryCode,
  HolidayItem,
  isSupportedHolidayCountry,
  parseGoogleHolidayIcs,
  SupportedHolidayLang,
} from '../shared/holidayCatalog';
import { apiRateLimiter, logSafeServerError } from './security';

const MIN_YEAR = 2020;
const MAX_YEAR = 2040;
const MAX_ICS_BYTES = 2 * 1024 * 1024; // 2 MB strict upper bound
const FETCH_TIMEOUT_MS = 8_000;
const SUCCESS_TTL_MS = 24 * 60 * 60 * 1000; // 24h in-memory cache
const FAILURE_TTL_MS = 5 * 60 * 1000; // 5m negative cache to avoid hammering upstream
const MAX_CACHE_ENTRIES = 240;

interface CacheEntry {
  holidays: HolidayItem[];
  sourceLang: SupportedHolidayLang;
  expiresAt: number;
  ok: boolean;
}

const holidayCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<CacheEntry>>();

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

async function fetchGoogleHolidayFeed(
  country: HolidayCountryCode,
  year: number,
  lang: SupportedHolidayLang
): Promise<CacheEntry> {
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
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });

      if (!res.ok) continue;

      const icsText = await readTextWithLimit(res, MAX_ICS_BYTES);
      if (!icsText || !icsText.includes('BEGIN:VCALENDAR')) continue;

      const parsed = parseGoogleHolidayIcs(icsText, country, year);
      if (parsed.length > 0) {
        return {
          holidays: parsed,
          sourceLang: candidateLang,
          expiresAt: Date.now() + SUCCESS_TTL_MS,
          ok: true,
        };
      }
    } catch (err) {
      logSafeServerError(`Holiday ICS fetch (${country}/${candidateLang})`, err);
    }
  }

  return {
    holidays: [],
    sourceLang: lang,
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

  const promise = fetchGoogleHolidayFeed(country, year, lang)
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
      holidays: entry.holidays,
    });
  });
}
