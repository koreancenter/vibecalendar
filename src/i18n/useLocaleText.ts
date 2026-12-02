import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import i18n, {
  normalizeSupportedLanguageTag,
  SupportedLanguageCode,
} from './index';

export function getActiveLocaleCode(explicitLocale?: string | null): SupportedLanguageCode {
  return normalizeSupportedLanguageTag(explicitLocale || i18n.language) || 'ko';
}

export function pickLocaleText(
  ko: string,
  en: string,
  ja?: string,
  explicitLocale?: string | null
): string {
  const lang = getActiveLocaleCode(explicitLocale);
  if (lang === 'en') return en;
  if (lang === 'ja') return ja ?? en;
  return ko;
}

/**
 * React hook wrapping `useTranslation` that guarantees re-rendering on language changes
 * and provides `lt(ko, en, ja?)` for inline multilingual copy alongside `t(key)`.
 */
export function useLocaleText() {
  const { t, i18n: i18nInstance } = useTranslation();
  const lang = getActiveLocaleCode(i18nInstance.language);

  const lt = useCallback(
    (ko: string, en: string, ja?: string): string => {
      if (lang === 'en') return en;
      if (lang === 'ja') return ja ?? en;
      return ko;
    },
    [lang]
  );

  return {
    t,
    i18n: i18nInstance,
    lang,
    lt,
  };
}
