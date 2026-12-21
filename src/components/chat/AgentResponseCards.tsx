import React, { useState } from 'react';
import {
  CalendarDays,
  CornerDownRight,
  Store,
  MapPin,
  Users,
  Plus,
  Calendar,
  Clock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  BrainCircuit,
  Check,
  AlertTriangle,
  ArrowRight,
  Globe,
  ExternalLink,
  Repeat,
} from 'lucide-react';
import {
  AgentCommandResponse,
  GroundedDateSuggestion,
  RecommendedVenue,
} from '../../types';
import {
  detectBrowserTimeZone,
  getTimeZoneMeta,
  isValidTimeZone,
  projectEventToViewerTimeZone,
} from '../../shared/timeZoneUtils';
import { formatCombinedLocation } from '../../shared/locationUtils';
import { formatRecurrenceLabel } from '../../shared/recurrenceUtils';
import { useLocaleText } from '../../i18n/useLocaleText';
import {
  formatLocalizedEventCategory,
  formatLocalizedEventTitle,
} from '../../utils/eventLocalization';

interface AgentResponseCardsProps {
  response: AgentCommandResponse;
  selectedDate: string;
  viewerTimeZone?: string;
  addedVenueIds: Set<string>;
  addedGroundedIds?: Set<string>;
  onAddVenueToCalendar: (venue: RecommendedVenue) => void;
  onAddGroundedSuggestion?: (item: GroundedDateSuggestion) => void;
  onJumpToDate?: (date: string) => void;
  onSendMessage: (prompt: string) => void;
  onUpdateTimeSlot?: (eventId: string, startTime: string, endTime: string) => void;
}

export const AgentResponseCards: React.FC<AgentResponseCardsProps> = ({
  response: resp,
  selectedDate,
  viewerTimeZone,
  addedVenueIds,
  addedGroundedIds = new Set(),
  onAddVenueToCalendar,
  onAddGroundedSuggestion,
  onJumpToDate,
  onSendMessage,
  onUpdateTimeSlot,
}) => {
  const { t, lang, lt } = useLocaleText();
  const [isTraceExpanded, setIsTraceExpanded] = useState(false);
  const safeViewerZone =
    viewerTimeZone && isValidTimeZone(viewerTimeZone)
      ? viewerTimeZone
      : detectBrowserTimeZone();

  const updatedList =
    resp.updatedEvents && resp.updatedEvents.length > 0
      ? resp.updatedEvents
      : resp.updatedEvent
      ? [resp.updatedEvent]
      : [];

  const deletedIds =
    resp.deletedEventIds && resp.deletedEventIds.length > 0
      ? resp.deletedEventIds
      : resp.deletedEventId
      ? [resp.deletedEventId]
      : [];

  return (
    <div className="w-full space-y-2 mt-1">
      {/* 1. 일정 조회 브리핑 카드 (QUERY_EVENTS) */}
      {(resp.actionType === 'QUERY_EVENTS' || (resp.queriedEvents && resp.queriedEvents.length > 0)) && (
        <div className="bg-[var(--bg-elevated)] border border-indigo-500/25 rounded-xl p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-300">
              <CalendarDays className="w-3.5 h-3.5 text-indigo-400" />
              <span>{lt('스케줄 브리핑', 'Schedule Briefing', 'スケジュール概要')}</span>
            </div>
            <span className="text-[10px] text-neutral-400 font-mono tabular-nums">
              {resp.targetDate || selectedDate} ·{' '}
              {lt(
                `${resp.queriedEvents?.length || 0}건`,
                `${resp.queriedEvents?.length || 0}`,
                `${resp.queriedEvents?.length || 0}件`
              )}
            </span>
          </div>

          {resp.queriedEvents && resp.queriedEvents.length > 0 ? (
            <div className="space-y-1.5">
              {resp.queriedEvents.map((ev) => {
                const timing = projectEventToViewerTimeZone(ev, safeViewerZone, lang);
                return (
                  <div
                    key={ev.id}
                    className="bg-[var(--bg-surface)] p-2.5 rounded-lg border border-[var(--border-subtle)] hover:border-indigo-500/30 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-white truncate">
                        {formatLocalizedEventTitle(ev, { locale: lang })}
                      </span>
                      <span className="text-[10px] text-neutral-400 shrink-0">
                        {formatLocalizedEventCategory(ev.category, lang)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-neutral-400 mt-1">
                      <span className="flex items-center gap-1 text-indigo-300 font-mono tabular-nums shrink-0">
                        <Clock className="w-3 h-3 text-indigo-400" />
                        {ev.isAllDay ? t('calendar.allDay', '종일') : timing.rangeLabel}
                      </span>
                    </div>
                    {(ev.location || ev.locationAddress) && (
                      <div className="mt-1.5 flex items-start gap-1 text-[10px] text-neutral-400 min-w-0">
                        <MapPin className="w-3 h-3 text-neutral-500 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          {ev.location && (
                            <div className="text-neutral-300 truncate">{ev.location}</div>
                          )}
                          {ev.locationAddress && (
                            <div className="text-[10px] text-neutral-500 truncate">
                              {ev.locationAddress}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-3 bg-[var(--bg-surface)]/60 rounded-lg text-center text-xs text-neutral-400">
              <p className="text-neutral-300 font-medium">
                {lt('등록된 일정이 없습니다.', 'No scheduled events.', '登録された予定はありません。')}
              </p>
            </div>
          )}

          {resp.freeTimeSlots && resp.freeTimeSlots.length > 0 && (
            <div className="pt-2 border-t border-white/[0.06] space-y-1.5">
              <div className="text-[10px] font-medium text-emerald-400 flex items-center gap-1">
                <Clock className="w-3 h-3" />
                <span>
                  {lt(
                    '여유 시간대 (클릭 시 일정 등록):',
                    'Free slots (click to schedule):',
                    '空き時間帯（クリックして予定登録）:'
                  )}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {resp.freeTimeSlots.map((slot, sIdx) => (
                  <button
                    key={`${slot.startTime}-${sIdx}`}
                    type="button"
                    onClick={() =>
                      onSendMessage(
                        lt(
                          `${resp.targetDate || selectedDate} ${slot.startTime || '14:00'} 회의 등록해줘`,
                          `Schedule a meeting on ${resp.targetDate || selectedDate} at ${slot.startTime || '14:00'}`,
                          `${resp.targetDate || selectedDate} ${slot.startTime || '14:00'} に会議を登録して`
                        )
                      )
                    }
                    className="px-2 py-1 rounded-md bg-emerald-950/40 border border-emerald-500/25 hover:border-emerald-400 text-[10px] text-emerald-200 transition-colors flex items-center gap-1 cursor-pointer tabular-nums"
                  >
                    <span className="font-mono font-semibold">
                      {slot.startTime} – {slot.endTime}
                    </span>
                    {slot.label && <span className="text-neutral-400 text-[9px]">({slot.label})</span>}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. 일정 수정 반영 카드 (UPDATE_EVENT - 단건 및 다중 일괄 수정 지원) */}
      {(resp.actionType === 'UPDATE_EVENT' || updatedList.length > 0) && updatedList.length > 0 && (
        <div className="bg-[var(--bg-elevated)] border border-amber-500/25 rounded-xl p-3 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
              <CheckCircle2 className="w-3.5 h-3.5 text-amber-400" />
              <span>
                {updatedList.length === 1 && !Object.keys(updatedList[0].updates || {}).length
                  ? lt('일정 문맥 식별', 'Event Identified', '予定コンテキストを特定')
                  : lt('일정 수정 반영 완료', 'Event Updated', '予定の更新を反映しました')}
              </span>
            </div>
            <span className="text-[10px] text-amber-300/80 font-mono tabular-nums">
              {updatedList.length > 1
                ? lt(`${updatedList.length}건 수정됨`, `${updatedList.length} updated`, `${updatedList.length}件更新`)
                : lt('수정됨', 'Updated', '更新済み')}
            </span>
          </div>

          <div className="space-y-1.5">
            {updatedList.map((patch, idx) => (
              <div
                key={`${patch.id}-${idx}`}
                className="bg-[var(--bg-surface)] p-2.5 rounded-lg border border-[var(--border-subtle)] space-y-1"
              >
                {patch.targetTitle && (
                  <div className="text-xs font-semibold text-white">
                    {patch.targetTitle}
                  </div>
                )}
                {(patch.updates?.date ||
                  patch.updates?.startTime ||
                  patch.updates?.timeZone) && (
                  <div className="flex items-center gap-2 text-[11px] text-amber-300 font-mono tabular-nums flex-wrap">
                    <Clock className="w-3 h-3 text-amber-400 shrink-0" />
                    <span>
                      {patch.updates.date ? `${patch.updates.date} ` : ''}
                      {patch.updates.startTime
                        ? `${patch.updates.startTime} – ${patch.updates.endTime || ''}`
                        : !patch.updates.date
                        ? lt('시간대 변경', 'Time zone changed', 'タイムゾーン変更')
                        : ''}
                      {patch.updates.timeZone
                        ? ` ${getTimeZoneMeta(patch.updates.timeZone).shortCode}`
                        : ''}
                    </span>
                  </div>
                )}
                {patch.updates?.recurrence && (
                  <div className="flex items-center gap-1.5 text-[11px] text-neutral-300">
                    <Repeat className="w-3 h-3 text-neutral-400 shrink-0" />
                    <span>{formatRecurrenceLabel(patch.updates.recurrence, lang)}</span>
                  </div>
                )}
                {(patch.updates?.location || patch.updates?.locationAddress) && (
                  <div className="flex items-start gap-1.5 text-[10px] text-neutral-300">
                    <MapPin className="w-3 h-3 text-neutral-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      {patch.updates.location && (
                        <div className="text-neutral-200 break-words">
                          {patch.updates.location}
                        </div>
                      )}
                      {patch.updates.locationAddress && (
                        <div className="text-neutral-400 break-words">
                          {patch.updates.locationAddress}
                        </div>
                      )}
                    </div>
                  </div>
                )}
                {patch.diffSummary && (
                  <div className="text-[10px] text-neutral-400 pt-1 border-t border-white/[0.04]">
                    {patch.diffSummary}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. 일정 삭제 완료 카드 (DELETE_EVENT - 단건 및 다중 일괄 삭제 지원) */}
      {(resp.actionType === 'DELETE_EVENT' || deletedIds.length > 0) && (
        <div className="bg-[var(--bg-elevated)] border border-rose-500/25 rounded-xl p-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-300">
              <CheckCircle2 className="w-3.5 h-3.5 text-rose-400" />
              <span>{lt('캘린더 일정 삭제 완료', 'Calendar Event Deleted', 'カレンダーの予定を削除しました')}</span>
            </div>
            <span className="text-[10px] text-rose-300/80 font-mono tabular-nums">
              {deletedIds.length > 1
                ? lt(`${deletedIds.length}건 삭제됨`, `${deletedIds.length} deleted`, `${deletedIds.length}件削除`)
                : lt('삭제됨', 'Deleted', '削除済み')}
            </span>
          </div>
        </div>
      )}

      {/* 4. 장소 추천 카드 (RECOMMEND_VENUE) */}
      {resp.recommendedVenues && resp.recommendedVenues.length > 0 && (
        <div className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-200 flex items-center gap-1.5">
              <Store className="w-3.5 h-3.5 text-amber-400" />
              {lt(
                `추천 장소 · ${resp.recommendedVenues.length}곳`,
                `Recommended Venues · ${resp.recommendedVenues.length}`,
                `おすすめ会場 · ${resp.recommendedVenues.length}件`
              )}
            </span>
            <span className="text-[10px] text-neutral-400 font-mono tabular-nums">
              {resp.targetDate || selectedDate}
            </span>
          </div>

          <div className="space-y-2.5">
            {resp.recommendedVenues.map((venue) => {
              const isAdded = addedVenueIds.has(venue.id);

              return (
                <div
                  key={venue.id}
                  className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl p-3 flex flex-col gap-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-xs font-semibold text-white leading-tight">{venue.name}</h4>
                    {venue.category && (
                      <span className="text-[10px] text-amber-300/90 shrink-0">
                        {venue.category}
                      </span>
                    )}
                  </div>

                  {(venue.address || venue.capacityInfo || venue.priceRange) && (
                    <div className="space-y-1 text-[11px] text-neutral-300">
                      {venue.address && (
                        <div className="flex items-center gap-1 text-neutral-400">
                          <MapPin className="w-3 h-3 text-neutral-500 shrink-0" />
                          <span className="truncate">{venue.address}</span>
                        </div>
                      )}
                      {venue.capacityInfo && (
                        <div className="flex items-center gap-1 text-emerald-400 font-medium">
                          <Users className="w-3 h-3 shrink-0" />
                          <span>{venue.capacityInfo}</span>
                        </div>
                      )}
                      {venue.priceRange && (
                        <div className="text-[10px] text-neutral-400">
                          {lt('가격대', 'Price range', '価格帯')}: {venue.priceRange}
                        </div>
                      )}
                    </div>
                  )}

                  {venue.reason && (
                    <p className="text-[11px] text-neutral-300 bg-black/20 p-2 rounded-lg leading-relaxed">
                      {venue.reason}
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={() => onAddVenueToCalendar(venue)}
                    disabled={isAdded}
                    className={`w-full py-1.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      isAdded
                        ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/30 cursor-default'
                        : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                    }`}
                  >
                    {isAdded ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>{lt('캘린더 등록 완료', 'Added to Calendar', 'カレンダーに登録済み')}</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" />
                        <span>
                          {lt(
                            `${venue.targetDate || resp.targetDate || selectedDate} 캘린더에 등록`,
                            `Add to ${venue.targetDate || resp.targetDate || selectedDate}`,
                            `${venue.targetDate || resp.targetDate || selectedDate} に登録`
                          )}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4-2. Google Search 그라운딩 기반 공휴일 · 업계 행사 · 추천 후보일 카드 */}
      {((resp.groundedSuggestions && resp.groundedSuggestions.length > 0) ||
        (resp.groundingSources && resp.groundingSources.length > 0)) && (
        <div className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-neutral-200">
              <Globe className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
              <span>{lt('공휴일 · 업계 일정 탐색', 'Holidays & Industry Events', '祝日・業界予定検索')}</span>
            </div>
            {resp.groundedSuggestions && resp.groundedSuggestions.length > 0 && (
              <span className="text-[10px] font-mono tabular-nums text-neutral-500">
                {lt(
                  `${resp.groundedSuggestions.length}건`,
                  `${resp.groundedSuggestions.length}`,
                  `${resp.groundedSuggestions.length}件`
                )}
              </span>
            )}
          </div>

          {resp.groundedSuggestions && resp.groundedSuggestions.length > 0 && (
            <div className="space-y-1.5">
              {resp.groundedSuggestions.map((item) => {
                const isAdded = addedGroundedIds.has(item.id);
                const kindLabel =
                  item.kind === 'holiday'
                    ? lt('공휴일', 'Holiday', '祝日')
                    : item.kind === 'recommended_date'
                    ? lt('추천 후보일', 'Recommended', '推奨候補日')
                    : lt('업계 행사', 'Industry Event', '業界イベント');

                return (
                  <div
                    key={item.id}
                    className={`rounded-lg p-2.5 border transition-colors space-y-1 ${
                      item.kind === 'recommended_date'
                        ? 'bg-white/[0.045] border-white/[0.12]'
                        : 'bg-[var(--bg-surface)]/80 border-[var(--border-subtle)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-[10px] text-neutral-400 min-w-0">
                        <button
                          type="button"
                          onClick={() => onJumpToDate?.(item.date)}
                          className="font-mono tabular-nums text-neutral-100 hover:text-white hover:underline cursor-pointer shrink-0"
                          title={lt('해당 날짜로 달력 이동', 'Jump to date', 'この日付へ移動')}
                        >
                          {item.endDate
                            ? `${item.date} – ${item.endDate.slice(5)}`
                            : item.date}
                        </button>
                        <span aria-hidden="true" className="text-neutral-600">
                          ·
                        </span>
                        <span className="shrink-0">{kindLabel}</span>
                        {item.advisory && (
                          <>
                            <span aria-hidden="true" className="text-neutral-600">
                              ·
                            </span>
                            <span
                              className={`truncate ${
                                item.kind === 'recommended_date'
                                  ? 'text-white font-medium'
                                  : 'text-neutral-300'
                              }`}
                            >
                              {item.advisory}
                            </span>
                          </>
                        )}
                      </div>

                      {onAddGroundedSuggestion && (
                        <button
                          type="button"
                          disabled={isAdded}
                          onClick={() => onAddGroundedSuggestion(item)}
                          className={`h-6 px-2 rounded-md text-[10px] font-medium flex items-center gap-1 transition-colors shrink-0 whitespace-nowrap ${
                            isAdded
                              ? 'text-neutral-400 bg-white/[0.03] cursor-default'
                              : item.kind === 'recommended_date'
                              ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 cursor-pointer'
                              : 'bg-white/[0.07] hover:bg-white/[0.13] text-neutral-200 cursor-pointer'
                          }`}
                        >
                          {isAdded ? (
                            <>
                              <Check className="w-3 h-3" />
                              <span>{lt('반영됨', 'Added', '反映済み')}</span>
                            </>
                          ) : (
                            <>
                              <Plus className="w-3 h-3" />
                              <span>
                                {item.kind === 'recommended_date'
                                  ? lt('이 날짜로 등록', 'Book This Date', 'この日に登録')
                                  : lt('캘린더 표시', 'Add to Calendar', 'カレンダーに追加')}
                              </span>
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    <div className="text-xs font-medium text-white leading-snug">
                      {item.title}
                    </div>

                    {item.description && (
                      <p className="text-[11px] text-neutral-400 leading-relaxed">
                        {item.description}
                      </p>
                    )}
                    {(item.location || item.locationAddress) && (
                      <div className="flex items-start gap-1 text-[10px] text-neutral-400 pt-0.5">
                        <MapPin className="w-3 h-3 text-neutral-500 shrink-0 mt-0.5" />
                        <span className="break-words">
                          {formatCombinedLocation(item.location, item.locationAddress)}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {resp.groundingSources && resp.groundingSources.length > 0 && (
            <div className="pt-2 space-y-1">
              <div className="h-px bg-gradient-to-r from-white/[0.12] via-white/[0.06] to-white/[0.01] mb-2" />
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px]">
                <span className="text-neutral-500 shrink-0">
                  {lt('검색 출처', 'Sources', '検索ソース')}
                </span>
                {resp.groundingSources.map((src) => (
                  <a
                    key={src.uri}
                    href={src.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-neutral-400 hover:text-white transition-colors max-w-[175px]"
                    title={src.title}
                  >
                    <span className="truncate">{src.title}</span>
                    <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-70" />
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. 신규 등록 일정 카드 (CREATE_EVENT) */}
      {resp.createdEvents && resp.createdEvents.length > 0 && (
        <div className="bg-[var(--bg-elevated)] border border-emerald-500/25 rounded-xl p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{lt('캘린더에 등록된 일정', 'Added to Calendar', 'カレンダーに登録された予定')}</span>
          </div>
          {resp.createdEvents.map((ev) => {
            const timing = projectEventToViewerTimeZone(ev, safeViewerZone, lang);
            const createdTimeLabel = ev.isAllDay
              ? t('calendar.allDay', '종일')
              : timing.isSameZone
              ? `${ev.startTime} – ${ev.endTime}`
              : timing.hasOffsetDiff
              ? `${ev.startTime} – ${ev.endTime} ${timing.sourceMeta.shortCode} · ${lt('현지', 'Local', '現地')} ${timing.localStartTime} – ${timing.localEndTime}`
              : `${ev.startTime} – ${ev.endTime} ${timing.sourceMeta.shortCode}`;

            return (
              <div key={ev.id} className="bg-[var(--bg-surface)] p-2.5 rounded-lg border border-[var(--border-subtle)]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white truncate">
                    {formatLocalizedEventTitle(ev, { locale: lang })}
                  </span>
                  <span className="text-[10px] text-neutral-400 shrink-0">
                    {formatLocalizedEventCategory(ev.category, lang)}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[10px] text-neutral-400 mt-1 font-mono tabular-nums flex-wrap">
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    {ev.endDate && ev.endDate > ev.date
                      ? `${ev.date} – ${ev.endDate.slice(5)}`
                      : ev.date}
                  </span>
                  <span className="flex items-center gap-1 text-neutral-300">
                    <Clock className="w-3 h-3" />
                    {createdTimeLabel}
                  </span>
                  {ev.recurrence && (
                    <span className="flex items-center gap-1 text-neutral-300 font-sans">
                      <Repeat className="w-3 h-3 text-neutral-400 shrink-0" />
                      <span>{formatRecurrenceLabel(ev.recurrence, lang)}</span>
                    </span>
                  )}
                </div>
                {(ev.location || ev.locationAddress) && (
                  <div className="flex items-start gap-1 text-[10px] text-neutral-400 mt-1.5 min-w-0">
                    <MapPin className="w-3 h-3 text-neutral-500 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      {ev.location && (
                        <div className="text-neutral-200 truncate">{ev.location}</div>
                      )}
                      {ev.locationAddress && (
                        <div className="text-neutral-500 truncate">{ev.locationAddress}</div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* 6. 일정 시간 충돌 경고 및 대체 시간 제안 */}
      {resp.conflictWarning && resp.conflictWarning.hasConflict && (
        <div className="bg-amber-950/35 border border-amber-500/35 rounded-xl p-3 space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-400" />
            <span>{lt('일정 시간 충돌 감지', 'Schedule Conflict Detected', 'スケジュールの重複を検出')}</span>
          </div>

          <p className="text-[11px] text-amber-200/90 leading-relaxed">
            {resp.conflictWarning.message}
          </p>

          {resp.conflictWarning.suggestedSlots && resp.conflictWarning.suggestedSlots.length > 0 && (
            <div className="space-y-1.5 pt-1.5 border-t border-amber-500/20">
              <span className="text-[10px] font-medium text-neutral-300 flex items-center gap-1">
                <Clock className="w-3 h-3 text-amber-400" />
                <span>
                  {resp.conflictWarning.targetEventTitle &&
                  (resp.createdEvents?.length || 0) > 1
                    ? lt(
                        `'${resp.conflictWarning.targetEventTitle}' 여유 시간대로 즉시 변경:`,
                        `Move '${resp.conflictWarning.targetEventTitle}' to a free slot:`,
                        `「${resp.conflictWarning.targetEventTitle}」を空き時間へ移動:`
                      )
                    : lt(
                        '여유 시간대로 즉시 변경:',
                        'Move to a free slot:',
                        '空き時間帯へ移動:'
                      )}
                </span>
              </span>

              <div className="grid grid-cols-1 gap-1.5">
                {resp.conflictWarning.suggestedSlots.map((slot, sIdx) => {
                  const targetEvtId =
                    resp.conflictWarning?.targetEventId || resp.createdEvents?.[0]?.id;
                  return (
                    <button
                      key={`${slot.startTime}-${sIdx}`}
                      type="button"
                      onClick={() => {
                        if (targetEvtId && onUpdateTimeSlot) {
                          onUpdateTimeSlot(targetEvtId, slot.startTime, slot.endTime);
                        }
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg bg-amber-900/25 hover:bg-amber-800/40 border border-amber-500/30 hover:border-amber-400 text-xs flex items-center justify-between transition-all cursor-pointer group"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-semibold text-amber-200 tabular-nums">
                          {slot.startTime} – {slot.endTime}
                        </span>
                        {slot.label && (
                          <span className="text-[10px] text-neutral-400">({slot.label})</span>
                        )}
                      </div>
                      <span className="text-[10px] text-amber-300 group-hover:text-white flex items-center gap-0.5 font-medium">
                        {lt('적용', 'Apply', '適用')} <ArrowRight className="w-3 h-3" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 7. AI 추론 근거 */}
      {resp.thoughtTrace && (
        <div className="border border-white/[0.06] rounded-xl overflow-hidden">
          <button
            type="button"
            onClick={() => setIsTraceExpanded((prev) => !prev)}
            className="w-full px-3 py-1.5 bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[11px] text-neutral-400 hover:text-neutral-200 flex items-center justify-between transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-1">
              <BrainCircuit className="w-3 h-3 text-indigo-400" />
              {lt('AI 분석 근거', 'AI Reasoning', 'AI分析の根拠')}
            </span>
            {isTraceExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>

          {isTraceExpanded && (
            <div className="p-3 bg-[var(--bg-surface)] text-[11px] text-neutral-400 space-y-1">
              <p className="font-medium text-neutral-300">{resp.thoughtTrace.summary}</p>
              {resp.thoughtTrace.intent && (
                <p>• {lt('의도', 'Intent', '意図')}: {resp.thoughtTrace.intent}</p>
              )}
              {resp.thoughtTrace.steps && resp.thoughtTrace.steps.length > 0 && (
                <div className="space-y-1 mt-1 pt-1 border-t border-white/[0.06]">
                  {resp.thoughtTrace.steps.map((st, idx) => (
                    <div key={`${st.step}-${idx}`} className="flex items-center gap-1.5 text-[10px]">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 shrink-0" />
                      <span className="text-neutral-300 shrink-0">{st.title}:</span>
                      <span className="text-neutral-400 truncate">{st.details}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 8. 후속 제안 프롬프트 */}
      {resp.suggestedPrompts && resp.suggestedPrompts.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {resp.suggestedPrompts.map((sug, sIdx) => (
            <button
              key={`${sug}-${sIdx}`}
              type="button"
              onClick={() => onSendMessage(sug)}
              className="px-2.5 py-1 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-indigo-500/40 text-[11px] text-neutral-300 hover:text-white transition-colors cursor-pointer flex items-center gap-1"
            >
              <CornerDownRight className="w-2.5 h-2.5 text-indigo-400 shrink-0" />
              <span>{sug}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
