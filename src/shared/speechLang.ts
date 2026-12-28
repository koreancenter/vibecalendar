/**
 * Determines the dominant spoken BCP-47 language tag ('ko-KR' | 'ja-JP' | 'en-US')
 * using weighted script density rather than naive character-count thresholds.
 *
 * Why weighted:
 * An English sentence quoting a short Korean event title such as
 * "I scheduled '학생 인터뷰' for tomorrow at 10:00 AM." contains >= 2 Hangul
 * characters, so a naive `hangulCount >= 2` check misclassifies the entire
 * sentence as Korean and causes TTS engines to read English with a Korean accent.
 */
export function detectDominantSpokenLanguageTag(
  text: string,
  fallbackLocale?: string
): 'ko-KR' | 'ja-JP' | 'en-US' {
  const clean = text.trim();
  const hangulCount = (clean.match(/[\uAC00-\uD7A3\u3130-\u318F]/g) || []).length;
  const kanaCount = (clean.match(/[\u3040-\u309F\u30A0-\u30FF]/g) || []).length;
  const hanCount = (clean.match(/[\u4E00-\u9FFF]/g) || []).length;
  const latinCount = (clean.match(/[A-Za-z]/g) || []).length;

  // Each CJK/Hangul syllable roughly corresponds to ~1.8 Latin characters in average
  // short-phrase length; require a clear lead (1.3x) before overriding the UI locale.
  const hangulWeight = hangulCount * 1.8;
  const jaWeight = kanaCount * 2.4 + (kanaCount > 0 ? hanCount * 1.6 : 0);
  const latinWeight = latinCount;

  const totalWeight = hangulWeight + jaWeight + latinWeight;

  if (totalWeight === 0) {
    if (hanCount >= 2 && (fallbackLocale || '').toLowerCase().startsWith('ja')) {
      return 'ja-JP';
    }
    return normalizeFallbackTag(fallbackLocale);
  }

  const maxSecondFor = (a: number, b: number) => Math.max(a, b, 1);
  if (latinWeight > maxSecondFor(hangulWeight, jaWeight) * 1.3 || (hangulWeight === 0 && jaWeight === 0)) {
    return 'en-US';
  }
  if (hangulWeight > maxSecondFor(latinWeight, jaWeight) * 1.3 || (latinWeight === 0 && jaWeight === 0)) {
    return 'ko-KR';
  }
  if (jaWeight > maxSecondFor(latinWeight, hangulWeight) * 1.3 || (latinWeight === 0 && hangulWeight === 0)) {
    return 'ja-JP';
  }

  return normalizeFallbackTag(fallbackLocale);
}

function normalizeFallbackTag(fallbackLocale?: string): 'ko-KR' | 'ja-JP' | 'en-US' {
  const norm = (fallbackLocale || 'ko').toLowerCase();
  if (norm.startsWith('en')) return 'en-US';
  if (norm.startsWith('ja')) return 'ja-JP';
  return 'ko-KR';
}
