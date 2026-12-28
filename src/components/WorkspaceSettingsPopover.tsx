import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Calendar,
  CalendarDays,
  CalendarRange,
  ChevronRight,
  Database,
  Download,
  FolderInput,
  Globe,
  History,
  KeyRound,
  Layers,
  LayoutGrid,
  Loader2,
  Redo2,
  RefreshCw,
  RotateCcw,
  Settings,
  Undo2,
  Upload,
  Users,
  Check,
} from 'lucide-react';
import {
  SUPPORTED_LANGUAGES,
  useLocaleMode,
  type LocalePreferenceMode,
} from '../i18n';
import { useLocaleText } from '../i18n/useLocaleText';
import {
  CalendarCategory,
  CalendarEventItem,
  CalendarViewMode,
  ProjectItem,
} from '../types';
import {
  getLocalizedMonthLabel,
  getTodayDateString,
  getWeekDays,
} from '../shared/dateUtils';
import { ReminderLeadMinutes } from '../hooks/useEventReminders';
import { useEventHistoryOptional } from '../hooks/useEventHistory';
import { formatHistoryTimestamp } from '../utils/eventHistoryDiff';
import { downloadIcsFile, generateIcsContent } from '../utils/icsExport';
import {
  exportCalendarViewToPdf,
  PdfExportScope,
  PdfThemeMode,
} from '../utils/pdfExport';
import { PWAInstallButton } from './PWAInstallButton';
import { TopBarTooltip } from './common/TopBarTooltip';
import type { LegalDrawerTab } from './vault/LegalAndColophonDrawer';
import {
  getLocalizedHolidayCountryName,
  HOLIDAY_COUNTRIES,
} from '../shared/holidayCatalog';
import type { UsePublicHolidaysResult } from '../hooks/usePublicHolidays';

const PDF_THEME_STORAGE_KEY = 'vibe_pdf_export_theme_v1';

export interface WorkspaceSettingsPopoverProps {
  reminderLeadMinutes: ReminderLeadMinutes;
  onChangeReminderLeadMinutes: (lead: ReminderLeadMinutes) => void;
  notificationSummaryLabel?: string;
  onOpenNotificationSettings?: () => void;
  onOpenExternalSync?: () => void;
  syncedAccountCount?: number;
  syncConflictCount?: number;
  isExternalSyncing?: boolean;
  onOpenApiSettings?: () => void;
  onOpenCollabHub?: () => void;
  collabRoomCount?: number;
  externalHistoryOpenRequest?: number;
  currentYear: number;
  currentMonth: number;
  selectedDate: string;
  viewMode: CalendarViewMode;
  events: CalendarEventItem[];
  projects: ProjectItem[];
  selectedProjectIds: string[];
  selectedCategory: CalendarCategory | '전체';
  onImportIcsFile?: (file: File) => void;
  onExportWorkspaceJson?: () => void;
  onImportWorkspaceJsonFile?: (file: File) => void;
  onOpenLegalDrawer: (tab: LegalDrawerTab) => void;
  onOpenLandingPage?: () => void;
  onPwaInstalled?: () => void;
  holidayPrefs?: UsePublicHolidaysResult;
  showToast: (msg: string) => void;
}

type PopoverSubView = 'main' | 'history' | 'export' | 'holidays';

export const WorkspaceSettingsPopover: React.FC<WorkspaceSettingsPopoverProps> = ({
  reminderLeadMinutes,
  onChangeReminderLeadMinutes,
  notificationSummaryLabel,
  onOpenNotificationSettings,
  onOpenExternalSync,
  syncedAccountCount = 0,
  syncConflictCount = 0,
  isExternalSyncing = false,
  onOpenApiSettings,
  onOpenCollabHub,
  collabRoomCount = 0,
  externalHistoryOpenRequest,
  currentYear,
  currentMonth,
  selectedDate,
  viewMode: _viewMode,
  events,
  projects,
  selectedProjectIds,
  selectedCategory,
  onImportIcsFile,
  onExportWorkspaceJson,
  onImportWorkspaceJsonFile,
  onOpenLegalDrawer,
  onOpenLandingPage,
  onPwaInstalled,
  holidayPrefs,
  showToast,
}) => {
  const { lang, lt } = useLocaleText();
  const { mode: localeMode, systemLang, setMode: setLocaleMode } = useLocaleMode();
  const [isOpen, setIsOpen] = useState(false);
  const [subView, setSubView] = useState<PopoverSubView>('main');
  const [exportingScope, setExportingScope] = useState<PdfExportScope | null>(null);
  const [pdfTheme, setPdfTheme] = useState<PdfThemeMode>(() => {
    try {
      const saved = localStorage.getItem(PDF_THEME_STORAGE_KEY);
      if (saved === 'obsidian' || saved === 'editorial') return saved;
    } catch {
      // ignore storage access issues
    }
    return 'obsidian';
  });

  const popoverRef = useRef<HTMLDivElement>(null);
  const icsInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);

  const historyApi = useEventHistoryOptional();
  const reversedPast = useMemo(
    () => (historyApi ? [...historyApi.past].reverse() : []),
    [historyApi]
  );

  const systemLangMeta = useMemo(
    () => SUPPORTED_LANGUAGES.find((item) => item.code === systemLang) || SUPPORTED_LANGUAGES[0],
    [systemLang]
  );

  useEffect(() => {
    if (externalHistoryOpenRequest && externalHistoryOpenRequest > 0) {
      setSubView('history');
      setIsOpen(true);
    }
  }, [externalHistoryOpenRequest]);

  useEffect(() => {
    if (!isOpen) {
      setSubView('main');
      return;
    }
    const handleOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (subView !== 'main') {
          setSubView('main');
        } else {
          setIsOpen(false);
        }
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen, subView]);

  const selectedDateEvents = useMemo(
    () => events.filter((e) => e.date === selectedDate),
    [events, selectedDate]
  );

  const monthPrefix = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;
  const monthEventsCount = useMemo(
    () => events.filter((e) => e.date.startsWith(monthPrefix)).length,
    [events, monthPrefix]
  );

  const weekDays = useMemo(() => getWeekDays(selectedDate, lang), [selectedDate, lang]);
  const weekEventsCount = useMemo(() => {
    const dateSet = new Set(weekDays.map((d) => d.date));
    return events.filter((e) => dateSet.has(e.date)).length;
  }, [events, weekDays]);

  const weekShortRange = useMemo(() => {
    const first = weekDays[0];
    const last = weekDays[6];
    return `${String(first.monthNumber).padStart(2, '0')}.${String(first.dayNumber).padStart(
      2,
      '0'
    )}–${String(last.monthNumber).padStart(2, '0')}.${String(last.dayNumber).padStart(2, '0')}`;
  }, [weekDays]);

  const handleSelectPdfTheme = (mode: PdfThemeMode) => {
    setPdfTheme(mode);
    try {
      localStorage.setItem(PDF_THEME_STORAGE_KEY, mode);
    } catch {
      // ignore storage errors
    }
  };

  const handleExportPdf = async (scope: PdfExportScope) => {
    if (exportingScope) return;
    setExportingScope(scope);
    try {
      const result = await exportCalendarViewToPdf({
        scope,
        theme: pdfTheme,
        currentYear,
        currentMonth,
        selectedDate,
        events,
        projects,
        selectedProjectIds,
        selectedCategory,
        locale: lang,
      });

      setIsOpen(false);
      const monthLabel = getLocalizedMonthLabel(currentYear, currentMonth, lang);
      const label =
        scope === 'month'
          ? lt(`${monthLabel} 월간 일정표`, `${monthLabel} Monthly Schedule`, `${monthLabel} 月間スケジュール`)
          : scope === 'week'
          ? lt(`주간 타임라인 (${weekShortRange})`, `Weekly Timeline (${weekShortRange})`, `週間タイムライン (${weekShortRange})`)
          : lt('월간 · 주간 통합 브리프', 'Monthly & Weekly Brief', '月間・週間統合ブリーフ');
      showToast(
        lt(
          `${label} PDF (${result.pageCount}p · ${result.eventCount}건)가 다운로드되었습니다.`,
          `${label} PDF (${result.pageCount}p · ${result.eventCount} events) downloaded.`,
          `${label} PDF（${result.pageCount}p・${result.eventCount}件）をダウンロードしました。`
        )
      );
    } catch {
      showToast(
        lt(
          'PDF 생성 중 문제가 발생했습니다. 잠시 후 다시 시도해 주세요.',
          'Failed to generate PDF. Please try again shortly.',
          'PDFの生成中に問題が発生しました。しばらくしてから再試行してください。'
        )
      );
    } finally {
      setExportingScope(null);
    }
  };

  const handleExportSelectedDateIcs = () => {
    if (selectedDateEvents.length === 0) {
      showToast(
        lt(
          `${selectedDate}에 등록된 일정이 없습니다.`,
          `No events scheduled on ${selectedDate}.`,
          `${selectedDate}に登録された予定はありません。`
        )
      );
      setIsOpen(false);
      return;
    }
    const icsString = generateIcsContent(
      selectedDateEvents,
      lt(`${selectedDate} 일정`, `${selectedDate} Schedule`, `${selectedDate} 予定`)
    );
    downloadIcsFile(`calendar-${selectedDate}.ics`, icsString);
    setIsOpen(false);
    showToast(
      lt(
        `${selectedDate} 일정 ${selectedDateEvents.length}건이 iCal(.ics) 파일로 다운로드되었습니다.`,
        `Downloaded ${selectedDateEvents.length} events for ${selectedDate} as iCal (.ics).`,
        `${selectedDate}の予定${selectedDateEvents.length}件をiCal(.ics)でダウンロードしました。`
      )
    );
  };

  const handleExportAllIcs = () => {
    if (events.length === 0) {
      showToast(
        lt(
          '내보낼 일정이 없습니다.',
          'There are no events to export.',
          'エクスポートする予定がありません。'
        )
      );
      setIsOpen(false);
      return;
    }
    const icsString = generateIcsContent(
      events,
      lt('바이브 캘린더 전체 일정', 'Vibe Calendar All Events', 'Vibe Calendar 全予定')
    );
    const todayStr = getTodayDateString();
    downloadIcsFile(`calendar-all-${todayStr}.ics`, icsString);
    setIsOpen(false);
    showToast(
      lt(
        `전체 ${events.length}건의 일정이 iCal(.ics) 파일로 다운로드되었습니다.`,
        `Downloaded all ${events.length} events as iCal (.ics).`,
        `全${events.length}件の予定をiCal(.ics)でダウンロードしました。`
      )
    );
  };

  const hasSyncAlert = syncConflictCount > 0;
  const settingsTooltip = lt('워크스페이스 설정', 'Workspace Settings', 'ワークスペース設定');

  return (
    <div ref={popoverRef} className="relative flex items-center shrink-0">
      <input
        ref={icsInputRef}
        type="file"
        accept=".ics,text/calendar"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file && onImportIcsFile) {
            onImportIcsFile(file);
            setIsOpen(false);
          }
        }}
      />
      <input
        ref={jsonInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file && onImportWorkspaceJsonFile) {
            onImportWorkspaceJsonFile(file);
            setIsOpen(false);
          }
        }}
      />

      <TopBarTooltip label={settingsTooltip} align="right" disabled={isOpen}>
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-label={settingsTooltip}
          aria-expanded={isOpen}
          className={`relative h-8 w-8 sm:h-7 sm:w-7 rounded-lg flex items-center justify-center transition-colors duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--border-strong)] ${
            isOpen
              ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
          }`}
        >
          <Settings
            className={`w-[15px] h-[15px] ${isExternalSyncing ? 'animate-spin' : ''}`}
            strokeWidth={1.65}
          />
          {hasSyncAlert && (
            <span
              aria-hidden="true"
              className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-amber-400"
            />
          )}
        </button>
      </TopBarTooltip>

      {isOpen && (
        <div
          role="dialog"
          aria-label={lt('워크스페이스 통합 설정', 'Workspace Settings', 'ワークスペース統合設定')}
          style={{ background: 'var(--glass-popover-bg)' }}
          className="luxury-glass-border absolute right-0 top-full mt-2 w-[328px] max-w-[calc(100vw-1.5rem)] max-h-[min(640px,calc(100dvh-64px))] overflow-y-auto rounded-xl backdrop-blur-xl backdrop-saturate-150 shadow-[0_24px_56px_-12px_rgba(0,0,0,0.45),0_8px_20px_-4px_rgba(0,0,0,0.22)] z-50 text-xs text-[var(--text-primary)] select-none"
        >
          {subView === 'main' && (
            <div className="divide-y divide-[var(--border-subtle)]">
              {/* 1. Language (Auto / KO / EN / JA) */}
              <div className="px-3.5 py-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                    {lt('표시 언어', 'Language', '表示言語')}
                  </span>
                  <div
                    className="grid grid-cols-4 gap-0.5 p-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-hover)]"
                    role="group"
                    aria-label={lt('언어 선택', 'Select Language', '言語を選択')}
                  >
                    {(
                      [
                        { code: 'auto', label: lt('자동', 'Auto', '自動') },
                        { code: 'ko', label: 'KO' },
                        { code: 'en', label: 'EN' },
                        { code: 'ja', label: 'JA' },
                      ] as const satisfies ReadonlyArray<{ code: LocalePreferenceMode; label: string }>
                    ).map((opt) => {
                      const active = localeMode === opt.code;
                      return (
                        <button
                          key={opt.code}
                          type="button"
                          onClick={() => setLocaleMode(opt.code)}
                          className={`px-2 py-1 rounded-md text-[11px] font-mono tabular-nums transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold shadow-xs border border-[var(--border-subtle)]'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                {localeMode === 'auto' && (
                  <p className="text-[10px] text-[var(--text-muted)] text-right tabular-nums">
                    {lt(
                      `OS·브라우저 자동 연동 (${systemLangMeta.label})`,
                      `Synced with OS/Browser (${systemLangMeta.label})`,
                      `OS・ブラウザ自動連動（${systemLangMeta.label}）`
                    )}
                  </p>
                )}
              </div>

              {/* 2. Alerts & Integrations */}
              <div className="py-1.5">
                <div className="px-3.5 py-2 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1.5 whitespace-nowrap">
                      <Bell className="w-3 h-3 shrink-0" />
                      <span>{lt('임박 일정 로컬 알림', 'Local Event Reminders', '予定ローカル通知')}</span>
                    </span>
                    <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums truncate max-w-[132px]">
                      {notificationSummaryLabel ||
                        (reminderLeadMinutes === 0
                          ? lt('꺼짐', 'Off', 'オフ')
                          : lt(
                              `${reminderLeadMinutes}분 전`,
                              `${reminderLeadMinutes}m before`,
                              `${reminderLeadMinutes}分前`
                            ))}
                    </span>
                  </div>

                  <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-hover)]">
                    {(
                      [
                        { value: 0, label: lt('꺼짐', 'Off', 'オフ') },
                        { value: 10, label: lt('10분', '10m', '10分') },
                        { value: 15, label: lt('15분', '15m', '15分') },
                        { value: 30, label: lt('30분', '30m', '30分') },
                      ] as const
                    ).map((opt) => {
                      const selected = reminderLeadMinutes === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => onChangeReminderLeadMinutes(opt.value)}
                          className={`py-1 rounded-md text-[11px] tabular-nums transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                            selected
                              ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium shadow-xs border border-[var(--border-subtle)]'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {onOpenNotificationSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      onOpenNotificationSettings();
                    }}
                    className="w-full px-3.5 py-2 flex items-center justify-between hover:bg-[var(--bg-hover)] text-[var(--text-primary)] transition-colors duration-150 cursor-pointer whitespace-nowrap"
                  >
                    <span className="flex items-center gap-2">
                      <Bell className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                      <span>{lt('고급 리드타임 설정', 'Advanced Alert Timing', '詳細リマインド設定')}</span>
                    </span>
                    <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                      B
                    </span>
                  </button>
                )}

                {onOpenExternalSync && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      onOpenExternalSync();
                    }}
                    className="w-full px-3.5 py-2 flex items-center justify-between hover:bg-[var(--bg-hover)] text-[var(--text-primary)] transition-colors duration-150 cursor-pointer whitespace-nowrap"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <RefreshCw
                        className={`w-3.5 h-3.5 shrink-0 ${
                          syncConflictCount > 0
                            ? 'text-amber-500'
                            : 'text-[var(--text-secondary)]'
                        } ${isExternalSyncing ? 'animate-spin' : ''}`}
                      />
                      <span className="truncate">
                        {lt(
                          '외부 캘린더 · CalDAV 동기화',
                          'External Calendar · CalDAV Sync',
                          '外部カレンダー・CalDAV同期'
                        )}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[var(--text-muted)] tabular-nums shrink-0">
                      {syncConflictCount > 0 ? (
                        <span className="text-amber-500">
                          {lt(`충돌 ${syncConflictCount}`, `${syncConflictCount} conflicts`, `競合 ${syncConflictCount}`)}
                        </span>
                      ) : syncedAccountCount > 0 ? (
                        <span>
                          {lt(`${syncedAccountCount}개 연결`, `${syncedAccountCount} linked`, `${syncedAccountCount}件連携`)}
                        </span>
                      ) : null}
                      <span>S</span>
                    </span>
                  </button>
                )}

                {holidayPrefs && (
                  <button
                    type="button"
                    onClick={() => setSubView('holidays')}
                    className="w-full px-3.5 py-2 flex items-center justify-between hover:bg-[var(--bg-hover)] text-[var(--text-primary)] transition-colors duration-150 cursor-pointer whitespace-nowrap"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Globe className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                      <span className="truncate">
                        {lt('국가별 공휴일 표시', 'Public Holidays', '祝日自動表示')}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[var(--text-muted)] tabular-nums shrink-0">
                      <span>
                        {!holidayPrefs.enabled
                          ? lt('꺼짐', 'Off', 'オフ')
                          : holidayPrefs.mode === 'auto'
                          ? `${lt('자동', 'Auto', '自動')} · ${holidayPrefs.autoCountry}`
                          : holidayPrefs.activeCountries.slice(0, 2).join('·') +
                            (holidayPrefs.activeCountries.length > 2
                              ? `+${holidayPrefs.activeCountries.length - 2}`
                              : '')}
                      </span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </button>
                )}

                {onOpenApiSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      onOpenApiSettings();
                    }}
                    className="w-full px-3.5 py-2 flex items-center justify-between hover:bg-[var(--bg-hover)] text-[var(--text-primary)] transition-colors duration-150 cursor-pointer whitespace-nowrap"
                  >
                    <span className="flex items-center gap-2">
                      <KeyRound className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                      <span>{lt('Cloud AI API 설정', 'Cloud AI API Settings', 'Cloud AI API設定')}</span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                  </button>
                )}
              </div>

              {/* 3. Tools & Sharing */}
              <div className="py-1.5">
                {onOpenCollabHub && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      onOpenCollabHub();
                    }}
                    className="w-full px-3.5 py-2 flex items-center justify-between hover:bg-[var(--bg-hover)] text-[var(--text-primary)] transition-colors duration-150 cursor-pointer whitespace-nowrap"
                  >
                    <span className="flex items-center gap-2">
                      <Users className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                      <span>{lt('라이브 협업 · SharePass', 'Live Collab · SharePass', 'ライブ共同編集・SharePass')}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[var(--text-muted)] tabular-nums shrink-0">
                      {collabRoomCount > 0 && <span>{collabRoomCount}</span>}
                      <span>R</span>
                    </span>
                  </button>
                )}

                {historyApi && (
                  <button
                    type="button"
                    onClick={() => setSubView('history')}
                    className="w-full px-3.5 py-2 flex items-center justify-between hover:bg-[var(--bg-hover)] text-[var(--text-primary)] transition-colors duration-150 cursor-pointer whitespace-nowrap"
                  >
                    <span className="flex items-center gap-2">
                      <History className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                      <span>{lt('일정 변경 히스토리', 'Event Change History', '予定変更履歴')}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[var(--text-muted)] tabular-nums shrink-0">
                      {historyApi.past.length > 0 && <span>{historyApi.past.length}</span>}
                      <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setSubView('export')}
                  className="w-full px-3.5 py-2 flex items-center justify-between hover:bg-[var(--bg-hover)] text-[var(--text-primary)] transition-colors duration-150 cursor-pointer whitespace-nowrap"
                >
                  <span className="flex items-center gap-2">
                    <Download className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                    <span>{lt('캘린더 내보내기 (ICS/PDF)', 'Export Calendar (ICS/PDF)', 'カレンダー書き出し (ICS/PDF)')}</span>
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                </button>

                <div className="px-0.5 empty:hidden">
                  <PWAInstallButton
                    variant="menu"
                    onInstalled={() => {
                      setIsOpen(false);
                      onPwaInstalled?.();
                    }}
                  />
                </div>
              </div>

              {/* 4. Compact Legal Footer */}
              <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 text-[11px] text-[var(--text-muted)]">
                <a
                  href="/about"
                  onClick={(e) => {
                    if (onOpenLandingPage) {
                      e.preventDefault();
                      setIsOpen(false);
                      onOpenLandingPage();
                    }
                  }}
                  className="hover:text-[var(--text-primary)] underline-offset-4 hover:underline transition-colors cursor-pointer whitespace-nowrap"
                >
                  {lt('소개', 'About', '紹介')}
                </a>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onOpenLegalDrawer('disclaimer');
                  }}
                  className="hover:text-[var(--text-primary)] underline-offset-4 hover:underline transition-colors cursor-pointer whitespace-nowrap"
                >
                  {lt('면책고지', 'Disclaimer', '免責事項')}
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onOpenLegalDrawer('privacy');
                  }}
                  className="hover:text-[var(--text-primary)] underline-offset-4 hover:underline transition-colors cursor-pointer whitespace-nowrap"
                >
                  {lt('개인정보', 'Privacy', 'プライバシー')}
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onOpenLegalDrawer('opensource');
                  }}
                  className="hover:text-[var(--text-primary)] underline-offset-4 hover:underline transition-colors cursor-pointer whitespace-nowrap"
                >
                  {lt('오픈소스', 'Open Source', 'オープンソース')}
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onOpenLegalDrawer('colophon');
                  }}
                  className="hover:text-[var(--text-primary)] underline-offset-4 hover:underline transition-colors cursor-pointer whitespace-nowrap"
                >
                  {lt('제작 노트', 'Colophon', '制作ノート')}
                </button>
              </div>
            </div>
          )}

          {subView === 'history' && historyApi && (
            <div>
              <div className="px-3 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setSubView('main')}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)] hover:opacity-80 transition-opacity cursor-pointer whitespace-nowrap"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{lt('일정 변경 히스토리', 'Event Change History', '予定変更履歴')}</span>
                </button>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    disabled={!historyApi.canUndo}
                    onClick={() => historyApi.undoStep()}
                    aria-label={lt('한 단계 되돌리기', 'Undo One Step', '1つ元に戻す')}
                    title={lt('한 단계 되돌리기 (⌘Z)', 'Undo (⌘Z)', '元に戻す (⌘Z)')}
                    className="h-8 w-8 sm:h-6 sm:w-6 rounded-md flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-30 transition-colors cursor-pointer disabled:cursor-default"
                  >
                    <Undo2 className="w-3.5 h-3.5" strokeWidth={1.7} />
                  </button>
                  <button
                    type="button"
                    disabled={!historyApi.canRedo}
                    onClick={() => historyApi.redoStep()}
                    aria-label={lt('다시 실행', 'Redo', 'やり直し')}
                    title={lt('다시 실행 (⌘⇧Z)', 'Redo (⌘⇧Z)', 'やり直し (⌘⇧Z)')}
                    className="h-8 w-8 sm:h-6 sm:w-6 rounded-md flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-30 transition-colors cursor-pointer disabled:cursor-default"
                  >
                    <Redo2 className="w-3.5 h-3.5" strokeWidth={1.7} />
                  </button>
                  {(historyApi.past.length > 0 || historyApi.future.length > 0) && (
                    <button
                      type="button"
                      onClick={() => historyApi.clearHistory()}
                      className="ml-0.5 h-6 px-1.5 rounded-md text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {lt('비우기', 'Clear', '消去')}
                    </button>
                  )}
                </div>
              </div>

              {reversedPast.length === 0 ? (
                <div className="py-8 px-4 text-center text-xs text-[var(--text-muted)]">
                  {lt('기록된 일정 변경 내역이 없습니다', 'No recorded event changes yet', '記録された予定変更履歴はありません')}
                </div>
              ) : (
                <div className="max-h-72 overflow-y-auto p-1.5 space-y-0.5">
                  {reversedPast.map((entry, idx) => {
                    const stepsToUndo = idx + 1;
                    return (
                      <div
                        key={entry.id}
                        className="px-2.5 py-2 rounded-lg hover:bg-[var(--bg-hover)] flex items-center justify-between gap-2.5 transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs text-[var(--text-primary)] font-medium truncate">
                            {entry.label}
                          </p>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] truncate">
                            <span className="font-mono tabular-nums shrink-0">
                              {formatHistoryTimestamp(entry.timestamp, lang)}
                            </span>
                            {entry.detail && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="truncate">{entry.detail}</span>
                              </>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => historyApi.revertToEntry(entry.id)}
                          className="h-6 px-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-hover)] hover:bg-[var(--bg-active)] text-[11px] text-[var(--text-primary)] inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <RotateCcw className="w-2.5 h-2.5 shrink-0" strokeWidth={1.8} />
                          <span>
                            {stepsToUndo === 1
                              ? lt('되돌리기', 'Revert', '戻す')
                              : lt(`${stepsToUndo}단계`, `${stepsToUndo} steps`, `${stepsToUndo}段階`)}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="px-3 py-1.5 border-t border-[var(--border-subtle)] flex items-center justify-between text-[10px] font-mono text-[var(--text-muted)] tabular-nums">
                <span>{lt('⌘Z 단계별 되돌리기', '⌘Z Step Undo', '⌘Z 段階的に元に戻す')}</span>
                <span>{lt('⌘⇧Z 다시 실행', '⌘⇧Z Redo', '⌘⇧Z やり直し')}</span>
              </div>
            </div>
          )}

          {subView === 'export' && (
            <div>
              <div className="px-3 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setSubView('main')}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)] hover:opacity-80 transition-opacity cursor-pointer whitespace-nowrap"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{lt('캘린더 내보내기 · 백업', 'Export · Backup', '書き出し・バックアップ')}</span>
                </button>

                <div className="flex items-center gap-0.5 p-0.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-hover)]">
                  <button
                    type="button"
                    onClick={() => handleSelectPdfTheme('obsidian')}
                    className={`px-1.5 h-4.5 rounded text-[10px] transition-colors cursor-pointer whitespace-nowrap ${
                      pdfTheme === 'obsidian'
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {lt('다크', 'Dark', 'ダーク')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectPdfTheme('editorial')}
                    className={`px-1.5 h-4.5 rounded text-[10px] transition-colors cursor-pointer whitespace-nowrap ${
                      pdfTheme === 'editorial'
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {lt('화이트', 'Light', 'ライト')}
                  </button>
                </div>
              </div>

              <div className="p-2 space-y-1">
                <span className="px-2 pt-1 block text-[10px] font-medium text-[var(--text-muted)]">
                  {lt('일정 리포트 · PDF', 'Schedule Report · PDF', '予定レポート・PDF')}
                </span>
                <button
                  type="button"
                  onClick={() => void handleExportPdf('month')}
                  disabled={Boolean(exportingScope)}
                  className="w-full px-2.5 py-1.5 rounded-[7px] hover:bg-[var(--bg-hover)] text-left flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {exportingScope === 'month' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    ) : (
                      <LayoutGrid className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                    )}
                    <span className="text-xs truncate">
                      {lt('월간 일정표 PDF', 'Monthly Calendar PDF', '月間スケジュール PDF')}
                    </span>
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                    {monthEventsCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleExportPdf('week')}
                  disabled={Boolean(exportingScope)}
                  className="w-full px-2.5 py-1.5 rounded-[7px] hover:bg-[var(--bg-hover)] text-left flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {exportingScope === 'week' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    ) : (
                      <CalendarRange className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                    )}
                    <span className="text-xs truncate">
                      {lt('주간 타임라인 PDF', 'Weekly Timeline PDF', '週間タイムライン PDF')}
                    </span>
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                    {weekEventsCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleExportPdf('both')}
                  disabled={Boolean(exportingScope)}
                  className="w-full px-2.5 py-1.5 rounded-[7px] hover:bg-[var(--bg-hover)] text-left flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {exportingScope === 'both' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    ) : (
                      <Layers className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                    )}
                    <span className="text-xs truncate">
                      {lt('월간 · 주간 통합본 PDF', 'Monthly & Weekly Combined PDF', '月間・週間統合版 PDF')}
                    </span>
                  </span>
                  <span className="text-[10px] font-mono text-[var(--text-muted)]">A4</span>
                </button>

                <div className="my-1.5 border-t border-[var(--border-subtle)]" />
                <span className="px-2 block text-[10px] font-medium text-[var(--text-muted)]">
                  {lt('캘린더 파일 · ICS', 'Calendar File · ICS', 'カレンダーファイル・ICS')}
                </span>

                <button
                  type="button"
                  onClick={handleExportSelectedDateIcs}
                  disabled={selectedDateEvents.length === 0}
                  className="w-full px-2.5 py-1.5 rounded-[7px] hover:bg-[var(--bg-hover)] text-left flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-40"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Calendar className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                    <span className="text-xs truncate">
                      {lt('선택 날짜 내보내기 (.ics)', 'Export Selected Date (.ics)', '選択日を書き出し (.ics)')}
                    </span>
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                    {selectedDateEvents.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleExportAllIcs}
                  disabled={events.length === 0}
                  className="w-full px-2.5 py-1.5 rounded-[7px] hover:bg-[var(--bg-hover)] text-left flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-40"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <CalendarDays className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                    <span className="text-xs truncate">
                      {lt('전체 일정 내보내기 (.ics)', 'Export All Events (.ics)', '全予定を書き出し (.ics)')}
                    </span>
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                    {events.length}
                  </span>
                </button>

                {(onImportIcsFile || onExportWorkspaceJson || onImportWorkspaceJsonFile) && (
                  <>
                    <div className="my-1.5 border-t border-[var(--border-subtle)]" />
                    <span className="px-2 block text-[10px] font-medium text-[var(--text-muted)]">
                      {lt('가져오기 · 워크스페이스 백업', 'Import · Workspace Backup', '読み込み・バックアップ')}
                    </span>
                    {onImportIcsFile && (
                      <button
                        type="button"
                        onClick={() => icsInputRef.current?.click()}
                        className="w-full px-2.5 py-1.5 rounded-[7px] hover:bg-[var(--bg-hover)] text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Upload className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                          <span className="text-xs truncate">
                            {lt('표준 일정(.ics) 가져오기', 'Import Calendar (.ics)', '標準予定(.ics)を読み込む')}
                          </span>
                        </span>
                        <span className="text-[10px] font-mono text-[var(--text-muted)]">ICS</span>
                      </button>
                    )}
                    {onExportWorkspaceJson && (
                      <button
                        type="button"
                        onClick={() => {
                          onExportWorkspaceJson();
                          setIsOpen(false);
                        }}
                        className="w-full px-2.5 py-1.5 rounded-[7px] hover:bg-[var(--bg-hover)] text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Database className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                          <span className="text-xs truncate">
                            {lt('워크스페이스 백업(.json) 저장', 'Save Workspace Backup (.json)', 'バックアップ(.json)を保存')}
                          </span>
                        </span>
                        <span className="text-[10px] font-mono text-[var(--text-muted)]">JSON</span>
                      </button>
                    )}
                    {onImportWorkspaceJsonFile && (
                      <button
                        type="button"
                        onClick={() => jsonInputRef.current?.click()}
                        className="w-full px-2.5 py-1.5 rounded-[7px] hover:bg-[var(--bg-hover)] text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <FolderInput className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                          <span className="text-xs truncate">
                            {lt('백업 파일(.json) 복원', 'Restore Backup (.json)', 'バックアップ(.json)を復元')}
                          </span>
                        </span>
                        <span className="text-[10px] font-mono text-[var(--text-muted)]">
                          {lt('복원', 'Restore', '復元')}
                        </span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
          {subView === 'holidays' && holidayPrefs && (
            <div>
              <div className="px-3 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setSubView('main')}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)] hover:opacity-80 transition-opacity cursor-pointer whitespace-nowrap"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{lt('국가별 공휴일 표시', 'Public Holidays', '祝日自動表示')}</span>
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={holidayPrefs.enabled}
                  onClick={() => holidayPrefs.setEnabled(!holidayPrefs.enabled)}
                  className={`h-5 px-2 rounded-md text-[10px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    holidayPrefs.enabled
                      ? 'bg-rose-400/15 border-rose-400/35 text-rose-200'
                      : 'bg-[var(--bg-hover)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                  }`}
                >
                  {holidayPrefs.enabled
                    ? lt('표시 중', 'On', '表示中')
                    : lt('꺼짐', 'Off', 'オフ')}
                </button>
              </div>

              <div className="p-3 space-y-3">
                <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-hover)]">
                  <button
                    type="button"
                    onClick={() => holidayPrefs.resetToAuto()}
                    className={`py-1.5 rounded-md text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                      holidayPrefs.mode === 'auto' && holidayPrefs.enabled
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium border border-[var(--border-subtle)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {lt('자동 (시간대)', 'Auto (Time zone)', '自動（時間帯）')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      holidayPrefs.setEnabled(true);
                      holidayPrefs.setMode('custom');
                    }}
                    className={`py-1.5 rounded-md text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                      holidayPrefs.mode === 'custom' && holidayPrefs.enabled
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium border border-[var(--border-subtle)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {lt('다중 국가 선택', 'Select countries', '複数国を選択')}
                  </button>
                </div>

                {holidayPrefs.mode === 'auto' && (
                  <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                    {lt(
                      `현재 시간대 기준 자동 감지: ${getLocalizedHolidayCountryName(
                        holidayPrefs.autoCountry,
                        lang
                      )} (${holidayPrefs.autoCountry})`,
                      `Detected from time zone: ${getLocalizedHolidayCountryName(
                        holidayPrefs.autoCountry,
                        lang
                      )} (${holidayPrefs.autoCountry})`,
                      `現在の時間帯から自動検出：${getLocalizedHolidayCountryName(
                        holidayPrefs.autoCountry,
                        lang
                      )}（${holidayPrefs.autoCountry}）`
                    )}
                  </p>
                )}

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)] px-0.5">
                    <span>
                      {lt(
                        '국가 선택 (클릭 시 다중 표시)',
                        'Countries (tap to overlay multiple)',
                        '国を選択（複数重ねて表示可）'
                      )}
                    </span>
                    {holidayPrefs.isLoading && (
                      <Loader2 className="w-3 h-3 animate-spin text-[var(--text-muted)]" />
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-1 max-h-56 overflow-y-auto pr-0.5">
                    {HOLIDAY_COUNTRIES.map((country) => {
                      const isActive = holidayPrefs.activeCountries.includes(country.code);
                      const isAutoTarget = country.code === holidayPrefs.autoCountry;
                      return (
                        <button
                          key={country.code}
                          type="button"
                          onClick={() => holidayPrefs.toggleCountry(country.code)}
                          className={`px-2 py-1.5 rounded-lg border text-left flex items-center justify-between gap-1.5 transition-colors cursor-pointer min-w-0 ${
                            isActive
                              ? 'bg-rose-400/[0.10] border-rose-400/30 text-[var(--text-primary)]'
                              : 'bg-transparent border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <span className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={`font-mono text-[10px] shrink-0 ${
                                isActive ? 'text-rose-300' : 'text-[var(--text-muted)]'
                              }`}
                            >
                              {country.code}
                            </span>
                            <span className="text-[11px] truncate">
                              {getLocalizedHolidayCountryName(country.code, lang)}
                            </span>
                          </span>
                          {isActive ? (
                            <Check className="w-3 h-3 text-rose-300 shrink-0" />
                          ) : isAutoTarget ? (
                            <span className="text-[9px] text-[var(--text-muted)] shrink-0">
                              {lt('자동', 'Auto', '自動')}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-[11px] text-[var(--text-secondary)]">
                    {lt('기념일·절기 함께 표시', 'Include observances', '記念日・行事も表示')}
                  </span>
                  <input
                    type="checkbox"
                    checked={holidayPrefs.includeObservances}
                    onChange={(e) => holidayPrefs.setIncludeObservances(e.target.checked)}
                    className="accent-rose-400 w-3.5 h-3.5 cursor-pointer"
                  />
                </label>

                <p className="text-[10px] leading-relaxed text-[var(--text-muted)]">
                  {lt(
                    'Google 공개 공휴일 피드를 연도별로 캐싱해 읽기 전용으로 표시하며, 내 일정 데이터는 변경되지 않습니다.',
                    'Read-only overlay cached per year from public holiday feeds. Your events are never modified.',
                    '公開祝日フィードを年ごとにキャッシュして読み取り専用で表示します。予定データは変更されません。'
                  )}
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
