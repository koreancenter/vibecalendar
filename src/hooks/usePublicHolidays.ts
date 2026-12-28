import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  detectCountryFromTimeZone,
  HolidayCountryCode,
  HolidayItem,
  isSupportedHolidayCountry,
  SupportedHolidayLang,
} from '../shared/holidayCatalog';

const STORAGE_PREFS_KEY = 'vibe_holiday_prefs_v1';
const STORAGE_CACHE_PREFIX = 'vibe_holiday_cache_v1:';
const CLIENT_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const FAILURE_RETRY_MS = 5 * 60 * 1000;

export type HolidaySelectionMode = 'auto' | 'custom';

interface StoredHolidayPrefs {
  enabled: boolean;
  mode: HolidaySelectionMode;
  selectedCountries: HolidayCountryCode[];
  includeObservances: boolean;
}

interface StoredHolidayCache {
  fetchedAt: number;
  ok: boolean;
  holidays: HolidayItem[];
}

function readPrefs(): StoredHolidayPrefs {
  const defaults: StoredHolidayPrefs = {
    enabled: true,
    mode: 'auto',
    selectedCountries: [],
    includeObservances: false,
  };
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<StoredHolidayPrefs>;
    const validCountries = Array.isArray(parsed.selectedCountries)
      ? Array.from(
          new Set(
            parsed.selectedCountries
              .map((c) => String(c || '').toUpperCase())
              .filter(isSupportedHolidayCountry)
          )
        )
      : [];
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      mode: parsed.mode === 'custom' ? 'custom' : 'auto',
      selectedCountries: validCountries,
      includeObservances: Boolean(parsed.includeObservances),
    };
  } catch {
    return defaults;
  }
}

function writePrefs(prefs: StoredHolidayPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

function buildCacheKey(
  country: HolidayCountryCode,
  year: number,
  lang: SupportedHolidayLang
): string {
  return `${STORAGE_CACHE_PREFIX}${country}:${year}:${lang}`;
}

function readCachedYear(
  country: HolidayCountryCode,
  year: number,
  lang: SupportedHolidayLang
): StoredHolidayCache | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(buildCacheKey(country, year, lang));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredHolidayCache;
    if (!parsed || typeof parsed.fetchedAt !== 'number' || !Array.isArray(parsed.holidays)) {
      return null;
    }
    const maxAge = parsed.ok ? CLIENT_CACHE_TTL_MS : FAILURE_RETRY_MS;
    if (Date.now() - parsed.fetchedAt > maxAge) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeCachedYear(
  country: HolidayCountryCode,
  year: number,
  lang: SupportedHolidayLang,
  entry: StoredHolidayCache
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(buildCacheKey(country, year, lang), JSON.stringify(entry));
  } catch {
    // ignore storage quota errors
  }
}

const inFlightClientFetches = new Map<string, Promise<HolidayItem[]>>();

async function fetchHolidaysForYear(
  country: HolidayCountryCode,
  year: number,
  lang: SupportedHolidayLang
): Promise<HolidayItem[]> {
  const cached = readCachedYear(country, year, lang);
  if (cached) {
    return cached.holidays;
  }

  const key = `${country}:${year}:${lang}`;
  const pending = inFlightClientFetches.get(key);
  if (pending) return pending;

  const task = fetch(
    `/api/holidays?country=${encodeURIComponent(country)}&year=${year}&lang=${encodeURIComponent(
      lang
    )}`,
    { method: 'GET', headers: { Accept: 'application/json' } }
  )
    .then(async (res) => {
      if (!res.ok) {
        writeCachedYear(country, year, lang, {
          fetchedAt: Date.now(),
          ok: false,
          holidays: [],
        });
        return [] as HolidayItem[];
      }
      const data = (await res.json()) as { holidays?: unknown };
      const list = Array.isArray(data.holidays)
        ? (data.holidays as HolidayItem[]).filter(
            (item) =>
              item &&
              typeof item.date === 'string' &&
              /^\d{4}-\d{2}-\d{2}$/.test(item.date) &&
              typeof item.name === 'string' &&
              item.name.trim().length > 0 &&
              isSupportedHolidayCountry(String(item.country || ''))
          )
        : [];
      writeCachedYear(country, year, lang, {
        fetchedAt: Date.now(),
        ok: true,
        holidays: list,
      });
      return list;
    })
    .catch(() => {
      writeCachedYear(country, year, lang, {
        fetchedAt: Date.now(),
        ok: false,
        holidays: [],
      });
      return [] as HolidayItem[];
    })
    .finally(() => {
      inFlightClientFetches.delete(key);
    });

  inFlightClientFetches.set(key, task);
  return task;
}

export interface UsePublicHolidaysResult {
  enabled: boolean;
  mode: HolidaySelectionMode;
  autoCountry: HolidayCountryCode;
  activeCountries: HolidayCountryCode[];
  selectedCountries: HolidayCountryCode[];
  includeObservances: boolean;
  holidaysByDate: Map<string, HolidayItem[]>;
  isLoading: boolean;
  setEnabled: (next: boolean) => void;
  setMode: (next: HolidaySelectionMode) => void;
  toggleCountry: (code: HolidayCountryCode) => void;
  setIncludeObservances: (next: boolean) => void;
  resetToAuto: () => void;
}

export function usePublicHolidays(
  viewerTimeZone: string,
  currentYear: number,
  currentMonth: number,
  lang: SupportedHolidayLang
): UsePublicHolidaysResult {
  const [prefs, setPrefs] = useState<StoredHolidayPrefs>(() => readPrefs());
  const [itemsByKey, setItemsByKey] = useState<Record<string, HolidayItem[]>>({});
  const [isLoading, setIsLoading] = useState(false);

  const autoCountry = useMemo(
    () => detectCountryFromTimeZone(viewerTimeZone),
    [viewerTimeZone]
  );

  const activeCountries = useMemo<HolidayCountryCode[]>(() => {
    if (!prefs.enabled) return [];
    if (prefs.mode === 'custom') {
      return prefs.selectedCountries;
    }
    return [autoCountry];
  }, [prefs.enabled, prefs.mode, prefs.selectedCountries, autoCountry]);

  // Include adjacent year when viewing January or December so overflow grid dates stay covered
  const targetYears = useMemo<number[]>(() => {
    const years = [currentYear];
    if (currentMonth === 0) years.unshift(currentYear - 1);
    if (currentMonth === 11) years.push(currentYear + 1);
    return years;
  }, [currentYear, currentMonth]);

  const updatePrefs = useCallback(
    (updater: (prev: StoredHolidayPrefs) => StoredHolidayPrefs) => {
      setPrefs((prev) => {
        const next = updater(prev);
        writePrefs(next);
        return next;
      });
    },
    []
  );

  const setEnabled = useCallback(
    (next: boolean) => {
      updatePrefs((prev) => ({ ...prev, enabled: next }));
    },
    [updatePrefs]
  );

  const setMode = useCallback(
    (next: HolidaySelectionMode) => {
      updatePrefs((prev) => {
        if (next === 'custom' && prev.selectedCountries.length === 0) {
          return { ...prev, mode: next, selectedCountries: [autoCountry] };
        }
        return { ...prev, mode: next };
      });
    },
    [updatePrefs, autoCountry]
  );

  const toggleCountry = useCallback(
    (code: HolidayCountryCode) => {
      updatePrefs((prev) => {
        const base =
          prev.mode === 'custom' ? prev.selectedCountries : [autoCountry];
        const exists = base.includes(code);
        const nextSelected = exists
          ? base.filter((c) => c !== code)
          : [...base, code];
        return {
          ...prev,
          enabled: true,
          mode: 'custom',
          selectedCountries: nextSelected.length > 0 ? nextSelected : [autoCountry],
        };
      });
    },
    [updatePrefs, autoCountry]
  );

  const setIncludeObservances = useCallback(
    (next: boolean) => {
      updatePrefs((prev) => ({ ...prev, includeObservances: next }));
    },
    [updatePrefs]
  );

  const resetToAuto = useCallback(() => {
    updatePrefs((prev) => ({
      ...prev,
      enabled: true,
      mode: 'auto',
    }));
  }, [updatePrefs]);

  useEffect(() => {
    if (!prefs.enabled || activeCountries.length === 0) {
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    const neededPairs: Array<{ country: HolidayCountryCode; year: number; key: string }> = [];
    for (const country of activeCountries) {
      for (const year of targetYears) {
        const key = `${country}:${year}:${lang}`;
        if (!(key in itemsByKey)) {
          neededPairs.push({ country, year, key });
        }
      }
    }

    if (neededPairs.length === 0) return;

    // Synchronously hydrate any localStorage hits before network fetch
    const immediateHits: Record<string, HolidayItem[]> = {};
    const pendingRemote: typeof neededPairs = [];

    for (const pair of neededPairs) {
      const cached = readCachedYear(pair.country, pair.year, lang);
      if (cached) {
        immediateHits[pair.key] = cached.holidays;
      } else {
        pendingRemote.push(pair);
      }
    }

    if (Object.keys(immediateHits).length > 0) {
      setItemsByKey((prev) => ({ ...prev, ...immediateHits }));
    }

    if (pendingRemote.length === 0) return;

    setIsLoading(true);
    Promise.all(
      pendingRemote.map(async (pair) => ({
        key: pair.key,
        holidays: await fetchHolidaysForYear(pair.country, pair.year, lang),
      }))
    )
      .then((results) => {
        if (cancelled) return;
        setItemsByKey((prev) => {
          const next = { ...prev };
          for (const entry of results) {
            next[entry.key] = entry.holidays;
          }
          return next;
        });
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [prefs.enabled, activeCountries, targetYears, lang, itemsByKey]);

  const holidaysByDate = useMemo<Map<string, HolidayItem[]>>(() => {
    const map = new Map<string, HolidayItem[]>();
    if (!prefs.enabled || activeCountries.length === 0) return map;

    for (const country of activeCountries) {
      for (const year of targetYears) {
        const key = `${country}:${year}:${lang}`;
        const list = itemsByKey[key];
        if (!list) continue;
        for (const item of list) {
          if (item.isObservance && !prefs.includeObservances) continue;
          const existing = map.get(item.date);
          if (existing) {
            existing.push(item);
          } else {
            map.set(item.date, [item]);
          }
        }
      }
    }

    return map;
  }, [prefs.enabled, prefs.includeObservances, activeCountries, targetYears, lang, itemsByKey]);

  return {
    enabled: prefs.enabled,
    mode: prefs.mode,
    autoCountry,
    activeCountries,
    selectedCountries: prefs.selectedCountries,
    includeObservances: prefs.includeObservances,
    holidaysByDate,
    isLoading,
    setEnabled,
    setMode,
    toggleCountry,
    setIncludeObservances,
    resetToAuto,
  };
}
