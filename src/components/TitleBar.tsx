import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
} from 'lucide-react';
import { useLocaleText } from '../i18n/useLocaleText';
import { CalendarViewMode } from '../types';
import {
  formatLocalizedDate,
  getLocalizedMonthLabel,
  getLocalizedWeekRangeLabel,
} from '../shared/dateUtils';
import { TopBarTooltip } from './common/TopBarTooltip';

interface TitleBarProps {
  currentYear: number;
  currentMonth: number;
  selectedDate: string;
  timeZoneSlot?: React.ReactNode;
  settingsSlot?: React.ReactNode;
  vaultSlot?: React.ReactNode;
  isSidebarOpen: boolean;
  onToggleSidebar: () => void;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  viewMode: CalendarViewMode;
  onChangeViewMode: (mode: CalendarViewMode) => void;
  onOpenCommandPalette?: () => void;
  onOpenCreateEvent?: () => void;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  currentYear,
  currentMonth,
  selectedDate,
  timeZoneSlot,
  settingsSlot,
  vaultSlot,
  isSidebarOpen,
  onToggleSidebar,
  onPrev,
  onNext,
  onToday,
  viewMode,
  onChangeViewMode,
  onOpenCommandPalette,
  onOpenCreateEvent,
}) => {
  const { t, lang, lt } = useLocaleText();
  const currentLocale = lang;

  const prevLabel =
    viewMode === 'month' || viewMode === 'ops'
      ? `${t('common.prev', '이전')} (${t('calendar.viewMonth', '월')})`
      : viewMode === 'week'
      ? `${t('common.prev', '이전')} (${t('calendar.viewWeek', '주')})`
      : `${t('common.prev', '이전')} (${t('calendar.viewDay', '일')})`;

  const nextLabel =
    viewMode === 'month' || viewMode === 'ops'
      ? `${t('common.next', '다음')} (${t('calendar.viewMonth', '월')})`
      : viewMode === 'week'
      ? `${t('common.next', '다음')} (${t('calendar.viewWeek', '주')})`
      : `${t('common.next', '다음')} (${t('calendar.viewDay', '일')})`;

  return (
    <header className="h-11 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] px-2.5 sm:px-5 flex items-center justify-between gap-2 sm:gap-3 select-none shrink-0 z-30 transition-colors duration-150">
      {/* Zone 1: 데스크톱 전용 좌측 패널 토글 및 단일 브랜드 워드마크 (모바일은 좌측 엣지 핸들/스와이프 사용) */}
      <div className="hidden md:flex items-center gap-2.5 shrink-0">
        <TopBarTooltip
          label={
            isSidebarOpen
              ? t('common.sidebarClose', '컨시어지 패널 닫기')
              : t('common.sidebarOpen', '컨시어지 패널 열기')
          }
          align="left"
        >
          <button
            type="button"
            onClick={onToggleSidebar}
            aria-expanded={isSidebarOpen}
            aria-label={
              isSidebarOpen
                ? t('common.sidebarClose', '컨시어지 패널 닫기')
                : t('common.sidebarOpen', '컨시어지 패널 열기')
            }
            className={`h-8 w-8 md:h-7 md:w-7 rounded-lg flex items-center justify-center transition-all duration-200 active:scale-90 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--border-strong)] ${
              isSidebarOpen
                ? 'bg-[var(--bg-active)]/75 md:bg-transparent md:hover:bg-[var(--bg-hover)] text-[var(--text-primary)] md:text-[var(--text-secondary)] md:hover:text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <span className="relative w-[15px] h-[15px] flex items-center justify-center">
              <PanelLeftClose
                className={`absolute inset-0 w-[15px] h-[15px] transition-all duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isSidebarOpen
                    ? 'opacity-100 scale-100 rotate-0'
                    : 'opacity-0 scale-75 -rotate-12'
                }`}
                strokeWidth={1.65}
              />
              <PanelLeftOpen
                className={`absolute inset-0 w-[15px] h-[15px] transition-all duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isSidebarOpen
                    ? 'opacity-0 scale-75 rotate-12'
                    : 'opacity-100 scale-100 rotate-0'
                }`}
                strokeWidth={1.65}
              />
            </span>
          </button>
        </TopBarTooltip>

        <span className="text-[13px] font-semibold text-[var(--text-primary)] tracking-tight whitespace-nowrap shrink-0 hidden md:inline">
          {t('common.appTitleFull', '바이브 캘린더 Vibe Calendar')}
        </span>
      </div>

      {/* Zone 2: 중앙 무테(Unboxed) 날짜 탐색 */}
      <div className="flex items-center gap-0.5 sm:gap-1 min-w-0">
        <TopBarTooltip label={prevLabel}>
          <button
            type="button"
            onClick={onPrev}
            aria-label={prevLabel}
            className="h-8 w-7 md:h-7 md:w-7 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--border-strong)]"
          >
            <ChevronLeft className="w-[15px] h-[15px]" strokeWidth={1.65} />
          </button>
        </TopBarTooltip>

        <TopBarTooltip label={t('common.today', '오늘 날짜로 이동')} shortcut="T">
          <button
            type="button"
            onClick={onToday}
            className="text-[13px] font-medium text-[var(--text-primary)] hover:opacity-80 px-1 sm:px-1.5 tracking-tight tabular-nums whitespace-nowrap truncate max-w-[54vw] sm:max-w-none transition-opacity duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--border-strong)] rounded-md"
          >
            {viewMode === 'month' && getLocalizedMonthLabel(currentYear, currentMonth, currentLocale)}
            {viewMode === 'week' &&
              `${currentYear} · ${getLocalizedWeekRangeLabel(selectedDate, currentLocale)}`}
            {viewMode === 'agenda' && formatLocalizedDate(selectedDate, currentLocale)}
            {viewMode === 'ops' &&
              `${t('calendar.viewOpsTooltip', '공정 런시트')} · ${getLocalizedMonthLabel(
                currentYear,
                currentMonth,
                currentLocale
              )}`}
          </button>
        </TopBarTooltip>

        <TopBarTooltip label={nextLabel}>
          <button
            type="button"
            onClick={onNext}
            aria-label={nextLabel}
            className="h-8 w-7 md:h-7 md:w-7 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--border-strong)]"
          >
            <ChevronRight className="w-[15px] h-[15px]" strokeWidth={1.65} />
          </button>
        </TopBarTooltip>
      </div>

      {/* Zone 3: 데스크톱 5개 정제 요소 / 모바일 핵심 3요소(검색·설정·보안) — 뷰 전환·새 일정은 모바일 하단 탭 바 담당 */}
      <div className="flex items-center gap-1.5 md:gap-2.5 shrink-0">
        {timeZoneSlot}

        {timeZoneSlot && (
          <span
            aria-hidden="true"
            className="hidden md:block h-3 w-px bg-[var(--border-subtle)] shrink-0"
          />
        )}

        <div className="hidden md:flex items-center gap-1.5 sm:gap-2 shrink-0">
          {onOpenCreateEvent && (
            <TopBarTooltip label={t('common.newEvent', '새 일정')} shortcut="N">
              <button
                type="button"
                onClick={onOpenCreateEvent}
                aria-label={t('common.newEvent', '새 일정')}
                className="h-7 w-7 rounded-lg bg-[var(--bg-hover)] hover:bg-[var(--bg-active)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-[var(--text-primary)] flex items-center justify-center transition-all duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--border-strong)]"
              >
                <Plus className="w-[15px] h-[15px]" strokeWidth={1.85} />
              </button>
            </TopBarTooltip>
          )}

          <div
            className="h-7 p-0.5 rounded-lg bg-[var(--bg-hover)] border border-[var(--border-subtle)] inline-flex items-center gap-0.5 shrink-0"
            role="tablist"
            aria-label={lt('캘린더 뷰 전환', 'Switch Calendar View', 'カレンダー表示切り替え')}
          >
            {[
              {
                mode: 'month' as const,
                label: t('calendar.viewMonth', '월'),
                tooltip: t('calendar.viewMonthTooltip', '월간 뷰 (M)'),
                shortcut: 'M',
              },
              {
                mode: 'week' as const,
                label: t('calendar.viewWeek', '주'),
                tooltip: t('calendar.viewWeekTooltip', '주간 뷰 (W)'),
                shortcut: 'W',
              },
              {
                mode: 'agenda' as const,
                label: t('calendar.viewDay', '일'),
                tooltip: t('calendar.viewDayTooltip', '일간 뷰 (D)'),
                shortcut: 'D',
              },
              {
                mode: 'ops' as const,
                label: t('calendar.viewOps', '공정'),
                tooltip: t('calendar.viewOpsTooltip', '공정 런시트 (O)'),
                shortcut: 'O',
              },
            ].map(({ mode, label, tooltip, shortcut }) => {
              const active = viewMode === mode;
              return (
                <TopBarTooltip key={mode} label={tooltip} shortcut={shortcut}>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onChangeViewMode(mode)}
                    className={`h-6 px-2 sm:px-2.5 rounded-[6px] text-[11.5px] leading-none inline-flex items-center justify-center transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--border-strong)] ${
                      active
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium shadow-xs border border-[var(--border-subtle)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-normal border border-transparent'
                    }`}
                  >
                    {label}
                  </button>
                </TopBarTooltip>
              );
            })}
          </div>
        </div>

        <span aria-hidden="true" className="hidden md:block h-3 w-px bg-[var(--border-subtle)] shrink-0" />

        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
          {onOpenCommandPalette && (
            <TopBarTooltip
              label={t('common.search', '통합 검색')}
              shortcut="⌘K"
              align="right"
            >
              <button
                type="button"
                onClick={onOpenCommandPalette}
                aria-label={t('common.search', '통합 검색 및 명령 팔레트')}
                className="h-8 w-8 md:h-7 md:w-7 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--border-strong)]"
              >
                <Search className="w-[15px] h-[15px]" strokeWidth={1.65} />
              </button>
            </TopBarTooltip>
          )}

          {settingsSlot}

          {vaultSlot}
        </div>
      </div>
    </header>
  );
};
