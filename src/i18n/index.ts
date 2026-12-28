import { useSyncExternalStore } from 'react';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { ko } from './locales/ko';
import { en } from './locales/en';
import { ja } from './locales/ja';

export const SUPPORTED_LANGUAGES = [
  { code: 'ko', label: '한국어', shortLabel: 'KO', bcp47: 'ko-KR' },
  { code: 'en', label: 'English', shortLabel: 'EN', bcp47: 'en-US' },
  { code: 'ja', label: '日本語', shortLabel: 'JA', bcp47: 'ja-JP' },
] as const;

export type SupportedLanguageCode = (typeof SUPPORTED_LANGUAGES)[number]['code'];
export type LocalePreferenceMode = 'auto' | SupportedLanguageCode;

export const LOCALE_MODE_STORAGE_KEY = 'vibe_user_locale_mode';
export const LEGACY_LOCALE_STORAGE_KEY = 'vibe_user_locale';

export const defaultNS = 'common';
export const resources = {
  ko,
  en,
  ja,
} as const;

export function normalizeSupportedLanguageTag(
  tag?: string | null
): SupportedLanguageCode | null {
  if (!tag) return null;
  const lower = tag.trim().toLowerCase();
  if (!lower) return null;
  if (lower.startsWith('ko')) return 'ko';
  if (lower.startsWith('ja')) return 'ja';
  if (lower.startsWith('en')) return 'en';
  return null;
}

/**
 * OS 및 브라우저 기본 언어 우선순위 목록(navigator.languages -> navigator.language -> Intl)을
 * 분석해 앱 지원 로케일('ko' | 'en' | 'ja')을 자동 산출합니다.
 * 미지원 언어권 OS/브라우저의 경우 국제 표준인 'en'으로 폴백합니다.
 */
export function detectSystemLanguage(): SupportedLanguageCode {
  if (typeof navigator === 'undefined') {
    return 'ko';
  }

  const candidates: string[] = [];
  if (Array.isArray(navigator.languages)) {
    for (const lang of navigator.languages) {
      if (typeof lang === 'string' && lang.trim()) {
        candidates.push(lang);
      }
    }
  }
  if (typeof navigator.language === 'string' && navigator.language.trim()) {
    candidates.push(navigator.language);
  }
  try {
    const intlLocale = Intl.DateTimeFormat().resolvedOptions().locale;
    if (intlLocale) {
      candidates.push(intlLocale);
    }
  } catch {
    // ignore Intl fallback errors
  }

  for (const candidate of candidates) {
    const normalized = normalizeSupportedLanguageTag(candidate);
    if (normalized) return normalized;
  }

  return candidates.length > 0 ? 'en' : 'ko';
}

export function getBcp47Tag(locale?: string | null): string {
  const lang = normalizeSupportedLanguageTag(locale || i18n.language) || 'ko';
  if (lang === 'en') return 'en-US';
  if (lang === 'ja') return 'ja-JP';
  return 'ko-KR';
}

function readStoredLocaleMode(): LocalePreferenceMode {
  if (typeof window === 'undefined') return 'auto';
  try {
    const raw = window.localStorage.getItem(LOCALE_MODE_STORAGE_KEY);
    if (raw === 'auto' || raw === 'ko' || raw === 'en' || raw === 'ja') {
      return raw;
    }
  } catch {
    // ignore storage access issues
  }
  return 'auto';
}

let currentLocaleMode: LocalePreferenceMode = readStoredLocaleMode();
const modeListeners = new Set<() => void>();

function notifyModeListeners() {
  modeListeners.forEach((listener) => listener());
}

export function getLocalePreferenceMode(): LocalePreferenceMode {
  return currentLocaleMode;
}

export function resolveEffectiveLanguage(
  mode: LocalePreferenceMode = currentLocaleMode
): SupportedLanguageCode {
  return mode === 'auto' ? detectSystemLanguage() : mode;
}

export function setLocalePreferenceMode(mode: LocalePreferenceMode): void {
  currentLocaleMode = mode;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LOCALE_MODE_STORAGE_KEY, mode);
      if (mode === 'auto') {
        window.localStorage.removeItem(LEGACY_LOCALE_STORAGE_KEY);
      } else {
        window.localStorage.setItem(LEGACY_LOCALE_STORAGE_KEY, mode);
      }
    } catch {
      // ignore storage errors
    }
  }
  const targetLang = resolveEffectiveLanguage(mode);
  if (normalizeSupportedLanguageTag(i18n.language) !== targetLang) {
    void i18n.changeLanguage(targetLang);
  } else {
    syncDocumentMetadata(targetLang);
  }
  notifyModeListeners();
}

export function subscribeLocaleMode(listener: () => void): () => void {
  modeListeners.add(listener);
  return () => {
    modeListeners.delete(listener);
  };
}

const SEO_META_BY_LANG: Record<
  SupportedLanguageCode,
  { title: string; description: string; ogLocale: string }
> = {
  en: {
    title: 'Vibe Calendar – Encrypted Dual Timezone & Event Planner',
    description:
      'Plan events with dual time zones, automatic holidays, runsheets, and optional AI in an encrypted local-first calendar with real-time sharing.',
    ogLocale: 'en_US',
  },
  ko: {
    title: '바이브 캘린더 – 암호화 듀얼 타임존·행사 런시트 캘린더',
    description:
      '듀얼 타임존, 국가별 공휴일 자동 표시, 행사 런시트, AI 일정 정리를 로컬 우선 암호화 워크스페이스에서 안전하게 관리하세요.',
    ogLocale: 'ko_KR',
  },
  ja: {
    title: 'バイブカレンダー – 暗号化・デュアルタイムゾーン予定管理',
    description:
      'デュアルタイムゾーン、多国祝日表示、ランシート、AI予定整理を安全なローカル優先暗号化ワークスペースで一元管理できます。',
    ogLocale: 'ja_JP',
  },
};

function setMetaContent(selector: string, content: string): void {
  const el = document.querySelector(selector);
  if (el) {
    el.setAttribute('content', content);
  }
}

const syncDocumentMetadata = (lng?: string) => {
  if (typeof document === 'undefined') return;
  const normalized = normalizeSupportedLanguageTag(lng) || 'en';
  const meta = SEO_META_BY_LANG[normalized];

  document.documentElement.lang = normalized;
  document.title = meta.title;

  setMetaContent('meta[name="description"]', meta.description);
  setMetaContent('meta[property="og:title"]', meta.title);
  setMetaContent('meta[property="og:description"]', meta.description);
  setMetaContent('meta[property="og:locale"]', meta.ogLocale);
  setMetaContent('meta[name="twitter:title"]', meta.title);
  setMetaContent('meta[name="twitter:description"]', meta.description);

  if (typeof window !== 'undefined' && /^https?:$/i.test(window.location.protocol)) {
    const cleanPath = window.location.pathname === '' ? '/' : window.location.pathname;
    const canonicalUrl = `${window.location.origin}${cleanPath}`;
    let canonicalLink = document.querySelector('link[rel="canonical"]');
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.setAttribute('href', canonicalUrl);

    let ogUrlMeta = document.querySelector('meta[property="og:url"]');
    if (!ogUrlMeta) {
      ogUrlMeta = document.createElement('meta');
      ogUrlMeta.setAttribute('property', 'og:url');
      document.head.appendChild(ogUrlMeta);
    }
    ogUrlMeta.setAttribute('content', canonicalUrl);
  }
};

const initialLanguage = resolveEffectiveLanguage(currentLocaleMode);

void i18n.use(initReactI18next).init({
  resources: {
    ko: { translation: ko },
    en: { translation: en },
    ja: { translation: ja },
  },
  lng: initialLanguage,
  supportedLngs: ['ko', 'en', 'ja'],
  load: 'languageOnly',
  fallbackLng: {
    en: ['en'],
    ja: ['ja', 'en'],
    default: ['ko'],
  },
  defaultNS: 'translation',
  ns: ['translation'],
  interpolation: {
    escapeValue: false,
  },
});

syncDocumentMetadata(i18n.language || initialLanguage);
i18n.on('languageChanged', (nextLng) => {
  syncDocumentMetadata(nextLng);
  notifyModeListeners();
});

function syncSystemLanguageIfAuto() {
  if (currentLocaleMode !== 'auto') return;
  const nextSysLang = detectSystemLanguage();
  const currentNorm = normalizeSupportedLanguageTag(i18n.language);
  if (currentNorm !== nextSysLang) {
    void i18n.changeLanguage(nextSysLang);
  } else {
    notifyModeListeners();
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('languagechange', syncSystemLanguageIfAuto);
  window.addEventListener('storage', (e) => {
    if (e.key === LOCALE_MODE_STORAGE_KEY) {
      currentLocaleMode = readStoredLocaleMode();
      const nextLang = resolveEffectiveLanguage(currentLocaleMode);
      if (normalizeSupportedLanguageTag(i18n.language) !== nextLang) {
        void i18n.changeLanguage(nextLang);
      } else {
        notifyModeListeners();
      }
    }
  });
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      syncSystemLanguageIfAuto();
    }
  });
}

export function useLocaleMode() {
  const mode = useSyncExternalStore(
    subscribeLocaleMode,
    getLocalePreferenceMode,
    () => 'auto' as LocalePreferenceMode
  );
  const activeLang = normalizeSupportedLanguageTag(i18n.language) || resolveEffectiveLanguage(mode);
  const systemLang = detectSystemLanguage();
  return {
    mode,
    activeLang,
    systemLang,
    setMode: setLocalePreferenceMode,
  };
}

export default i18n;
