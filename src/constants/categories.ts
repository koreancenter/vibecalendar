import { CalendarCategory } from '../types';

export interface CategoryColorStyle {
  bg: string;
  text: string;
  dot: string;
  border: string;
  blockBg: string;
  blockBorder: string;
  blockText: string;
  blockHover: string;
}

/**
 * 초 럭셔리 미니멀리즘 스모크드 옵시디언 카테고리 스타일 (프로젝트 미지정 시 폴백용)
 */
export const CATEGORY_COLORS: Record<CalendarCategory, CategoryColorStyle> = {
  '업무': {
    bg: 'bg-[var(--bg-surface)]/95',
    text: 'text-[var(--text-primary)]',
    dot: 'bg-[#7aa2f7]',
    border: 'border-[#7aa2f7]/25',
    blockBg: 'bg-[var(--bg-elevated)]/95',
    blockBorder: 'border-[#7aa2f7]/25',
    blockText: 'text-[var(--text-primary)]',
    blockHover: 'hover:bg-[var(--bg-hover)]',
  },
  '방문·출장': {
    bg: 'bg-[var(--bg-surface)]/95',
    text: 'text-[var(--text-primary)]',
    dot: 'bg-[#4fd1a5]',
    border: 'border-[#4fd1a5]/25',
    blockBg: 'bg-[var(--bg-elevated)]/95',
    blockBorder: 'border-[#4fd1a5]/25',
    blockText: 'text-[var(--text-primary)]',
    blockHover: 'hover:bg-[var(--bg-hover)]',
  },
  '식사·모임': {
    bg: 'bg-[var(--bg-surface)]/95',
    text: 'text-[var(--text-primary)]',
    dot: 'bg-[#d4a359]',
    border: 'border-[#d4a359]/25',
    blockBg: 'bg-[var(--bg-elevated)]/95',
    blockBorder: 'border-[#d4a359]/25',
    blockText: 'text-[var(--text-primary)]',
    blockHover: 'hover:bg-[var(--bg-hover)]',
  },
  '개인': {
    bg: 'bg-[var(--bg-surface)]/95',
    text: 'text-[var(--text-primary)]',
    dot: 'bg-[#b497f5]',
    border: 'border-[#b497f5]/25',
    blockBg: 'bg-[var(--bg-elevated)]/95',
    blockBorder: 'border-[#b497f5]/25',
    blockText: 'text-[var(--text-primary)]',
    blockHover: 'hover:bg-[var(--bg-hover)]',
  },
  '행사·세미나': {
    bg: 'bg-[var(--bg-surface)]/95',
    text: 'text-[var(--text-primary)]',
    dot: 'bg-[#e58598]',
    border: 'border-[#e58598]/25',
    blockBg: 'bg-[var(--bg-elevated)]/95',
    blockBorder: 'border-[#e58598]/25',
    blockText: 'text-[var(--text-primary)]',
    blockHover: 'hover:bg-[var(--bg-hover)]',
  },
  '기타': {
    bg: 'bg-[var(--bg-surface)]/95',
    text: 'text-[var(--text-primary)]',
    dot: 'bg-[#94a3b8]',
    border: 'border-[var(--border-subtle)]',
    blockBg: 'bg-[var(--bg-elevated)]/95',
    blockBorder: 'border-[var(--border-strong)]',
    blockText: 'text-[var(--text-primary)]',
    blockHover: 'hover:bg-[var(--bg-hover)]',
  },
};

export const CALENDAR_CATEGORIES: CalendarCategory[] = [
  '업무',
  '방문·출장',
  '식사·모임',
  '개인',
  '행사·세미나',
  '기타',
];

export type CanonicalCategoryKey =
  | 'work'
  | 'business_trip'
  | 'meal'
  | 'personal'
  | 'event'
  | 'other';

export const CATEGORY_CANONICAL_MAP: Record<string, CanonicalCategoryKey> = {
  '업무': 'work',
  '방문·출장': 'business_trip',
  '식사·모임': 'meal',
  '개인': 'personal',
  '행사·세미나': 'event',
  '기타': 'other',
  'work': 'work',
  'business_trip': 'business_trip',
  'meal': 'meal',
  'personal': 'personal',
  'event': 'event',
  'other': 'other',
};

export function toCanonicalCategoryKey(cat?: string | null): CanonicalCategoryKey {
  if (!cat) return 'other';
  return CATEGORY_CANONICAL_MAP[cat] || 'other';
}

export function getLocalizedCategory(
  category: string,
  t: (key: string, defaultValue: string) => string
): string {
  const canonical = toCanonicalCategoryKey(category);
  return t(`calendar.categories.${canonical}`, category);
}

