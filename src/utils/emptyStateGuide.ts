import { CalendarCategory } from '../types';
import { formatLocalizedEventCategory, normalizeAppLocale } from './eventLocalization';
import i18n from '../i18n';

export interface EmptyGuideContext {
  scope: 'month' | 'week' | 'day' | 'ops';
  selectedProjectId: string | 'all';
  comparedProjectCount: number;
  selectedCategory: CalendarCategory | '전체';
  totalFilteredCount: number;
  locale?: string;
}

/**
 * 데이터가 없는 프로젝트 또는 날짜·주간·월간·공정 선택 시 화면 중앙에 표시할 미니멀 가이드 문구 생성
 */
export function getEmptyCalendarGuideText(ctx: EmptyGuideContext): string {
  const {
    scope,
    selectedProjectId,
    comparedProjectCount,
    selectedCategory,
    totalFilteredCount,
    locale,
  } = ctx;

  const lang = normalizeAppLocale(locale || i18n.language);
  const isSingleProject = comparedProjectCount < 2 && selectedProjectId !== 'all';
  const isCompareMode = comparedProjectCount >= 2;
  const isCategoryFiltered = selectedCategory !== '전체';
  const catLabel = isCategoryFiltered ? formatLocalizedEventCategory(selectedCategory, lang) : '';

  const pick = (ko: string, en: string, ja: string) =>
    lang === 'en' ? en : lang === 'ja' ? ja : ko;

  if (isSingleProject) {
    if (totalFilteredCount === 0) {
      return pick(
        '현재 선택한 프로젝트의 일정이 없습니다',
        'No events found in the selected project',
        '選択中のプロジェクトに予定はありません'
      );
    }
    if (scope === 'ops') {
      return pick(
        '현재 선택한 프로젝트의 등록된 준비 공정이 없습니다',
        'No preparation tasks registered for this project',
        '選択中のプロジェクトに登録された準備工程はありません'
      );
    }
    if (scope === 'month') {
      return pick(
        '현재 선택한 프로젝트는 이 달에 일정이 없습니다',
        'No events for this project in the selected month',
        '選択中のプロジェクトにはこの月の予定はありません'
      );
    }
    if (scope === 'week') {
      return pick(
        '현재 선택한 프로젝트는 선택한 주간에 일정이 없습니다',
        'No events for this project in the selected week',
        '選択中のプロジェクトにはこの週の予定はありません'
      );
    }
    return pick(
      '현재 선택한 프로젝트는 선택한 날짜에 일정이 없습니다',
      'No events for this project on the selected date',
      '選択中のプロジェクトにはこの日の予定はありません'
    );
  }

  if (isCompareMode) {
    if (totalFilteredCount === 0) {
      return pick(
        '현재 선택한 비교 프로젝트의 일정이 없습니다',
        'No events found in the compared projects',
        '比較対象のプロジェクトに予定はありません'
      );
    }
    if (scope === 'ops') {
      return pick(
        '비교 대상 프로젝트에 등록된 준비 공정이 없습니다',
        'No preparation tasks in the compared projects',
        '比較対象のプロジェクトに登録された準備工程はありません'
      );
    }
    if (scope === 'month') {
      return pick(
        '선택한 달에는 비교 대상 프로젝트의 일정이 없습니다',
        'No events in compared projects for this month',
        'この月には比較対象プロジェクトの予定はありません'
      );
    }
    if (scope === 'week') {
      return pick(
        '선택한 주간에는 비교 대상 프로젝트의 일정이 없습니다',
        'No events in compared projects for this week',
        'この週には比較対象プロジェクトの予定はありません'
      );
    }
    return pick(
      '선택한 날짜에는 비교 대상 프로젝트의 일정이 없습니다',
      'No events in compared projects on this date',
      'この日には比較対象プロジェクトの予定はありません'
    );
  }

  if (isCategoryFiltered) {
    if (scope === 'day') {
      return pick(
        `선택한 날짜에 '${catLabel}' 일정이 없습니다`,
        `No '${catLabel}' events on the selected date`,
        `選択した日に「${catLabel}」の予定はありません`
      );
    }
    if (scope === 'week') {
      return pick(
        `선택한 주간에 '${catLabel}' 일정이 없습니다`,
        `No '${catLabel}' events in the selected week`,
        `選択した週に「${catLabel}」の予定はありません`
      );
    }
    return pick(
      `현재 선택한 분류('${catLabel}')의 일정이 없습니다`,
      `No events found in '${catLabel}'`,
      `選択したカテゴリー「${catLabel}」の予定はありません`
    );
  }

  if (scope === 'ops') {
    return pick(
      '현재 등록된 행사 준비 공정이 없습니다',
      'No preparation tasks registered yet',
      '登録された準備工程はありません'
    );
  }
  if (scope === 'day') {
    return pick(
      '현재 선택한 날짜의 일정이 없습니다',
      'No events scheduled for this date',
      '選択した日の予定はありません'
    );
  }
  if (scope === 'week') {
    return pick(
      '현재 선택한 주간의 일정이 없습니다',
      'No events scheduled for this week',
      '選択した週の予定はありません'
    );
  }
  return pick(
    '현재 선택한 달의 일정이 없습니다',
    'No events scheduled for this month',
    '選択した月の予定はありません'
  );
}
