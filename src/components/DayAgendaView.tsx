import React, { useCallback, useMemo } from 'react';
import { useLocaleText } from '../i18n/useLocaleText';
import { Wand2 } from 'lucide-react';
import { CalendarEventItem, ProjectItem } from '../types';
import { formatLocalizedDate, getTodayDateString } from '../shared/dateUtils';
import { hasEventConflict } from '../shared/scheduleUtils';
import {
  getLocalizedTimeZoneCity,
  getTimeZoneMeta,
  toViewerProjectedEvent,
} from '../shared/timeZoneUtils';
import {
  areShallowArraysEqual,
  useCalendarEventViewModels,
} from '../hooks/useCalendarEventViewModels';
import { LuxuryEventChip } from './common/LuxuryEventChip';
import { DayInspectorPanel } from './DayInspectorPanel';
import { TimeGridCanvas, TimeGridColumn } from './TimeGridCanvas';
import type { HolidayItem } from '../shared/holidayCatalog';

interface DayAgendaViewProps {
  selectedDate: string;
  events: CalendarEventItem[];
  selectedEvent: CalendarEventItem | null;
  viewerTimeZone: string;
  secondaryTimeZone?: string | null;
  holidaysByDate?: Map<string, HolidayItem[]>;
  showHolidayCountryCode?: boolean;
  onAutoRebalanceDate?: (date: string) => void;
  onSelectEvent: (event: CalendarEventItem | null) => void;
  onDeleteEvent: (id: string) => void;
  onToggleComplete: (id: string) => void;
  onToggleChecklistItem: (eventId: string, itemId: string) => void;
  onMoveEventDate?: (
    eventId: string,
    targetDate: string,
    targetStartTime?: string,
    targetEndTime?: string
  ) => void;
  onQuickAiPromptForDate: (date: string) => void;
  projects?: ProjectItem[];
  comparedProjectIds?: string[];
  onUpdateProject?: (eventId: string, projectId: string | undefined) => void;
  onUpdateTimeZone?: (eventId: string, timeZone: string | undefined) => void;
  onUpdateLocation?: (
    eventId: string,
    location?: string,
    locationAddress?: string,
    locationLat?: number,
    locationLng?: number,
    locationPhone?: string,
    locationMobilePhone?: string
  ) => void;
  onUpdateEventFields?: (
    eventId: string,
    updates: Partial<CalendarEventItem>,
    toastLabel?: string
  ) => void;
  onAddChecklistItem?: (eventId: string, text: string) => void;
  onUpdateChecklistItemText?: (eventId: string, itemId: string, text: string) => void;
  onDeleteChecklistItem?: (eventId: string, itemId: string) => void;
  onOpenCreateEvent?: (date: string, startTime?: string, endTime?: string) => void;
  onShareEvent?: (event: CalendarEventItem) => void;
}

const DayAgendaViewComponent: React.FC<DayAgendaViewProps> = ({
  selectedDate,
  events,
  selectedEvent,
  viewerTimeZone,
  secondaryTimeZone = null,
  holidaysByDate,
  showHolidayCountryCode = false,
  onAutoRebalanceDate,
  onSelectEvent,
  onDeleteEvent,
  onToggleComplete,
  onToggleChecklistItem,
  onMoveEventDate,
  onQuickAiPromptForDate,
  projects = [],
  comparedProjectIds = [],
  onUpdateProject,
  onUpdateTimeZone,
  onUpdateLocation,
  onUpdateEventFields,
  onAddChecklistItem,
  onUpdateChecklistItemText,
  onDeleteChecklistItem,
  onOpenCreateEvent,
  onShareEvent,
}) => {
  const { t, lang, lt } = useLocaleText();
  const isComparing = comparedProjectIds.length >= 2;
  const dateHeaderLabel = useMemo(
    () => formatLocalizedDate(selectedDate, lang),
    [selectedDate, lang]
  );
  const isToday = selectedDate === getTodayDateString();
  const dayHolidays = useMemo(
    () => holidaysByDate?.get(selectedDate) || [],
    [holidaysByDate, selectedDate]
  );

  const { byEventId, getViewModel } = useCalendarEventViewModels({
    events,
    projects,
    viewerTimeZone,
  });

  const allDayEvents = useMemo(() => events.filter((e) => e.isAllDay), [events]);
  const timedEvents = useMemo(() => events.filter((e) => !e.isAllDay), [events]);

  const conflictCount = useMemo(() => {
    const projected = timedEvents.map((ev) => toViewerProjectedEvent(ev, viewerTimeZone));
    return projected.filter((ev) => !ev.isCompleted && hasEventConflict(ev, projected)).length;
  }, [timedEvents, viewerTimeZone]);

  const dualAxisLegend = useMemo(() => {
    if (!secondaryTimeZone || secondaryTimeZone === viewerTimeZone) return null;
    const sec = getTimeZoneMeta(secondaryTimeZone);
    const pri = getTimeZoneMeta(viewerTimeZone);
    return `${getLocalizedTimeZoneCity(sec, lang)} ${sec.shortCode} · ${getLocalizedTimeZoneCity(pri, lang)} ${pri.shortCode}`;
  }, [secondaryTimeZone, viewerTimeZone, lang]);

  const handleSelectCanvasEvent = useCallback(
    (ev: CalendarEventItem) => {
      onSelectEvent(ev);
    },
    [onSelectEvent]
  );

  const columns: TimeGridColumn[] = useMemo(
    () => [
      {
        date: selectedDate,
        isSelected: true,
        isToday,
        events: timedEvents,
      },
    ],
    [selectedDate, isToday, timedEvents]
  );

  return (
    <div className="flex-1 flex flex-row h-full overflow-hidden select-none bg-[var(--bg-canvas)]">
      {/* 좌측: 일간 타임테이블 메인 영역 */}
      <div className="flex-1 flex flex-col h-full overflow-hidden min-w-0">
        <div className="h-10 px-3 sm:px-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 text-xs whitespace-nowrap min-w-0">
            <span className="font-medium text-[var(--text-primary)] tracking-tight tabular-nums truncate">
              {dateHeaderLabel}
            </span>
            {isToday && (
              <>
                <span aria-hidden="true" className="text-neutral-500 shrink-0">
                  ·
                </span>
                <span className="text-[11px] text-neutral-200 shrink-0">{t('common.today', '오늘')}</span>
              </>
            )}
            <span aria-hidden="true" className="text-neutral-500 hidden sm:inline shrink-0">
              ·
            </span>
            <span className="text-[11px] text-neutral-300 hidden sm:inline tabular-nums shrink-0">
              {lang === 'en' ? (
                <>
                  <strong className="text-white font-medium">{events.length}</strong> events (Timed{' '}
                  {timedEvents.length} · All-day {allDayEvents.length})
                </>
              ) : lang === 'ja' ? (
                <>
                  予定 <strong className="text-white font-medium">{events.length}</strong>件 (時間{' '}
                  {timedEvents.length} · 終日 {allDayEvents.length})
                </>
              ) : (
                <>
                  일정 <strong className="text-white font-medium">{events.length}</strong>건 (시간제{' '}
                  {timedEvents.length} · 종일 {allDayEvents.length})
                </>
              )}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {dualAxisLegend && (
              <span className="text-[11px] font-mono text-sky-400 tabular-nums hidden lg:inline whitespace-nowrap">
                {dualAxisLegend}
              </span>
            )}
            {onAutoRebalanceDate && (conflictCount > 0 || isToday) && (
              <button
                type="button"
                onClick={() => onAutoRebalanceDate(selectedDate)}
                title={lt(
                  '겹치는 시간제 일정 및 미완료 지연 일정을 빈 업무 시간대로 자동 재배치합니다',
                  'Automatically rebalance overlapping or delayed events into free business hours',
                  '重複する予定や未完了の遅延予定を空いている営業時間帯に自動再配置します'
                )}
                className={`h-7 px-2 sm:px-2.5 rounded-md inline-flex items-center gap-1.5 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  conflictCount > 0
                    ? 'border border-amber-400/35 bg-amber-400/[0.08] text-amber-200 hover:bg-amber-400/[0.15]'
                    : 'border border-white/[0.08] bg-white/[0.03] text-neutral-300 hover:bg-white/[0.07] hover:text-white'
                }`}
              >
                <Wand2 className="w-3 h-3 shrink-0" />
                <span className="sm:hidden">
                  {conflictCount > 0
                    ? lt(`충돌 ${conflictCount} 정리`, `Fix ${conflictCount}`, `重複 ${conflictCount}件`)
                    : lt('자동 재배치', 'Rebalance', '自動再配置')}
                </span>
                <span className="hidden sm:inline">
                  {conflictCount > 0
                    ? lt(
                        `충돌 ${conflictCount}건 자동 재배치`,
                        `Auto-rebalance ${conflictCount} conflicts`,
                        `重複 ${conflictCount}件を自動再配置`
                      )
                    : lt('공정 자동 재배치', 'Auto-rebalance', '工程を自動再配置')}
                </span>
              </button>
            )}
            <span className="text-[11px] text-[var(--text-secondary)] tabular-nums tracking-tight hidden xl:inline whitespace-nowrap">
              {lt('15분 단위 드래그 조절', '15m snap drag', '15分単位ドラッグ')}
            </span>
          </div>
        </div>

        {/* 공휴일 읽기 전용 안내 바 */}
        {dayHolidays.length > 0 && (
          <div className="bg-rose-400/[0.05] border-b border-[var(--border-subtle)] px-3 sm:px-4 py-1.5 flex items-center gap-2 shrink-0 flex-wrap text-xs">
            <span className="text-[11px] font-medium text-rose-300 shrink-0">
              {lt('공휴일', 'Holiday', '祝日')}
            </span>
            {dayHolidays.map((holiday) => (
              <span
                key={holiday.id}
                className="inline-flex items-center gap-1.5 text-[11px] text-rose-200 min-w-0"
              >
                {showHolidayCountryCode && (
                  <span className="font-mono text-[10px] text-rose-300/80 shrink-0">
                    {holiday.country}
                  </span>
                )}
                <span className="truncate">{holiday.name}</span>
              </span>
            ))}
          </div>
        )}

        {/* 종일 일정 고정 바 */}
        {allDayEvents.length > 0 && (
          <div className="bg-[var(--bg-elevated)] border-b border-[var(--border-subtle)] px-4 py-2.5 flex items-center gap-3 shrink-0 flex-wrap">
            <span className="text-[11px] font-medium text-[var(--text-secondary)] shrink-0 tracking-[0.025em]">{t('calendar.allDay', '종일')}</span>
            {allDayEvents.map((ev) => {
              const vm = byEventId.get(ev.id) ?? getViewModel(ev);
              const isSelected = selectedEvent?.id === ev.id;
              return (
                <LuxuryEventChip
                  key={ev.id}
                  event={ev}
                  theme={vm.theme}
                  size="md"
                  showProjectBadge={isComparing}
                  projectCodeMaxLength={4}
                  showCompletionIcon
                  showChecklistBadge
                  isSelected={isSelected}
                  onClick={() => onSelectEvent(ev)}
                />
              );
            })}
          </div>
        )}

        {/* 공용 타임그리드 캔버스 */}
        <TimeGridCanvas
          columns={columns}
          variant="day"
          viewerTimeZone={viewerTimeZone}
          secondaryTimeZone={secondaryTimeZone}
          startHour={7}
          endHour={23}
          pxPerHour={76}
          selectedEvent={selectedEvent}
          projects={projects}
          comparedProjectIds={comparedProjectIds}
          scrollResetKey={selectedDate}
          onSelectEvent={handleSelectCanvasEvent}
          onMoveEventDate={onMoveEventDate}
          onQuickCreateSlot={onOpenCreateEvent}
        />
      </div>

      {/* 우측: 일간 인스펙터 패널 (데스크톱 lg 이상에서만 병렬 표시) */}
      <div className="hidden lg:flex h-full shrink-0">
        <DayInspectorPanel
          selectedDate={selectedDate}
          events={events}
          selectedEvent={selectedEvent}
          viewerTimeZone={viewerTimeZone}
          onSelectEvent={onSelectEvent}
          onDeleteEvent={onDeleteEvent}
          onToggleComplete={onToggleComplete}
          onToggleChecklistItem={onToggleChecklistItem}
          onQuickAiPromptForDate={onQuickAiPromptForDate}
          projects={projects}
          comparedProjectIds={comparedProjectIds}
          onUpdateProject={onUpdateProject}
          onUpdateTimeZone={onUpdateTimeZone}
          onUpdateLocation={onUpdateLocation}
          onUpdateEventFields={onUpdateEventFields}
          onAddChecklistItem={onAddChecklistItem}
          onUpdateChecklistItemText={onUpdateChecklistItemText}
          onDeleteChecklistItem={onDeleteChecklistItem}
          onOpenCreateEvent={onOpenCreateEvent ? (d) => onOpenCreateEvent(d) : undefined}
          onShareEvent={onShareEvent}
        />
      </div>
    </div>
  );
};

function areDayAgendaViewPropsEqual(
  prev: DayAgendaViewProps,
  next: DayAgendaViewProps
): boolean {
  return (
    prev.selectedDate === next.selectedDate &&
    prev.selectedEvent === next.selectedEvent &&
    prev.viewerTimeZone === next.viewerTimeZone &&
    prev.secondaryTimeZone === next.secondaryTimeZone &&
    prev.holidaysByDate === next.holidaysByDate &&
    prev.showHolidayCountryCode === next.showHolidayCountryCode &&
    prev.onAutoRebalanceDate === next.onAutoRebalanceDate &&
    prev.onSelectEvent === next.onSelectEvent &&
    prev.onDeleteEvent === next.onDeleteEvent &&
    prev.onToggleComplete === next.onToggleComplete &&
    prev.onToggleChecklistItem === next.onToggleChecklistItem &&
    prev.onMoveEventDate === next.onMoveEventDate &&
    prev.onQuickAiPromptForDate === next.onQuickAiPromptForDate &&
    prev.onUpdateProject === next.onUpdateProject &&
    prev.onUpdateTimeZone === next.onUpdateTimeZone &&
    prev.onUpdateLocation === next.onUpdateLocation &&
    prev.onUpdateEventFields === next.onUpdateEventFields &&
    prev.onAddChecklistItem === next.onAddChecklistItem &&
    prev.onUpdateChecklistItemText === next.onUpdateChecklistItemText &&
    prev.onDeleteChecklistItem === next.onDeleteChecklistItem &&
    prev.onOpenCreateEvent === next.onOpenCreateEvent &&
    prev.onShareEvent === next.onShareEvent &&
    areShallowArraysEqual(prev.events, next.events) &&
    areShallowArraysEqual(prev.projects, next.projects) &&
    areShallowArraysEqual(prev.comparedProjectIds, next.comparedProjectIds)
  );
}

export const DayAgendaView = React.memo(DayAgendaViewComponent, areDayAgendaViewPropsEqual);
