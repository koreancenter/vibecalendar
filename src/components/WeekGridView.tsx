import React, { useEffect, useMemo, useState } from 'react';
import { useLocaleText } from '../i18n/useLocaleText';
import { CalendarEventItem, ProjectItem } from '../types';
import { getEventDateSpan, getWeekDays, WeekDayItem } from '../shared/dateUtils';
import { expandRecurringEventsForRange } from '../shared/recurrenceUtils';
import {
  areShallowArraysEqual,
  useCalendarEventViewModels,
} from '../hooks/useCalendarEventViewModels';
import { useCalendarDragAndDrop } from '../hooks/useCalendarDragAndDrop';
import { LuxuryEventChip } from './common/LuxuryEventChip';
import { TimeGridCanvas, TimeGridColumn } from './TimeGridCanvas';
import { formatLocalizedEventTitle } from '../utils/eventLocalization';
import type { HolidayItem } from '../shared/holidayCatalog';

interface WeekGridViewProps {
  selectedDate: string;
  events: CalendarEventItem[];
  selectedEvent: CalendarEventItem | null;
  viewerTimeZone: string;
  viewerShortCode?: string;
  secondaryTimeZone?: string | null;
  secondaryShortCode?: string | null;
  holidaysByDate?: Map<string, HolidayItem[]>;
  showHolidayCountryCode?: boolean;
  onSelectDate: (date: string) => void;
  onSelectEvent: (event: CalendarEventItem) => void;
  onMoveEventDate: (
    eventId: string,
    targetDate: string,
    targetStartTime?: string,
    targetEndTime?: string
  ) => void;
  onOpenCreateEvent?: (date: string, startTime?: string, endTime?: string) => void;
  projects?: ProjectItem[];
  comparedProjectIds?: string[];
}

const WeekGridViewComponent: React.FC<WeekGridViewProps> = ({
  selectedDate,
  events,
  selectedEvent,
  viewerTimeZone,
  viewerShortCode,
  secondaryTimeZone = null,
  secondaryShortCode = null,
  holidaysByDate,
  showHolidayCountryCode = false,
  onSelectDate,
  onSelectEvent,
  onMoveEventDate,
  onOpenCreateEvent,
  projects = [],
  comparedProjectIds = [],
}) => {
  const { t, lang, lt } = useLocaleText();
  const weekDays: WeekDayItem[] = useMemo(
    () => getWeekDays(selectedDate, lang),
    [selectedDate, lang]
  );
  const isComparing = comparedProjectIds.length >= 2;

  const [timelineHoverDate, setTimelineHoverDate] = useState<string | null>(null);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    const handleResize = () => {
      setIsMobileViewport(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const visibleWeekDays = useMemo(() => {
    if (!isMobileViewport || weekDays.length <= 3) return weekDays;
    const selectedIdx = weekDays.findIndex((d) => d.date === selectedDate);
    const anchor = selectedIdx >= 0 ? selectedIdx : 0;
    const startIdx = Math.max(0, Math.min(weekDays.length - 3, anchor - 1));
    return weekDays.slice(startIdx, startIdx + 3);
  }, [isMobileViewport, weekDays, selectedDate]);

  const {
    draggedEventId: draggedAllDayId,
    dragOverDate: allDayDropDate,
    isCellDragging,
    handleCellDragStart,
    handleCellDragEnd,
    handleCellDragOver,
    handleCellDragLeave,
    handleCellDrop,
  } = useCalendarDragAndDrop({
    onMoveEventDate,
    requireActiveCellDrag: true,
  });

  const expandedEvents = useMemo(
    () =>
      weekDays.length === 7
        ? expandRecurringEventsForRange(events, weekDays[0].date, weekDays[6].date)
        : events,
    [events, weekDays]
  );

  const { byEventId, getViewModel } = useCalendarEventViewModels({
    events: expandedEvents,
    projects,
    viewerTimeZone,
  });

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    for (const d of weekDays) {
      map.set(d.date, []);
    }
    for (const ev of expandedEvents) {
      const localDate = (byEventId.get(ev.id) ?? getViewModel(ev)).timing.localDate;
      const spanDates = getEventDateSpan(localDate, ev.endDate);
      for (const dStr of spanDates) {
        const list = map.get(dStr);
        if (list) {
          list.push(ev);
        }
      }
    }
    return map;
  }, [expandedEvents, weekDays, byEventId, getViewModel]);

  const allDayEventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    eventsByDate.forEach((list, date) => {
      map.set(
        date,
        list.filter((e) => e.isAllDay)
      );
    });
    return map;
  }, [eventsByDate]);

  const hasAnyAllDay = useMemo(() => {
    let count = 0;
    allDayEventsByDate.forEach((list) => {
      count += list.length;
    });
    return count > 0;
  }, [allDayEventsByDate]);

  const hasVisibleHoliday = useMemo(
    () => visibleWeekDays.some((d) => (holidaysByDate?.get(d.date)?.length ?? 0) > 0),
    [visibleWeekDays, holidaysByDate]
  );

  const columns: TimeGridColumn[] = useMemo(
    () =>
      visibleWeekDays.map((day) => ({
        date: day.date,
        isSelected: day.date === selectedDate,
        isToday: day.isToday,
        events: (eventsByDate.get(day.date) || []).filter((e) => !e.isAllDay),
      })),
    [visibleWeekDays, selectedDate, eventsByDate]
  );

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden select-none bg-[var(--bg-canvas)]">
      {/* 0. 모바일(< md) 7일 주간 빠른 이동 스트립 (어느 요일이든 1탭으로 3일 포커스 창 전환) */}
      {isMobileViewport && (
        <div className="grid grid-cols-7 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-1.5 gap-1 shrink-0">
          {weekDays.map((day, idx) => {
            const isSelected = day.date === selectedDate;
            const isWeekend = idx === 0 || idx === 6;
            const dayCount = (eventsByDate.get(day.date) || []).length;
            const dayHolidays = holidaysByDate?.get(day.date) || [];
            const hasOfficialHoliday = dayHolidays.some((h) => !h.isObservance);
            return (
              <button
                key={`strip-${day.date}`}
                type="button"
                onClick={() => onSelectDate(day.date)}
                className={`py-1 rounded-lg flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)] font-semibold shadow-xs'
                    : day.isToday
                    ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-medium'
                    : hasOfficialHoliday
                    ? 'text-rose-300 hover:bg-[var(--bg-hover)]'
                    : isWeekend
                    ? 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <span className="text-[10px] leading-none">{day.dayOfWeek}</span>
                <span className="text-xs tabular-nums leading-tight">{day.dayNumber}</span>
                <span
                  aria-hidden="true"
                  className={`w-1 h-1 rounded-full ${
                    hasOfficialHoliday
                      ? isSelected
                        ? 'bg-rose-500'
                        : 'bg-rose-400'
                      : dayCount > 0
                      ? isSelected
                        ? 'bg-[var(--bg-canvas)]'
                        : 'bg-sky-400'
                      : 'bg-transparent'
                  }`}
                />
              </button>
            );
          })}
        </div>
      )}

      {/* 1. 주간 요일 헤더 (데스크톱 7일 / 모바일 3일 포커스) */}
      <div className="h-10 flex bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] shrink-0 z-10 items-stretch">
        <div
          className={`${
            secondaryTimeZone && secondaryTimeZone !== viewerTimeZone
              ? 'w-24 sm:w-28 justify-between px-2'
              : 'w-14 sm:w-16 justify-center px-1'
          } border-r border-[var(--border-subtle)] flex items-center shrink-0`}
        >
          {secondaryTimeZone && secondaryTimeZone !== viewerTimeZone ? (
            <>
              <span className="text-[10px] font-mono text-sky-400 tabular-nums tracking-tight truncate">
                {secondaryShortCode || 'AUX'}
              </span>
              <span className="text-[10px] font-mono text-[var(--text-primary)] tabular-nums tracking-tight truncate">
                {viewerShortCode || 'LOC'}
              </span>
            </>
          ) : (
            <span className="text-[11px] font-medium text-[var(--text-secondary)] tabular-nums tracking-tight truncate">
              {viewerShortCode || t('calendar.time', '시간')}
            </span>
          )}
        </div>

        <div
          className={`flex-1 grid ${
            visibleWeekDays.length === 3 ? 'grid-cols-3' : 'grid-cols-7'
          } divide-x divide-white/[0.06]`}
        >
          {visibleWeekDays.map((day) => {
            const isSelected = day.date === selectedDate;
            const dayOfWeekIdx = weekDays.findIndex((w) => w.date === day.date);
            const isWeekend = dayOfWeekIdx === 0 || dayOfWeekIdx === 6;
            const dayHolidays = holidaysByDate?.get(day.date) || [];
            const hasOfficialHoliday = dayHolidays.some((h) => !h.isObservance);
            const isDropTarget =
              timelineHoverDate === day.date || allDayDropDate === day.date;

            return (
              <div
                key={day.date}
                onClick={() => {
                  onSelectDate(day.date);
                  onOpenCreateEvent?.(day.date);
                }}
                onDragOver={(e) => handleCellDragOver(e, day.date)}
                onDragLeave={(e) => handleCellDragLeave(e, day.date)}
                onDrop={(e) => handleCellDrop(e, day.date)}
                title={
                  [
                    ...dayHolidays.map((h) => `[${h.country}] ${h.name}`),
                    onOpenCreateEvent
                      ? lt(
                          `${day.date} 새 일정 등록`,
                          `Create event on ${day.date}`,
                          `${day.date} に予定を登録`
                        )
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' · ') || undefined
                }
                className={`flex items-center justify-center px-1 text-center transition-colors duration-150 cursor-pointer ${
                  isDropTarget
                    ? 'bg-white/[0.07] ring-1 ring-inset ring-white/25'
                    : isSelected
                    ? 'bg-white/[0.035]'
                    : 'hover:bg-white/[0.025]'
                }`}
              >
                <div className="flex items-center justify-center gap-1.5">
                  <span
                    className={`text-[11px] tracking-[0.02em] ${
                      isDropTarget
                        ? 'text-white font-semibold'
                        : hasOfficialHoliday
                        ? 'text-rose-300 font-medium'
                        : isWeekend
                        ? 'text-white/68 font-medium'
                        : 'text-white/82 font-medium'
                    }`}
                  >
                    {day.dayOfWeek}
                  </span>
                  <span
                    className={`text-xs tabular-nums tracking-[0.02em] transition-colors ${
                      day.isToday
                        ? 'text-[var(--text-primary)] font-semibold'
                        : hasOfficialHoliday
                        ? 'text-rose-300 font-semibold'
                        : isDropTarget
                        ? 'text-[var(--text-primary)] font-semibold'
                        : isSelected
                        ? 'text-[var(--text-primary)] font-medium'
                        : 'text-[var(--text-primary)] font-normal'
                    }`}
                  >
                    {day.dayNumber}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 1-2. 주간 공휴일 읽기 전용 안내 행 */}
      {hasVisibleHoliday && (
        <div className="flex bg-rose-400/[0.045] border-b border-[var(--border-subtle)] shrink-0 text-[10px] z-10">
          <div
            className={`${
              secondaryTimeZone && secondaryTimeZone !== viewerTimeZone
                ? 'w-24 sm:w-28'
                : 'w-14 sm:w-16'
            } border-r border-white/[0.07] px-1 py-1 text-center text-rose-300/80 font-medium flex items-center justify-center shrink-0 truncate`}
          >
            {lt('공휴일', 'Holiday', '祝日')}
          </div>
          <div
            className={`flex-1 grid ${
              visibleWeekDays.length === 3 ? 'grid-cols-3' : 'grid-cols-7'
            } divide-x divide-white/[0.06]`}
          >
            {visibleWeekDays.map((day) => {
              const dayHolidays = holidaysByDate?.get(day.date) || [];
              return (
                <div
                  key={`hol-${day.date}`}
                  className="px-1.5 py-1 flex items-center justify-center min-w-0"
                >
                  {dayHolidays.length > 0 && (
                    <span
                      title={dayHolidays.map((h) => `[${h.country}] ${h.name}`).join('\n')}
                      className="truncate text-rose-200/95 font-medium"
                    >
                      {showHolidayCountryCode
                        ? `${dayHolidays[0].country} ${dayHolidays[0].name}`
                        : dayHolidays[0].name}
                      {dayHolidays.length > 1 ? ` +${dayHolidays.length - 1}` : ''}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. 종일 일정 영역 */}
      {hasAnyAllDay && (
        <div className="flex bg-[var(--bg-elevated)] border-b border-[var(--border-subtle)] shrink-0 text-xs z-10">
          <div
            className={`${
              secondaryTimeZone && secondaryTimeZone !== viewerTimeZone
                ? 'w-24 sm:w-28'
                : 'w-14 sm:w-16'
            } border-r border-white/[0.07] p-1.5 text-center text-[10px] font-medium text-neutral-300 flex items-center justify-center shrink-0`}
          >
            {t('calendar.allDay', '종일')}
          </div>
          <div
            className={`flex-1 grid ${
              visibleWeekDays.length === 3 ? 'grid-cols-3' : 'grid-cols-7'
            } divide-x divide-white/[0.06]`}
          >
            {visibleWeekDays.map((day) => {
              const allDayList = allDayEventsByDate.get(day.date) || [];
              const isCellDropOver = allDayDropDate === day.date;

              return (
                <div
                  key={day.date}
                  onClick={(e) => {
                    const targetEl = e.target as HTMLElement | null;
                    if (
                      targetEl?.closest(
                        '.luxury-event-chip, .luxury-event-card, button, [role="button"]'
                      )
                    ) {
                      return;
                    }
                    onSelectDate(day.date);
                    onOpenCreateEvent?.(day.date);
                  }}
                  onDragOver={(e) => handleCellDragOver(e, day.date)}
                  onDragLeave={(e) => handleCellDragLeave(e, day.date)}
                  onDrop={(e) => handleCellDrop(e, day.date)}
                  className={`px-1.5 py-1.5 space-y-1.5 min-h-9 transition-colors cursor-pointer ${
                    isCellDropOver
                      ? 'bg-white/[0.07] ring-1 ring-inset ring-white/25'
                      : 'hover:bg-white/[0.02]'
                  }`}
                >
                  {allDayList.map((ev) => {
                    const vm = byEventId.get(ev.id) ?? getViewModel(ev);
                    const isEvSelected = selectedEvent?.id === ev.id;
                    const isBeingDragged = draggedAllDayId === ev.id;

                    return (
                      <LuxuryEventChip
                        key={ev.id}
                        event={ev}
                        theme={vm.theme}
                        size="sm"
                        showProjectBadge={isComparing}
                        showCompletionIcon
                        isSelected={isEvSelected}
                        isDragging={isBeingDragged}
                        isAnyDragging={isCellDragging}
                        draggable
                        titleAttr={formatLocalizedEventTitle(ev, { locale: lang })}
                        onDragStart={(e) => handleCellDragStart(e, ev.id)}
                        onDragEnd={handleCellDragEnd}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectDate(day.date);
                          onSelectEvent(ev);
                        }}
                      />
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. 공용 타임그리드 캔버스 */}
      <TimeGridCanvas
        columns={columns}
        variant="week"
        viewerTimeZone={viewerTimeZone}
        secondaryTimeZone={secondaryTimeZone}
        startHour={7}
        endHour={23}
        pxPerHour={64}
        selectedEvent={selectedEvent}
        projects={projects}
        comparedProjectIds={comparedProjectIds}
        onSelectDate={onSelectDate}
        onSelectEvent={onSelectEvent}
        onMoveEventDate={onMoveEventDate}
        onQuickCreateSlot={onOpenCreateEvent}
        onDragHoverDateChange={setTimelineHoverDate}
      />
    </div>
  );
};

function areWeekGridViewPropsEqual(
  prev: WeekGridViewProps,
  next: WeekGridViewProps
): boolean {
  return (
    prev.selectedDate === next.selectedDate &&
    prev.selectedEvent === next.selectedEvent &&
    prev.viewerTimeZone === next.viewerTimeZone &&
    prev.viewerShortCode === next.viewerShortCode &&
    prev.secondaryTimeZone === next.secondaryTimeZone &&
    prev.secondaryShortCode === next.secondaryShortCode &&
    prev.holidaysByDate === next.holidaysByDate &&
    prev.showHolidayCountryCode === next.showHolidayCountryCode &&
    prev.onSelectDate === next.onSelectDate &&
    prev.onSelectEvent === next.onSelectEvent &&
    prev.onMoveEventDate === next.onMoveEventDate &&
    prev.onOpenCreateEvent === next.onOpenCreateEvent &&
    areShallowArraysEqual(prev.events, next.events) &&
    areShallowArraysEqual(prev.projects, next.projects) &&
    areShallowArraysEqual(prev.comparedProjectIds, next.comparedProjectIds)
  );
}

export const WeekGridView = React.memo(WeekGridViewComponent, areWeekGridViewPropsEqual);
