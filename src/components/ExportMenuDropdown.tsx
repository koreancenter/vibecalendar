import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Download,
  Calendar,
  CalendarDays,
  CalendarRange,
  LayoutGrid,
  Layers,
  Check,
  Loader2,
  Upload,
  Database,
  FolderInput,
} from 'lucide-react';
import {
  CalendarCategory,
  CalendarEventItem,
  CalendarViewMode,
  ProjectItem,
} from '../types';
import { getTodayDateString, getWeekDays } from '../shared/dateUtils';
import { generateIcsContent, downloadIcsFile } from '../utils/icsExport';
import {
  exportCalendarViewToPdf,
  PdfExportScope,
  PdfThemeMode,
} from '../utils/pdfExport';
import { TopBarTooltip } from './common/TopBarTooltip';
import { useLocaleText } from '../i18n/useLocaleText';

const PDF_THEME_STORAGE_KEY = 'vibe_pdf_export_theme_v1';

interface ExportMenuDropdownProps {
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
  onExportDone?: (message: string) => void;
}

export const ExportMenuDropdown: React.FC<ExportMenuDropdownProps> = ({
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
  onExportDone,
}) => {
  const { lt, lang } = useLocaleText();
  const [isOpen, setIsOpen] = useState(false);
  const [exportingScope, setExportingScope] = useState<PdfExportScope | null>(null);
  const [hasExported, setHasExported] = useState(false);
  const [pdfTheme, setPdfTheme] = useState<PdfThemeMode>(() => {
    try {
      const saved = localStorage.getItem(PDF_THEME_STORAGE_KEY);
      if (saved === 'obsidian' || saved === 'editorial') return saved;
    } catch {
      // ignore storage errors
    }
    return 'obsidian';
  });

  const dropdownRef = useRef<HTMLDivElement>(null);
  const icsInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);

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

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen]);

  const handleSelectTheme = (mode: PdfThemeMode) => {
    setPdfTheme(mode);
    try {
      localStorage.setItem(PDF_THEME_STORAGE_KEY, mode);
    } catch {
      // ignore storage errors
    }
  };

  const triggerSuccessFeedback = () => {
    setHasExported(true);
    setTimeout(() => setHasExported(false), 2400);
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
      });

      triggerSuccessFeedback();
      setIsOpen(false);

      const label =
        scope === 'month'
          ? lt(
              `${currentYear}년 ${currentMonth + 1}월 월간 일정표`,
              `${currentYear}-${String(currentMonth + 1).padStart(2, '0')} Monthly Schedule`,
              `${currentYear}年${currentMonth + 1}月 月間スケジュール`
            )
          : scope === 'week'
          ? lt(`주간 타임라인 (${weekShortRange})`, `Weekly Timeline (${weekShortRange})`, `週間タイムライン (${weekShortRange})`)
          : lt('월간 · 주간 통합 브리프', 'Monthly & Weekly Combined Brief', '月間・週間統合ブリーフ');

      onExportDone?.(
        lt(
          `${label} PDF (${result.pageCount}p · ${result.eventCount}건)가 다운로드되었습니다.`,
          `${label} PDF (${result.pageCount}p · ${result.eventCount} events) downloaded.`,
          `${label} PDF (${result.pageCount}p · ${result.eventCount}件) をダウンロードしました。`
        )
      );
    } catch {
      onExportDone?.(
        lt(
          'PDF 생성 중 문제가 발생했습니다. 잠시 후 다시 시도해 주세요.',
          'Failed to generate PDF. Please try again shortly.',
          'PDFの生成中に問題が発生しました。しばらくしてからもう一度お試しください。'
        )
      );
    } finally {
      setExportingScope(null);
    }
  };

  const handleExportSelectedDateIcs = () => {
    if (selectedDateEvents.length === 0) {
      onExportDone?.(lt(`${selectedDate}에 등록된 일정이 없습니다.`, `No events scheduled for ${selectedDate}.`, `${selectedDate}に登録された予定はありません。`));
      setIsOpen(false);
      return;
    }

    const icsString = generateIcsContent(
      selectedDateEvents,
      lt(`${selectedDate} 일정`, `${selectedDate} Schedule`, `${selectedDate}の予定`)
    );
    downloadIcsFile(`calendar-${selectedDate}.ics`, icsString);

    triggerSuccessFeedback();
    setIsOpen(false);
    onExportDone?.(
      lt(
        `${selectedDate} 일정 ${selectedDateEvents.length}건이 iCal(.ics) 파일로 다운로드되었습니다.`,
        `${selectedDateEvents.length} events for ${selectedDate} exported as iCal (.ics).`,
        `${selectedDate}の予定${selectedDateEvents.length}件をiCal (.ics) でダウンロードしました。`
      )
    );
  };

  const handleExportAllIcs = () => {
    if (events.length === 0) {
      onExportDone?.(lt('내보낼 일정이 없습니다.', 'No events to export.', 'エクスポートする予定がありません。'));
      setIsOpen(false);
      return;
    }

    const icsString = generateIcsContent(
      events,
      lt('바이브 캘린더 전체 일정', 'Vibe Calendar All Events', 'Vibe Calendar 全予定')
    );
    const todayStr = getTodayDateString();
    downloadIcsFile(`calendar-all-${todayStr}.ics`, icsString);

    triggerSuccessFeedback();
    setIsOpen(false);
    onExportDone?.(
      lt(
        `전체 ${events.length}건의 일정이 iCal(.ics) 파일로 다운로드되었습니다.`,
        `All ${events.length} events exported as iCal (.ics).`,
        `全${events.length}件の予定をiCal (.ics) でダウンロードしました。`
      )
    );
  };

  return (
    <div className="relative inline-block text-left" ref={dropdownRef}>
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
            triggerSuccessFeedback();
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
            triggerSuccessFeedback();
          }
        }}
      />

      <TopBarTooltip label={lt('내보내기 · 백업', 'Export · Backup', '出力・バックアップ')} align="right" disabled={isOpen}>
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          disabled={Boolean(exportingScope)}
          aria-label={lt('내보내기 및 백업', 'Export and backup', '出力とバックアップ')}
          aria-expanded={isOpen}
          className={`h-7 w-7 rounded-lg flex items-center justify-center transition-colors duration-150 cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/25 ${
            isOpen
              ? 'bg-white/[0.09] text-white'
              : 'text-neutral-400 hover:text-white hover:bg-white/[0.06]'
          }`}
        >
          {exportingScope ? (
            <Loader2 className="w-[15px] h-[15px] text-white animate-spin" />
          ) : hasExported ? (
            <Check className="w-[15px] h-[15px] text-emerald-300" />
          ) : (
            <Download className="w-[15px] h-[15px]" strokeWidth={1.65} />
          )}
        </button>
      </TopBarTooltip>

      {isOpen && (
        <div className="luxury-glass-border absolute right-0 top-full mt-2 w-64 rounded-xl bg-gradient-to-b from-[#181c27]/82 via-[#11141d]/80 to-[#0c0e15]/88 backdrop-blur-xl backdrop-saturate-150 shadow-[0_24px_56px_-12px_rgba(0,0,0,0.78),0_8px_20px_-4px_rgba(0,0,0,0.5),inset_0_1px_0_0_rgba(255,255,255,0.05)] p-1.5 z-50 overflow-hidden">
          {/* 섹션 1: 일정 리포트 (PDF) */}
          <div className="px-2.5 pt-1.5 pb-1 flex items-center justify-between">
            <span className="text-[10px] font-medium text-neutral-500 whitespace-nowrap">
              {lt('일정 리포트 · PDF', 'Schedule Report · PDF', 'スケジュールレポート · PDF')}
            </span>
            <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-white/[0.04]">
              <button
                type="button"
                onClick={() => handleSelectTheme('obsidian')}
                className={`px-1.5 h-4.5 rounded text-[10px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  pdfTheme === 'obsidian'
                    ? 'bg-white/[0.12] text-white font-medium'
                    : 'text-neutral-500 hover:text-neutral-300'
                }`}
              >
                {lt('다크', 'Dark', 'ダーク')}
              </button>
              <button
                type="button"
                onClick={() => handleSelectTheme('editorial')}
                className={`px-1.5 h-4.5 rounded text-[10px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  pdfTheme === 'editorial'
                    ? 'bg-white/[0.12] text-white font-medium'
                    : 'text-neutral-500 hover:text-neutral-300'
                }`}
              >
                {lt('화이트', 'Light', 'ライト')}
              </button>
            </div>
          </div>

          <div className="space-y-0.5 pb-1.5">
            <button
              type="button"
              onClick={() => handleExportPdf('month')}
              disabled={Boolean(exportingScope)}
              className="group w-full px-2.5 py-1.5 rounded-[7px] hover:bg-white/[0.06] text-left flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              <div className="flex items-center gap-2 min-w-0">
                <LayoutGrid className="w-3.5 h-3.5 text-neutral-400 group-hover:text-white transition-colors shrink-0" />
                <span className="text-xs text-neutral-200 group-hover:text-white transition-colors whitespace-nowrap">
                  {lt('월간 일정표', 'Monthly Schedule', '月間スケジュール')}
                </span>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-neutral-500 group-hover:text-neutral-300 shrink-0">
                {monthEventsCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleExportPdf('week')}
              disabled={Boolean(exportingScope)}
              className="group w-full px-2.5 py-1.5 rounded-[7px] hover:bg-white/[0.06] text-left flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              <div className="flex items-center gap-2 min-w-0">
                <CalendarRange className="w-3.5 h-3.5 text-neutral-400 group-hover:text-white transition-colors shrink-0" />
                <span className="text-xs text-neutral-200 group-hover:text-white transition-colors whitespace-nowrap">
                  {lt('주간 타임라인', 'Weekly Timeline', '週間タイムライン')}
                </span>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-neutral-500 group-hover:text-neutral-300 shrink-0">
                {weekEventsCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleExportPdf('both')}
              disabled={Boolean(exportingScope)}
              className="group w-full px-2.5 py-1.5 rounded-[7px] hover:bg-white/[0.06] text-left flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Layers className="w-3.5 h-3.5 text-neutral-400 group-hover:text-white transition-colors shrink-0" />
                <span className="text-xs text-neutral-200 group-hover:text-white transition-colors whitespace-nowrap">
                  {lt('월간 · 주간 통합본', 'Monthly + Weekly Bundle', '月間・週間統合版')}
                </span>
              </div>
              <span className="text-[10px] font-mono text-neutral-500 group-hover:text-neutral-300 shrink-0">
                A4
              </span>
            </button>
          </div>

          {/* 섹션 2: 캘린더 파일 (.ics) */}
          <div className="pt-1.5 border-t border-white/[0.06]">
            <div className="px-2.5 pb-1">
              <span className="text-[10px] font-medium text-neutral-500 whitespace-nowrap">
                {lt('캘린더 파일 · ICS', 'Calendar File · ICS', 'カレンダーファイル · ICS')}
              </span>
            </div>

            <div className="space-y-0.5">
              <button
                type="button"
                onClick={handleExportSelectedDateIcs}
                disabled={selectedDateEvents.length === 0}
                className="group w-full px-2.5 py-1.5 rounded-[7px] hover:bg-white/[0.06] text-left flex items-center justify-between gap-2 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:hover:bg-transparent"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Calendar className="w-3.5 h-3.5 text-neutral-400 group-hover:text-white transition-colors shrink-0" />
                  <span className="text-xs text-neutral-200 group-hover:text-white transition-colors truncate">
                    {lt('선택 날짜 내보내기', 'Export Selected Date', '選択日をエクスポート')}
                  </span>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-neutral-500 shrink-0">
                  {selectedDateEvents.length}
                </span>
              </button>

              <button
                type="button"
                onClick={handleExportAllIcs}
                disabled={events.length === 0}
                className="group w-full px-2.5 py-1.5 rounded-[7px] hover:bg-white/[0.06] text-left flex items-center justify-between gap-2 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:hover:bg-transparent"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <CalendarDays className="w-3.5 h-3.5 text-neutral-400 group-hover:text-white transition-colors shrink-0" />
                  <span className="text-xs text-neutral-200 group-hover:text-white transition-colors truncate">
                    {lt('전체 일정 내보내기', 'Export All Events', '全予定をエクスポート')}
                  </span>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-neutral-500 shrink-0">
                  {events.length}
                </span>
              </button>
            </div>
          </div>

          {/* 섹션 3: 가져오기 · 워크스페이스 백업 (.ics / .json) */}
          {(onImportIcsFile || onExportWorkspaceJson || onImportWorkspaceJsonFile) && (
            <div className="pt-1.5 mt-1.5 border-t border-white/[0.06]">
              <div className="px-2.5 pb-1">
                <span className="text-[10px] font-medium text-neutral-500 whitespace-nowrap">
                  {lt('가져오기 · 백업 (ICS · JSON)', 'Import · Backup (ICS · JSON)', '読込・バックアップ (ICS · JSON)')}
                </span>
              </div>

              <div className="space-y-0.5">
                {onImportIcsFile && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      icsInputRef.current?.click();
                    }}
                    className="group w-full px-2.5 py-1.5 rounded-[7px] hover:bg-white/[0.06] text-left flex items-center justify-between gap-2 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Upload className="w-3.5 h-3.5 text-neutral-400 group-hover:text-white transition-colors shrink-0" />
                      <span className="text-xs text-neutral-200 group-hover:text-white transition-colors truncate">
                        {lt('표준 일정(.ics) 가져오기', 'Import Calendar (.ics)', 'カレンダー(.ics)を読込')}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-neutral-500 shrink-0">ICS</span>
                  </button>
                )}

                {onExportWorkspaceJson && (
                  <button
                    type="button"
                    onClick={() => {
                      onExportWorkspaceJson();
                      triggerSuccessFeedback();
                      setIsOpen(false);
                    }}
                    className="group w-full px-2.5 py-1.5 rounded-[7px] hover:bg-white/[0.06] text-left flex items-center justify-between gap-2 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Database className="w-3.5 h-3.5 text-neutral-400 group-hover:text-white transition-colors shrink-0" />
                      <span className="text-xs text-neutral-200 group-hover:text-white transition-colors truncate">
                        {lt('워크스페이스 백업(.json) 저장', 'Save Workspace Backup (.json)', 'バックアップ(.json)を保存')}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-neutral-500 shrink-0">JSON</span>
                  </button>
                )}

                {onImportWorkspaceJsonFile && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      jsonInputRef.current?.click();
                    }}
                    className="group w-full px-2.5 py-1.5 rounded-[7px] hover:bg-white/[0.06] text-left flex items-center justify-between gap-2 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FolderInput className="w-3.5 h-3.5 text-neutral-400 group-hover:text-white transition-colors shrink-0" />
                      <span className="text-xs text-neutral-200 group-hover:text-white transition-colors truncate">
                        {lt('백업 파일(.json) 복원', 'Restore Backup (.json)', 'バックアップ(.json)を復元')}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-neutral-500 shrink-0">{lt('복원', 'Restore', '復元')}</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
