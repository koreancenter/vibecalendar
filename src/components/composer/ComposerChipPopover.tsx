import React from 'react';
import { Check, Loader2, MapPin, Search, X } from 'lucide-react';
import {
  CalendarCategory,
  ChecklistItem,
  ProjectItem,
  RecurrenceFrequency,
} from '../../types';
import {
  CALENDAR_CATEGORIES,
  CATEGORY_COLORS,
  getLocalizedCategory,
} from '../../constants/categories';
import { getProjectThemeClasses } from '../../constants/projects';
import { getLocalizedTimeZoneCity, TimeZoneOption } from '../../shared/timeZoneUtils';
import { computeNextHourSlot } from '../../utils/naturalEventParser';
import type { SupportedLanguageCode } from '../../i18n';

export type OverrideFieldKey =
  | 'title'
  | 'date'
  | 'time'
  | 'timeZone'
  | 'category'
  | 'project'
  | 'location'
  | 'phone'
  | 'checklist'
  | 'recurrence';

export type ChipPopoverKey =
  | 'date'
  | 'time'
  | 'timeZone'
  | 'category'
  | 'project'
  | 'location'
  | 'phone'
  | 'checklist'
  | 'recurrence';

export interface ComposerChipPopoverProps {
  activePopover: ChipPopoverKey;
  lang: SupportedLanguageCode;
  t: (key: string, defaultValue: string) => string;
  lt: (ko: string, en: string, ja?: string) => string;
  date: string;
  endDate: string;
  showEndDateInput: boolean;
  todayIso: string;
  tomorrowIso: string;
  dayAfterIso: string;
  isAllDay: boolean;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  timeZone: string;
  timeZoneOptions: TimeZoneOption[];
  category: CalendarCategory;
  projectId: string;
  projects: ProjectItem[];
  locationQuery: string;
  locationInputRef: React.RefObject<HTMLInputElement | null>;
  locNotice: string | null;
  isResolvingLoc: boolean;
  phoneInputRef: React.RefObject<HTMLInputElement | null>;
  locationPhone: string;
  locationMobilePhone: string;
  checklistInputRef: React.RefObject<HTMLInputElement | null>;
  newCheckText: string;
  checklist: ChecklistItem[];
  recurrenceOptions: Array<{ value: RecurrenceFrequency | 'none'; label: string }>;
  recurrenceFreq: RecurrenceFrequency | 'none';
  recurrenceUntil: string;
  onClose: () => void;
  markManualOverride: (field: OverrideFieldKey) => void;
  triggerChipPulse: (chipKey: ChipPopoverKey) => void;
  setDate: (val: string) => void;
  setEndDate: (val: string) => void;
  setShowEndDateInput: (val: boolean) => void;
  setIsAllDay: (val: boolean) => void;
  handleStartTimeChange: (val: string) => void;
  setEndTime: (val: string) => void;
  setTimeZone: (val: string) => void;
  setCategory: (val: CalendarCategory) => void;
  setProjectId: (val: string) => void;
  handleLocationQueryChange: (val: string) => void;
  setLocationQuery: (val: string) => void;
  handleAutoResolveLocation: () => Promise<void>;
  onClearResolvedGeo: () => void;
  setLocNotice: (val: string | null) => void;
  setLocationPhone: (val: string) => void;
  setLocationMobilePhone: (val: string) => void;
  setNewCheckText: (val: string) => void;
  handleAddChecklistDraft: () => void;
  setChecklist: React.Dispatch<React.SetStateAction<ChecklistItem[]>>;
  setRecurrenceFreq: (val: RecurrenceFrequency | 'none') => void;
  setRecurrenceUntil: (val: string) => void;
}

export const ComposerChipPopover: React.FC<ComposerChipPopoverProps> = ({
  activePopover,
  lang,
  t,
  lt,
  date,
  endDate,
  showEndDateInput,
  todayIso,
  tomorrowIso,
  dayAfterIso,
  isAllDay,
  startTime,
  endTime,
  durationMinutes,
  timeZone,
  timeZoneOptions,
  category,
  projectId,
  projects,
  locationQuery,
  locationInputRef,
  locNotice,
  isResolvingLoc,
  phoneInputRef,
  locationPhone,
  locationMobilePhone,
  checklistInputRef,
  newCheckText,
  checklist,
  recurrenceOptions,
  recurrenceFreq,
  recurrenceUntil,
  onClose,
  markManualOverride,
  triggerChipPulse,
  setDate,
  setEndDate,
  setShowEndDateInput,
  setIsAllDay,
  handleStartTimeChange,
  setEndTime,
  setTimeZone,
  setCategory,
  setProjectId,
  handleLocationQueryChange,
  setLocationQuery,
  handleAutoResolveLocation,
  onClearResolvedGeo,
  setLocNotice,
  setLocationPhone,
  setLocationMobilePhone,
  setNewCheckText,
  handleAddChecklistDraft,
  setChecklist,
  setRecurrenceFreq,
  setRecurrenceUntil,
}) => {
  return (
    <div
      className="absolute top-full left-0 right-0 z-30 mt-1.5 p-3 rounded-xl bg-[var(--bg-elevated)] backdrop-blur-xl border border-[var(--border-strong)] shadow-[0_14px_36px_rgba(0,0,0,0.68)] space-y-2.5"
      role="region"
      aria-label={lt('선택 항목 빠른 편집', 'Quick edit field', '選択項目のクイック編集')}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-neutral-300">
          {activePopover === 'date' && lt('날짜 및 다일 기간', 'Date & Multi-day Range', '日付・複数日範囲')}
          {activePopover === 'time' && lt('시간 및 종일 설정', 'Time & All-day', '時間・終日設定')}
          {activePopover === 'timeZone' && lt('기준 시간대 선택', 'Select Time Zone', '基準タイムゾーンを選択')}
          {activePopover === 'category' && lt('카테고리 변경', 'Change Category', 'カテゴリーを変更')}
          {activePopover === 'project' && lt('소속 프로젝트 선택', 'Select Project', 'プロジェクトを選択')}
          {activePopover === 'location' && lt('장소 및 주소 검색', 'Search Venue & Address', '場所・住所を検索')}
          {activePopover === 'phone' && lt('유선 및 현장 연락처', 'Landline & On-site Contact', '代表・現場連絡先')}
          {activePopover === 'checklist' && lt('사전 준비 체크리스트', 'Checklist', '事前準備チェックリスト')}
          {activePopover === 'recurrence' && lt('반복 주기 설정', 'Repeat Settings', '繰り返し設定')}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="h-7 px-2 rounded-md text-xs text-neutral-400 hover:text-white hover:bg-white/[0.07] transition-colors cursor-pointer"
        >
          {lt('완료', 'Done', '完了')}
        </button>
      </div>

      {activePopover === 'date' && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { label: lt('오늘', 'Today', '今日'), val: todayIso },
              { label: lt('내일', 'Tomorrow', '明日'), val: tomorrowIso },
              { label: lt('모레', 'In 2 days', '明後日'), val: dayAfterIso },
            ].map((preset) => (
              <button
                key={preset.val}
                type="button"
                onClick={() => {
                  markManualOverride('date');
                  setDate(preset.val);
                  if (endDate && endDate < preset.val) setEndDate('');
                  if (recurrenceUntil && recurrenceUntil < preset.val) {
                    setRecurrenceUntil('');
                  }
                  triggerChipPulse('date');
                }}
                className={`h-7 px-2.5 rounded-md border text-xs cursor-pointer transition-colors ${
                  date === preset.val
                    ? 'bg-white/[0.14] border-white/[0.28] text-white'
                    : 'bg-white/[0.02] border-white/[0.08] text-neutral-300 hover:border-white/[0.18]'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={date}
              onChange={(e) => {
                markManualOverride('date');
                setDate(e.target.value);
                if (endDate && endDate < e.target.value) setEndDate('');
                if (recurrenceUntil && recurrenceUntil < e.target.value) {
                  setRecurrenceUntil('');
                }
                triggerChipPulse('date');
              }}
              className="h-8 px-2.5 rounded-lg bg-white/[0.03] border border-[var(--border-subtle)] text-xs font-mono tabular-nums text-[var(--text-primary)] outline-none"
            />
            {showEndDateInput ? (
              <div className="inline-flex items-center gap-1.5">
                <span className="text-xs text-neutral-500">~</span>
                <input
                  type="date"
                  min={date}
                  value={endDate}
                  onChange={(e) => {
                    markManualOverride('date');
                    setEndDate(e.target.value);
                    triggerChipPulse('date');
                  }}
                  className="h-8 px-2.5 rounded-lg bg-white/[0.03] border border-[var(--border-subtle)] text-xs font-mono tabular-nums text-[var(--text-primary)] outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    markManualOverride('date');
                    setEndDate('');
                    setShowEndDateInput(false);
                  }}
                  className="min-h-8 min-w-8 sm:min-h-0 sm:min-w-0 p-2 sm:p-1 inline-flex items-center justify-center text-neutral-400 hover:text-white cursor-pointer"
                  title={lt('종료일 해제', 'Remove end date', '終了日を解除')}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  markManualOverride('date');
                  setShowEndDateInput(true);
                  if (!endDate) setEndDate(date);
                }}
                className="h-8 px-2.5 rounded-lg border border-white/[0.08] hover:border-white/[0.18] text-xs text-neutral-300 cursor-pointer"
              >
                {lt('+ 종료일 추가', '+ Add end date', '+ 終了日を追加')}
              </button>
            )}
          </div>
        </div>
      )}

      {activePopover === 'time' && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md bg-white/[0.03] border border-white/[0.08] text-xs text-neutral-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isAllDay}
                onChange={(e) => {
                  markManualOverride('time');
                  setIsAllDay(e.target.checked);
                  triggerChipPulse('time');
                }}
                className="rounded border-[var(--border-strong)] bg-[var(--bg-canvas)] accent-[var(--text-primary)] cursor-pointer"
              />
              <span>{lt('종일', 'All Day', '終日')}</span>
            </label>

            {!isAllDay && (
              <>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => handleStartTimeChange(e.target.value)}
                  className="h-8 px-2 rounded-lg bg-white/[0.03] border border-[var(--border-subtle)] text-xs font-mono tabular-nums text-[var(--text-primary)] outline-none"
                />
                <span className="text-xs text-neutral-500">–</span>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => {
                    markManualOverride('time');
                    setEndTime(e.target.value);
                    triggerChipPulse('time');
                  }}
                  className="h-8 px-2 rounded-lg bg-white/[0.03] border border-[var(--border-subtle)] text-xs font-mono tabular-nums text-[var(--text-primary)] outline-none"
                />
                {[30, 60, 120].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => {
                      markManualOverride('time');
                      setEndTime(computeNextHourSlot(startTime, mins));
                      triggerChipPulse('time');
                    }}
                    className={`h-7 px-2.5 rounded-md border text-xs font-mono tabular-nums cursor-pointer transition-colors ${
                      durationMinutes === mins
                        ? 'bg-white/[0.13] border-white/[0.25] text-white'
                        : 'bg-white/[0.02] border-white/[0.08] text-neutral-300 hover:border-white/[0.18]'
                    }`}
                  >
                    {mins >= 60 ? `${mins / 60}h` : `${mins}m`}
                  </button>
                ))}
              </>
            )}
          </div>
        </div>
      )}

      {activePopover === 'timeZone' && (
        <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
          {timeZoneOptions.map((tz) => {
            const active = timeZone === tz.iana;
            return (
              <button
                key={tz.iana}
                type="button"
                onClick={() => {
                  markManualOverride('timeZone');
                  setTimeZone(tz.iana);
                  triggerChipPulse('timeZone');
                  onClose();
                }}
                className={`h-7 px-2.5 rounded-md border text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  active
                    ? 'bg-white/[0.14] border-white/[0.28] text-white font-medium'
                    : 'bg-white/[0.02] border-white/[0.07] text-neutral-300 hover:border-white/[0.18]'
                }`}
              >
                <span className="font-mono text-neutral-400">{tz.shortCode}</span>
                <span>{getLocalizedTimeZoneCity(tz, lang)}</span>
              </button>
            );
          })}
        </div>
      )}

      {activePopover === 'category' && (
        <div className="flex flex-wrap gap-1.5">
          {CALENDAR_CATEGORIES.map((cat) => {
            const active = category === cat;
            const style = CATEGORY_COLORS[cat];
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  markManualOverride('category');
                  setCategory(cat);
                  triggerChipPulse('category');
                  onClose();
                }}
                className={`h-7 px-2.5 rounded-md border text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  active
                    ? 'bg-white/[0.14] border-white/[0.28] text-white font-medium'
                    : 'bg-white/[0.02] border-white/[0.07] text-neutral-300 hover:border-white/[0.18]'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
                <span>{getLocalizedCategory(cat, t)}</span>
              </button>
            );
          })}
        </div>
      )}

      {activePopover === 'project' && (
        <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
          <button
            type="button"
            onClick={() => {
              markManualOverride('project');
              setProjectId('');
              triggerChipPulse('project');
              onClose();
            }}
            className={`h-7 px-2.5 rounded-md border text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              !projectId
                ? 'bg-white/[0.14] border-white/[0.28] text-white font-medium'
                : 'bg-white/[0.02] border-white/[0.07] text-neutral-300 hover:border-white/[0.18]'
            }`}
          >
            <span>{lt('일반 일정 (미지정)', 'General Event (None)', '一般予定（指定なし）')}</span>
          </button>
          {projects.map((proj) => {
            const active = projectId === proj.id;
            const theme = getProjectThemeClasses(proj.color);
            return (
              <button
                key={proj.id}
                type="button"
                onClick={() => {
                  markManualOverride('project');
                  setProjectId(proj.id);
                  triggerChipPulse('project');
                  onClose();
                }}
                className={`h-7 px-2.5 rounded-md border text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  active
                    ? 'bg-white/[0.14] border-white/[0.28] text-white font-medium'
                    : 'bg-white/[0.02] border-white/[0.07] text-neutral-300 hover:border-white/[0.18]'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${theme.dotClass}`} />
                <span className="truncate max-w-[180px]">{proj.name}</span>
              </button>
            );
          })}
        </div>
      )}

      {activePopover === 'location' && (
        <div className="space-y-1.5">
          <div className="relative flex items-center">
            <MapPin className="pointer-events-none absolute left-2.5 w-3.5 h-3.5 text-neutral-400" />
            <input
              ref={locationInputRef}
              type="text"
              value={locationQuery}
              onChange={(e) => handleLocationQueryChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) {
                  e.preventDefault();
                  void handleAutoResolveLocation();
                }
              }}
              placeholder={lt(
                '장소명 또는 도로명 주소 검색 (Enter로 좌표 탐색)',
                'Search venue or street address (Enter to lookup coords)',
                '場所名または住所を検索（Enterで座標検索）'
              )}
              className="w-full h-8 pl-8 pr-16 rounded-lg bg-white/[0.03] border border-white/[0.10] text-xs text-neutral-100 placeholder:text-neutral-500 outline-none"
            />
            <div className="absolute right-1 flex items-center gap-0.5">
              {locationQuery && (
                <button
                  type="button"
                  onClick={() => {
                    markManualOverride('location');
                    setLocationQuery('');
                    onClearResolvedGeo();
                    setLocNotice(null);
                  }}
                  className="h-8 w-8 sm:h-6 sm:w-6 rounded inline-flex items-center justify-center text-neutral-400 hover:text-white cursor-pointer"
                  title={lt('지우기', 'Clear', '消去')}
                >
                  <X className="w-3 h-3" />
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleAutoResolveLocation()}
                disabled={isResolvingLoc}
                className="h-8 w-8 sm:h-6 sm:w-6 rounded inline-flex items-center justify-center text-neutral-300 hover:text-white bg-white/[0.05] hover:bg-white/[0.12] cursor-pointer disabled:opacity-50"
                title={lt('주소·좌표 탐색', 'Lookup address & coords', '住所・座標を検索')}
              >
                {isResolvingLoc ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Search className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
          {locNotice && (
            <p className="text-[11px] text-neutral-400 font-mono tabular-nums">
              {locNotice}
            </p>
          )}
        </div>
      )}

      {activePopover === 'phone' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <label className="block text-xs text-neutral-400 mb-1">
              {lt('유선 대표번호', 'Landline', '代表電話番号')}
            </label>
            <input
              ref={phoneInputRef}
              type="tel"
              value={locationPhone}
              onChange={(e) => {
                markManualOverride('phone');
                setLocationPhone(e.target.value);
              }}
              placeholder={lt('예: 02-588-4100', 'e.g., +82-2-588-4100', '例：03-1234-5678')}
              className="w-full h-8 px-2.5 rounded-lg bg-white/[0.03] border border-white/[0.10] text-xs font-mono tabular-nums text-neutral-100 placeholder:text-neutral-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-neutral-400 mb-1">
              {lt('현장 담당자 모바일', 'On-site Mobile', '現場担当者携帯')}
            </label>
            <input
              type="tel"
              value={locationMobilePhone}
              onChange={(e) => {
                markManualOverride('phone');
                setLocationMobilePhone(e.target.value);
              }}
              placeholder={lt('예: 010-1234-5678', 'e.g., +82-10-1234-5678', '例：090-1234-5678')}
              className="w-full h-8 px-2.5 rounded-lg bg-white/[0.03] border border-white/[0.10] text-xs font-mono tabular-nums text-neutral-100 placeholder:text-neutral-500 outline-none"
            />
          </div>
        </div>
      )}

      {activePopover === 'checklist' && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5">
            <input
              ref={checklistInputRef}
              type="text"
              value={newCheckText}
              onChange={(e) => setNewCheckText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) {
                  e.preventDefault();
                  handleAddChecklistDraft();
                }
              }}
              placeholder={lt(
                '준비물 또는 체크 항목 입력 후 Enter',
                'Enter checklist item & press Enter',
                '持ち物や項目を入力してEnter'
              )}
              className="flex-1 h-8 px-2.5 rounded-lg bg-white/[0.03] border border-white/[0.10] text-xs text-neutral-100 placeholder:text-neutral-500 outline-none"
            />
            <button
              type="button"
              onClick={handleAddChecklistDraft}
              className="h-8 px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-xs text-neutral-200 cursor-pointer whitespace-nowrap"
            >
              {lt('추가', 'Add', '追加')}
            </button>
          </div>
          {checklist.length > 0 && (
            <ul className="max-h-28 overflow-y-auto divide-y divide-white/[0.05]">
              {checklist.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2 py-1 text-xs text-neutral-200"
                >
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <Check className="w-3 h-3 text-neutral-500 shrink-0" />
                    <span className="truncate">{item.text}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      markManualOverride('checklist');
                      setChecklist((prev) => prev.filter((c) => c.id !== item.id));
                    }}
                    className="min-h-8 min-w-8 sm:min-h-0 sm:min-w-0 p-2 sm:p-0.5 inline-flex items-center justify-center text-neutral-500 hover:text-rose-300 cursor-pointer shrink-0"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {activePopover === 'recurrence' && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {recurrenceOptions.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  markManualOverride('recurrence');
                  setRecurrenceFreq(opt.value);
                  if (opt.value === 'none') setRecurrenceUntil('');
                  triggerChipPulse('recurrence');
                }}
                className={`h-7 px-2.5 rounded-md border text-xs cursor-pointer transition-colors ${
                  recurrenceFreq === opt.value
                    ? 'bg-white/[0.14] border-white/[0.28] text-white font-medium'
                    : 'bg-white/[0.02] border-white/[0.07] text-neutral-300 hover:border-white/[0.18]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {recurrenceFreq !== 'none' && (
            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-white/[0.06]">
              <span className="text-[11px] text-neutral-400">
                {lt('반복 종료일', 'Repeat until', '繰り返し終了日')}
              </span>
              <input
                type="date"
                min={date}
                value={recurrenceUntil}
                onChange={(e) => {
                  markManualOverride('recurrence');
                  setRecurrenceUntil(e.target.value);
                }}
                title={lt(
                  '반복 종료일 (미지정 시 계속 반복)',
                  'Repeat end date (repeats indefinitely if empty)',
                  '繰り返し終了日（未指定時は無期限）'
                )}
                aria-label={lt('반복 종료일', 'Repeat until', '繰り返し終了日')}
                className="h-8 px-2.5 rounded-lg bg-white/[0.03] border border-[var(--border-subtle)] text-xs font-mono tabular-nums text-[var(--text-primary)] outline-none"
              />
              {recurrenceUntil && (
                <button
                  type="button"
                  onClick={() => {
                    markManualOverride('recurrence');
                    setRecurrenceUntil('');
                  }}
                  className="min-h-8 min-w-8 sm:min-h-0 sm:min-w-0 p-2 sm:p-1 inline-flex items-center justify-center text-neutral-400 hover:text-white cursor-pointer"
                  title={lt('종료일 해제', 'Clear repeat end date', '終了日を解除')}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
