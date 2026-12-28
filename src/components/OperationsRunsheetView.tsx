import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle,
  Circle,
  Columns3,
  Database,
  ListChecks,
  MapPin,
  Plus,
  Repeat,
  Search,
  Table2,
  X,
} from 'lucide-react';
import { CalendarEventItem, ProjectItem } from '../types';
import {
  addDays,
  formatKoreanDateWithDay,
  getEventDateSpan,
  getTodayDateString,
  parseLocalDate,
} from '../shared/dateUtils';
import {
  expandRecurringEventsForRange,
  formatRecurrenceShortLabel,
} from '../shared/recurrenceUtils';
import { hasEventConflict } from '../shared/scheduleUtils';
import {
  areShallowArraysEqual,
  CalendarEventViewModel,
  useCalendarEventViewModels,
} from '../hooks/useCalendarEventViewModels';
import { useLocaleText } from '../i18n/useLocaleText';
import { getEventChecklistStats } from './common/LuxuryEventChip';
import { DayInspectorPanel } from './DayInspectorPanel';
import { EventDetailContent } from './EventDetailContent';
import {
  formatLocalizedEventCategory,
  formatLocalizedEventTitle,
} from '../utils/eventLocalization';

type OpsFilterKey = 'all' | 'pending' | 'overdue' | 'checklist' | 'conflict';
type OpsSubLayout = 'table' | 'board';

interface OperationsRunsheetViewProps {
  events: CalendarEventItem[];
  selectedDate: string;
  selectedDateEvents: CalendarEventItem[];
  selectedEvent: CalendarEventItem | null;
  viewerTimeZone: string;
  projects?: ProjectItem[];
  selectedProjectId?: string | 'all';
  comparedProjectIds?: string[];
  emptyGuideText?: string;
  isWorkspaceEmpty?: boolean;
  onLoadSampleData?: () => void;
  onSelectDate: (date: string) => void;
  onSelectEvent: (event: CalendarEventItem | null) => void;
  onDeleteEvent: (id: string) => void;
  onToggleComplete: (id: string) => void;
  onToggleChecklistItem: (eventId: string, itemId: string) => void;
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
  onOpenCreateEvent?: (date: string) => void;
  onShareEvent?: (event: CalendarEventItem) => void;
  onQuickAiPromptForDate: (date: string) => void;
  onRequestReverseMilestones: (prompt: string) => void;
}

function formatSignedDday(targetDateStr: string, baseTodayStr: string): string {
  const targetMs = parseLocalDate(targetDateStr).getTime();
  const todayMs = parseLocalDate(baseTodayStr).getTime();
  const diffDays = Math.round((targetMs - todayMs) / 86_400_000);
  if (diffDays === 0) return 'D-Day';
  if (diffDays > 0) return `D-${diffDays}`;
  return `D+${Math.abs(diffDays)}`;
}

const OperationsRunsheetViewComponent: React.FC<OperationsRunsheetViewProps> = ({
  events,
  selectedDate,
  selectedDateEvents,
  selectedEvent,
  viewerTimeZone,
  projects = [],
  selectedProjectId = 'all',
  comparedProjectIds = [],
  emptyGuideText,
  isWorkspaceEmpty = false,
  onLoadSampleData,
  onSelectDate,
  onSelectEvent,
  onDeleteEvent,
  onToggleComplete,
  onToggleChecklistItem,
  onUpdateProject,
  onUpdateTimeZone,
  onUpdateLocation,
  onUpdateEventFields,
  onAddChecklistItem,
  onUpdateChecklistItemText,
  onDeleteChecklistItem,
  onOpenCreateEvent,
  onShareEvent,
  onQuickAiPromptForDate,
  onRequestReverseMilestones,
}) => {
  const { t, lang, lt } = useLocaleText();
  const [filterKey, setFilterKey] = useState<OpsFilterKey>('all');
  const [subLayout, setSubLayout] = useState<OpsSubLayout>('table');
  const [searchQuery, setSearchQuery] = useState('');

  const todayStr = useMemo(() => getTodayDateString(), []);
  const sevenDaysOutStr = useMemo(() => addDays(todayStr, 7), [todayStr]);

  const activeProject = useMemo(() => {
    if (!selectedProjectId || selectedProjectId === 'all') return null;
    return projects.find((p) => p.id === selectedProjectId) || null;
  }, [projects, selectedProjectId]);

  const { rangeStart, rangeEnd } = useMemo(() => {
    let start = addDays(todayStr, -60);
    let end = addDays(todayStr, 180);
    if (activeProject?.startDate && activeProject.startDate < start) {
      start = addDays(activeProject.startDate, -30);
    }
    if (activeProject?.endDate && activeProject.endDate > end) {
      end = addDays(activeProject.endDate, 14);
    }
    return { rangeStart: start, rangeEnd: end };
  }, [todayStr, activeProject]);

  const expandedEvents = useMemo(
    () => expandRecurringEventsForRange(events, rangeStart, rangeEnd, 180),
    [events, rangeStart, rangeEnd]
  );

  const { viewModels, byEventId, getViewModel } = useCalendarEventViewModels({
    events: expandedEvents,
    projects,
    viewerTimeZone,
  });

  const sortedViewModels = useMemo(() => {
    return [...viewModels].sort((a, b) => {
      const dateCmp = a.timing.localDate.localeCompare(b.timing.localDate);
      if (dateCmp !== 0) return dateCmp;
      if (a.event.isAllDay && !b.event.isAllDay) return -1;
      if (!a.event.isAllDay && b.event.isAllDay) return 1;
      return a.timing.localStartTime.localeCompare(b.timing.localStartTime);
    });
  }, [viewModels]);

  const conflictingEventIds = useMemo(() => {
    const byDate = new Map<string, CalendarEventItem[]>();
    for (const vm of sortedViewModels) {
      if (vm.event.isAllDay) continue;
      const spanned = getEventDateSpan(vm.timing.localDate, vm.event.endDate);
      for (const dStr of spanned) {
        const list = byDate.get(dStr);
        if (list) {
          list.push(vm.projectedEvent);
        } else {
          byDate.set(dStr, [vm.projectedEvent]);
        }
      }
    }

    const conflicts = new Set<string>();
    byDate.forEach((dayProjected) => {
      if (dayProjected.length < 2) return;
      for (const projEv of dayProjected) {
        if (hasEventConflict(projEv, dayProjected)) {
          conflicts.add(projEv.id);
        }
      }
    });
    return conflicts;
  }, [sortedViewModels]);

  const ddayAnchor = useMemo(() => {
    if (activeProject?.startDate) {
      const targetDate =
        activeProject.startDate < todayStr &&
        activeProject.endDate &&
        activeProject.endDate >= todayStr
          ? activeProject.endDate
          : activeProject.startDate;
      return {
        label: activeProject.name,
        date: targetDate,
        ddayText: formatSignedDday(targetDate, todayStr),
      };
    }

    const upcomingMilestone = sortedViewModels.find(
      (vm) =>
        !vm.event.isCompleted &&
        vm.timing.localDate >= todayStr &&
        vm.event.category === '행사·세미나'
    );
    if (upcomingMilestone) {
      return {
        label: formatLocalizedEventTitle(upcomingMilestone.event, { locale: lang }),
        date: upcomingMilestone.timing.localDate,
        ddayText: formatSignedDday(upcomingMilestone.timing.localDate, todayStr),
      };
    }

    const nextAny = sortedViewModels.find(
      (vm) => !vm.event.isCompleted && vm.timing.localDate >= todayStr
    );
    if (nextAny) {
      return {
        label: formatLocalizedEventTitle(nextAny.event, { locale: lang }),
        date: nextAny.timing.localDate,
        ddayText: formatSignedDday(nextAny.timing.localDate, todayStr),
      };
    }

    return null;
  }, [activeProject, sortedViewModels, todayStr, lang]);

  const stats = useMemo(() => {
    let total = 0;
    let completed = 0;
    let pending = 0;
    let overdue = 0;
    let withPendingChecklist = 0;
    let remainingChecklistItems = 0;
    let conflictCount = 0;

    for (const vm of sortedViewModels) {
      total += 1;
      const isDone = Boolean(vm.event.isCompleted);
      if (isDone) {
        completed += 1;
      } else {
        pending += 1;
        if (vm.timing.localDate < todayStr) {
          overdue += 1;
        }
      }

      const chk = getEventChecklistStats(vm.event);
      if (!isDone && chk.total > chk.done) {
        withPendingChecklist += 1;
        remainingChecklistItems += chk.total - chk.done;
      }

      if (conflictingEventIds.has(vm.event.id)) {
        conflictCount += 1;
      }
    }

    const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;
    return {
      total,
      completed,
      pending,
      overdue,
      withPendingChecklist,
      remainingChecklistItems,
      conflictCount,
      completionRate,
    };
  }, [sortedViewModels, todayStr, conflictingEventIds]);

  const filteredViewModels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedViewModels.filter((vm) => {
      const ev = vm.event;
      const isDone = Boolean(ev.isCompleted);

      if (filterKey === 'pending' && isDone) return false;
      if (filterKey === 'overdue' && (isDone || vm.timing.localDate >= todayStr)) return false;
      if (filterKey === 'checklist') {
        const chk = getEventChecklistStats(ev);
        if (isDone || chk.total <= chk.done) return false;
      }
      if (filterKey === 'conflict' && !conflictingEventIds.has(ev.id)) return false;

      if (q) {
        const checkTexts = (ev.checklist || []).map((c) => c.text).join(' ');
        const projName = vm.theme.project?.name || '';
        const projCode = vm.theme.project?.code || '';
        const haystack = [
          ev.title,
          ev.category,
          ev.location || '',
          ev.locationAddress || '',
          ev.content || '',
          projName,
          projCode,
          checkTexts,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [sortedViewModels, filterKey, searchQuery, todayStr, conflictingEventIds]);

  const groupedByDate = useMemo(() => {
    const groups: Array<{ date: string; items: CalendarEventViewModel[] }> = [];
    const indexByDate = new Map<string, number>();

    for (const vm of filteredViewModels) {
      const dStr = vm.timing.localDate;
      const existingIdx = indexByDate.get(dStr);
      if (existingIdx !== undefined) {
        groups[existingIdx].items.push(vm);
      } else {
        indexByDate.set(dStr, groups.length);
        groups.push({ date: dStr, items: [vm] });
      }
    }

    return groups;
  }, [filteredViewModels]);

  const boardColumns = useMemo(() => {
    const overdueCol: CalendarEventViewModel[] = [];
    const weekCol: CalendarEventViewModel[] = [];
    const upcomingOrDoneCol: CalendarEventViewModel[] = [];

    for (const vm of filteredViewModels) {
      const d = vm.timing.localDate;
      const isDone = Boolean(vm.event.isCompleted);
      if (!isDone && d < todayStr) {
        overdueCol.push(vm);
      } else if (!isDone && d >= todayStr && d <= sevenDaysOutStr) {
        weekCol.push(vm);
      } else {
        upcomingOrDoneCol.push(vm);
      }
    }

    return [
      {
        id: 'overdue',
        title: lt('기한 경과 · 즉시 점검', 'Overdue · Immediate Action', '期限超過・要即時対応'),
        subtitle: lt('미완료 지연 공정', 'Incomplete delayed tasks', '未完了の遅延タスク'),
        items: overdueCol,
        accentClass: overdueCol.length > 0 ? 'text-rose-300' : 'text-neutral-300',
      },
      {
        id: 'this_week',
        title: lt('이번 주 실행 (7일 이내)', 'This Week (Within 7 Days)', '今週実行（7日以内）'),
        subtitle: `${todayStr.slice(5)} – ${sevenDaysOutStr.slice(5)}`,
        items: weekCol,
        accentClass: 'text-white',
      },
      {
        id: 'upcoming_done',
        title: lt('예정 및 완료 공정', 'Upcoming & Completed', '予定および完了済み'),
        subtitle: lt('차주 이후 · 완료 항목', 'Next week+ · Done', '来週以降・完了項目'),
        items: upcomingOrDoneCol,
        accentClass: 'text-neutral-300',
      },
    ];
  }, [filteredViewModels, todayStr, sevenDaysOutStr, lt]);

  const handleTriggerReverseMilestones = () => {
    const targetDate = ddayAnchor?.date || selectedDate;
    const subjectName =
      activeProject?.name || ddayAnchor?.label || lt('신규 본행사', 'Main Event', '新規本イベント');
    const prompt = lt(
      `${targetDate} 개최 예정인 '${subjectName}' D-Day를 기준으로 D-30 기획 확정, D-21 연사·장소 계약, D-14 초청·홍보 발송, D-7 장비·케이터링 최종 점검, D-1 현장 리허설, D+2 사후 정산까지 핵심 준비 마일스톤과 사전 체크리스트를 역산하여 일괄 등록해 줘`,
      `Based on the D-Day of '${subjectName}' scheduled for ${targetDate}, calculate backward and batch-create core preparation milestones with pre-event checklists from D-30 Planning Lock, D-21 Speaker & Venue Contract, D-14 Invitations & PR, D-7 AV & Catering Final Check, D-1 On-site Rehearsal, to D+2 Post-event Settlement.`,
      `${targetDate} 開催予定の「${subjectName}」D-Dayを基準に、D-30企画確定、D-21登壇者・会場契約、D-14招待・広報送付、D-7機材・ケータリング最終確認、D-1現地リハーサル、D+2事後精算までの主要準備マイルストーンと事前チェックリストを逆算して一括登録してください。`
    );
    onRequestReverseMilestones(prompt);
  };

  const handleRowSelect = (vm: CalendarEventViewModel) => {
    onSelectDate(vm.timing.localDate);
    onSelectEvent(vm.event);
  };

  const showProjectMeta = selectedProjectId === 'all' || comparedProjectIds.length >= 2;

  const selectedEventConflict = useMemo(() => {
    if (!selectedEvent) return false;
    return conflictingEventIds.has(selectedEvent.id);
  }, [selectedEvent, conflictingEventIds]);

  const filterTabs: Array<{ key: OpsFilterKey; label: string; count: number }> = [
    { key: 'all', label: t('common.all', '전체'), count: stats.total },
    { key: 'pending', label: lt('미완료', 'Pending', '未完了'), count: stats.pending },
    { key: 'overdue', label: lt('기한 경과', 'Overdue', '期限超過'), count: stats.overdue },
    {
      key: 'checklist',
      label: lt('체크 잔여', 'Checklist Left', '未完了チェック'),
      count: stats.withPendingChecklist,
    },
    { key: 'conflict', label: lt('시간 중첩', 'Conflicts', '重複'), count: stats.conflictCount },
  ];

  return (
    <div className="flex-1 flex flex-row h-full overflow-hidden select-none bg-[var(--bg-canvas)]">
      {/* 좌측: 공정 런시트 · 준비 상태 보드 메인 캔버스 */}
      <div className="flex-1 flex flex-col h-full overflow-hidden min-w-0">
        {/* 1. 상단 공정 헤더 (h-10 수평 그리드 정렬) */}
        <div className="h-10 px-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-xs min-w-0 truncate">
            <span className="font-medium text-[var(--text-primary)] tracking-tight truncate">
              {activeProject
                ? activeProject.name
                : lt('전체 행사 공정 런시트', 'Operations Runsheet', '全体イベント工程ランシート')}
            </span>
            {ddayAnchor && (
              <>
                <span aria-hidden="true" className="text-neutral-600 shrink-0">
                  ·
                </span>
                <span className="font-mono tabular-nums text-neutral-200 font-medium whitespace-nowrap shrink-0">
                  {ddayAnchor.ddayText}
                </span>
                <span className="text-[11px] text-neutral-400 font-mono tabular-nums hidden md:inline whitespace-nowrap shrink-0">
                  ({ddayAnchor.date})
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* 서브 레이아웃 전환: 런시트 표 / 준비 보드 (아이콘 전용) */}
            <div
              className="flex items-center gap-0.5 p-0.5 rounded-lg bg-white/[0.04] border border-white/[0.06]"
              role="tablist"
              aria-label={lt('공정 표시 방식', 'Runsheet Layout', '工程表示形式')}
            >
              <button
                type="button"
                role="tab"
                aria-selected={subLayout === 'table'}
                aria-label={lt('런시트 표', 'Table View', 'テーブル表示')}
                title={lt('런시트 표', 'Table View', 'テーブル表示')}
                onClick={() => setSubLayout('table')}
                className={`h-8 w-8 sm:w-7 sm:h-6 rounded-md inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                  subLayout === 'table'
                    ? 'bg-white/[0.11] text-white'
                    : 'text-neutral-300 hover:text-white'
                }`}
              >
                <Table2 className="w-3.5 h-3.5 shrink-0" />
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={subLayout === 'board'}
                aria-label={lt('준비 보드', 'Readiness Board', '準備ボード')}
                title={lt('준비 보드', 'Readiness Board', '準備ボード')}
                onClick={() => setSubLayout('board')}
                className={`h-8 w-8 sm:w-7 sm:h-6 rounded-md inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                  subLayout === 'board'
                    ? 'bg-white/[0.11] text-white'
                    : 'text-neutral-300 hover:text-white'
                }`}
              >
                <Columns3 className="w-3.5 h-3.5 shrink-0" />
              </button>
            </div>
          </div>
        </div>

        {/* 2. 무박스 지표 요약 & 상태 필터 · 실시간 검색 바 */}
        <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-1 flex-wrap">
            {filterTabs.map((tab) => {
              const active = filterKey === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilterKey(tab.key)}
                  className={`h-7 px-2.5 rounded-lg text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white/[0.10] text-white font-medium'
                      : 'text-neutral-400 hover:text-neutral-200 hover:bg-white/[0.04]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`font-mono tabular-nums text-[11px] ${
                      active
                        ? 'text-neutral-200'
                        : tab.key === 'overdue' && tab.count > 0
                        ? 'text-rose-300'
                        : tab.key === 'conflict' && tab.count > 0
                        ? 'text-amber-300'
                        : 'text-neutral-500'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 ml-auto">
            <div className="hidden xl:flex items-center gap-2 text-[11px] text-neutral-400 font-mono tabular-nums whitespace-nowrap">
              <span>
                {lt('달성률', 'Rate', '達成率')}{' '}
                <strong className="text-neutral-200 font-medium">{stats.completionRate}%</strong> ({stats.completed}/{stats.total})
              </span>
              <span aria-hidden="true" className="text-neutral-600">
                ·
              </span>
              <span>
                {lt('잔여 체크', 'Remaining', '残チェック')}{' '}
                <strong className="text-neutral-200 font-medium">{stats.remainingChecklistItems}</strong>
                {lt('건', '', '件')}
              </span>
            </div>

            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-2.5 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={lt(
                  '공정 · 장소 · 체크항목 필터...',
                  'Filter tasks, venue, checklist...',
                  '工程・場所・チェック項目で絞り込み...'
                )}
                className="h-7 w-44 sm:w-52 pl-8 pr-6 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] focus:border-[var(--border-strong)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-hidden transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-0.5 sm:right-1.5 min-h-8 min-w-8 sm:min-h-0 sm:min-w-0 p-2 sm:p-0.5 inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  title={lt('필터 초기화', 'Clear filter', 'フィルターをリセット')}
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* 3. 본문 영역: 빈 상태 / 런시트 표 / 3열 준비 보드 */}
        {sortedViewModels.length === 0 ? (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="luxury-glass-border luxury-popover-surface relative rounded-xl backdrop-blur-xl backdrop-saturate-150 shadow-[0_24px_56px_-12px_rgba(0,0,0,0.78),0_8px_20px_-4px_rgba(0,0,0,0.5),inset_0_1px_0_0_rgba(255,255,255,0.05)] px-6 py-5 text-center space-y-3.5 overflow-hidden">
              <p className="text-sm font-medium text-[var(--text-primary)] tracking-tight">
                {emptyGuideText ||
                  lt(
                    '등록된 행사 공정 일정이 없습니다',
                    'No operational tasks scheduled',
                    '登録された工程スケジュールがありません'
                  )}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={handleTriggerReverseMilestones}
                  className="h-9 px-4 rounded-lg bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 text-xs font-semibold inline-flex items-center gap-1.5 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
                >
                  <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                  <span>{lt('D-Day 역산 공정 설계', 'Reverse-Plan D-Day', 'D-Day逆算工程設計')}</span>
                </button>
                {onOpenCreateEvent && (
                  <button
                    type="button"
                    onClick={() => onOpenCreateEvent(selectedDate)}
                    className="h-9 px-4 rounded-lg bg-white/[0.08] hover:bg-white/[0.13] border border-white/[0.09] text-xs font-medium text-neutral-200 hover:text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    <span>{lt('새 일정 등록', 'New Event', '新規予定登録')}</span>
                  </button>
                )}
                {isWorkspaceEmpty && onLoadSampleData && (
                  <button
                    type="button"
                    onClick={onLoadSampleData}
                    className="h-9 px-4 rounded-lg bg-white/[0.08] hover:bg-white/[0.13] border border-white/[0.09] text-xs font-medium text-neutral-200 hover:text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Database className="w-3.5 h-3.5 text-neutral-300 shrink-0" />
                    <span>{lt('샘플 데이터 불러오기', 'Load Sample Data', 'サンプルデータを読み込む')}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : filteredViewModels.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-2">
            <p className="text-xs text-neutral-400">
              {lt(
                '선택한 필터 조건에 해당하는 공정이 없습니다.',
                'No tasks match the selected filters.',
                '選択した条件に一致する工程がありません。'
              )}
            </p>
            <button
              type="button"
              onClick={() => {
                setFilterKey('all');
                setSearchQuery('');
              }}
              className="h-7 px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.11] text-xs text-neutral-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              {lt('전체 공정 보기', 'Show All Tasks', 'すべての工程を表示')}
            </button>
          </div>
        ) : subLayout === 'table' ? (
          <div className="flex-1 overflow-y-auto">
            {/* 컬럼 헤더 */}
            <div className="sticky top-0 z-10 h-8 px-4 bg-[var(--bg-surface)]/95 backdrop-blur-xs border-b border-[var(--border-subtle)] grid grid-cols-[28px_98px_1fr_92px] md:grid-cols-[28px_106px_1fr_168px_104px] items-center gap-3 text-[11px] text-[var(--text-muted)] font-medium">
              <span className="sr-only">{t('common.completed', '완료')}</span>
              <span>{t('calendar.time', '시간')}</span>
              <span>{lt('공정 · 분류 · 프로젝트', 'Task · Category · Project', '工程・分類・プロジェクト')}</span>
              <span className="hidden md:block">{t('calendar.location', '장소')}</span>
              <span className="text-right">{t('calendar.checklist', '체크리스트')}</span>
            </div>

            {groupedByDate.map((group) => {
              const isTodayGroup = group.date === todayStr;
              const ddayTag = formatSignedDday(group.date, todayStr);
              return (
                <section key={group.date} className="border-b border-[var(--border-subtle)]">
                  {/* 일자 섹션 구분선 */}
                  <div className="h-8 px-4 bg-[var(--bg-elevated)] border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 font-mono tabular-nums min-w-0">
                      <button
                        type="button"
                        onClick={() => onSelectDate(group.date)}
                        className={`font-medium hover:underline cursor-pointer whitespace-nowrap ${
                          isTodayGroup ? 'text-white' : 'text-neutral-200'
                        }`}
                      >
                        {formatKoreanDateWithDay(group.date, false, lang)}
                      </button>
                      <span aria-hidden="true" className="text-neutral-600">
                        ·
                      </span>
                      <span
                        className={`text-[11px] whitespace-nowrap ${
                          ddayTag === 'D-Day'
                            ? 'text-white font-semibold'
                            : group.date < todayStr
                            ? 'text-neutral-500'
                            : 'text-neutral-400'
                        }`}
                      >
                        {ddayTag}
                      </span>
                    </div>

                    <span className="text-[11px] font-mono tabular-nums text-neutral-500 whitespace-nowrap shrink-0">
                      {lt(`${group.items.length}건`, `${group.items.length}`, `${group.items.length}件`)}
                    </span>
                  </div>

                  {/* 일자별 공정 행 */}
                  <div className="divide-y divide-white/[0.04]">
                    {group.items.map((vm) => {
                      const ev = vm.event;
                      const isSelected = selectedEvent?.id === ev.id;
                      const isDone = Boolean(ev.isCompleted);
                      const isOverdue = !isDone && vm.timing.localDate < todayStr;
                      const hasConflict = conflictingEventIds.has(ev.id);
                      const chk = getEventChecklistStats(ev);
                      const recShort = formatRecurrenceShortLabel(ev.recurrence, lang);
                      const proj = vm.theme.project;

                      return (
                        <div
                          key={ev.id}
                          onClick={() => handleRowSelect(vm)}
                          className={`min-h-10 px-4 py-2 grid grid-cols-[28px_98px_1fr_92px] md:grid-cols-[28px_106px_1fr_168px_104px] items-center gap-3 transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-white/[0.075]'
                              : 'hover:bg-white/[0.03]'
                          }`}
                        >
                          {/* 1. 완료 토글 */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleComplete(ev.id);
                            }}
                            className="text-neutral-500 hover:text-emerald-400 transition-colors cursor-pointer flex items-center justify-center"
                            title={
                              isDone
                                ? lt('완료 해제', 'Mark incomplete', '完了を解除')
                                : lt('공정 완료 처리', 'Mark complete', '完了にする')
                            }
                          >
                            {isDone ? (
                              <CheckCircle className="w-4 h-4 text-emerald-400" />
                            ) : (
                              <Circle className="w-4 h-4" />
                            )}
                          </button>

                          {/* 2. 시간 */}
                          <span className="font-mono tabular-nums text-xs text-neutral-300 whitespace-nowrap">
                            {ev.isAllDay
                              ? t('calendar.allDay', '종일')
                              : `${vm.timing.localStartTime}–${vm.timing.localEndTime}`}
                          </span>

                          {/* 3. 제목 + 무박스 메타데이터 */}
                          <div className="min-w-0 flex flex-col gap-0.5">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${vm.theme.dotClass}`}
                              />
                              <span
                                className={`text-xs font-medium truncate ${
                                  isDone ? 'line-through text-neutral-500' : 'text-neutral-100'
                                }`}
                              >
                                {formatLocalizedEventTitle(ev, { locale: lang })}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 text-[11px] text-neutral-500 pl-3.5 truncate">
                              {showProjectMeta && proj && (
                                <>
                                  <span className={`truncate max-w-[110px] ${vm.theme.accentTextClass}`}>
                                    {proj.code || proj.name}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                </>
                              )}
                              <span className="shrink-0">
                                {formatLocalizedEventCategory(ev.category, lang)}
                              </span>
                              {recShort && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="inline-flex items-center gap-0.5 text-neutral-300 shrink-0">
                                    <Repeat className="w-2.5 h-2.5" />
                                    <span>{recShort}</span>
                                  </span>
                                </>
                              )}
                              {isOverdue && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-rose-300 shrink-0">
                                    {lt('기한 경과', 'Overdue', '期限超過')}
                                  </span>
                                </>
                              )}
                              {hasConflict && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="inline-flex items-center gap-0.5 text-amber-300 shrink-0">
                                    <AlertTriangle className="w-2.5 h-2.5" />
                                    <span>{lt('시간 중첩', 'Conflict', '時間重複')}</span>
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          {/* 4. 장소 */}
                          <div className="hidden md:flex items-center gap-1 min-w-0 text-xs text-neutral-400">
                            {ev.location || ev.locationAddress ? (
                              <>
                                <MapPin className="w-3 h-3 text-neutral-500 shrink-0" />
                                <span className="truncate">
                                  {ev.location || ev.locationAddress}
                                </span>
                              </>
                            ) : (
                              <span className="text-neutral-600">—</span>
                            )}
                          </div>

                          {/* 5. 체크리스트 진행도 */}
                          <div className="flex flex-col items-end justify-center gap-1">
                            {chk.total > 0 ? (
                              <>
                                <span className="font-mono tabular-nums text-[11px] text-neutral-300 inline-flex items-center gap-1">
                                  <ListChecks className="w-3 h-3 text-neutral-500 shrink-0" />
                                  <span>
                                    {chk.done}/{chk.total}
                                  </span>
                                </span>
                                <div className="w-16 h-[1.5px] rounded-full bg-white/[0.08] overflow-hidden">
                                  <div
                                    style={{ width: `${chk.rate}%` }}
                                    className="h-full bg-white/80 rounded-full"
                                  />
                                </div>
                              </>
                            ) : (
                              <span className="font-mono text-[11px] text-neutral-600">—</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        ) : (
          /* 3열 준비 상태 보드 (단일 엘리베이션 레인 + 내부 헤어라인 행) */
          <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 md:grid-cols-3 gap-3 items-start">
            {boardColumns.map((col) => (
              <div
                key={col.id}
                className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex flex-col overflow-hidden min-h-[240px]"
              >
                <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className={`text-xs font-semibold truncate ${col.accentClass}`}>
                      {col.title}
                    </h3>
                    <p className="text-[11px] text-[var(--text-muted)] font-mono tabular-nums">
                      {col.subtitle}
                    </p>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-neutral-400 shrink-0">
                    {col.items.length}
                  </span>
                </div>

                {col.items.length === 0 ? (
                  <div className="py-10 px-4 text-center text-[11px] text-neutral-500">
                    {lt(
                      '해당 상태의 공정이 없습니다',
                      'No tasks in this status',
                      'この状態の工程はありません'
                    )}
                  </div>
                ) : (
                  <div className="divide-y divide-white/[0.05]">
                    {col.items.map((vm) => {
                      const ev = vm.event;
                      const isSelected = selectedEvent?.id === ev.id;
                      const isDone = Boolean(ev.isCompleted);
                      const chk = getEventChecklistStats(ev);
                      const recShort = formatRecurrenceShortLabel(ev.recurrence, lang);

                      return (
                        <div
                          key={ev.id}
                          onClick={() => handleRowSelect(vm)}
                          className={`px-3.5 py-2.5 space-y-1 transition-colors cursor-pointer ${
                            isSelected ? 'bg-white/[0.08]' : 'hover:bg-white/[0.035]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2 min-w-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleComplete(ev.id);
                                }}
                                className="mt-0.5 text-neutral-500 hover:text-emerald-400 transition-colors cursor-pointer shrink-0"
                              >
                                {isDone ? (
                                  <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
                                ) : (
                                  <Circle className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <span
                                className={`text-xs font-medium leading-snug break-keep ${
                                  isDone ? 'line-through text-neutral-500' : 'text-neutral-100'
                                }`}
                              >
                                {formatLocalizedEventTitle(ev, { locale: lang })}
                              </span>
                            </div>
                          </div>

                          <div className="pl-5.5 flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)] font-mono tabular-nums flex-wrap">
                            <span>{vm.timing.localDate.slice(5)}</span>
                            <span aria-hidden="true" className="text-neutral-600">
                              ·
                            </span>
                            <span>
                              {ev.isAllDay ? t('calendar.allDay', '종일') : vm.timing.localStartTime}
                            </span>
                            {recShort && (
                              <>
                                <span aria-hidden="true" className="text-neutral-600">
                                  ·
                                </span>
                                <span className="text-neutral-300">{recShort}</span>
                              </>
                            )}
                            {chk.total > 0 && (
                              <>
                                <span aria-hidden="true" className="text-neutral-600">
                                  ·
                                </span>
                                <span>
                                  {lt('체크', 'Check', 'チェック')} {chk.done}/{chk.total}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 우측 데스크톱 인스펙터 패널 (DayAgendaView와 동일한 즉시 인라인 편집 경험) */}
      <div className="hidden lg:flex h-full shrink-0">
        <DayInspectorPanel
          selectedDate={selectedDate}
          events={selectedDateEvents}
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
          onOpenCreateEvent={onOpenCreateEvent}
          onShareEvent={onShareEvent}
        />
      </div>

      {/* 모바일(< md) 하단 시트 · 태블릿(md~lg) 우측 슬라이드 드로어 */}
      {selectedEvent && (
        <div
          onClick={() => onSelectEvent(null)}
          className="event-detail-backdrop lg:hidden fixed inset-0 z-50 flex items-end md:items-stretch justify-center md:justify-end p-0 bg-black/50 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="event-detail-sheet w-full md:w-[min(480px,92vw)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] md:border-y-0 md:border-r-0 md:border-l rounded-t-2xl md:rounded-none shadow-2xl overflow-hidden flex flex-col max-h-[88dvh] md:max-h-full md:h-full"
          >
            <div
              aria-hidden="true"
              className="md:hidden w-9 h-1 rounded-full bg-white/20 mx-auto mt-2.5 mb-0.5 shrink-0"
            />
            <EventDetailContent
              event={
                (byEventId.get(selectedEvent.id) ?? getViewModel(selectedEvent)).event
              }
              viewerTimeZone={viewerTimeZone}
              hasConflict={selectedEventConflict}
              projects={projects}
              variant="panel"
              onUpdateProject={onUpdateProject}
              onUpdateTimeZone={onUpdateTimeZone}
              onUpdateLocation={onUpdateLocation}
              onUpdateEventFields={onUpdateEventFields}
              onToggleComplete={onToggleComplete}
              onToggleChecklistItem={onToggleChecklistItem}
              onAddChecklistItem={onAddChecklistItem}
              onUpdateChecklistItemText={onUpdateChecklistItemText}
              onDeleteChecklistItem={onDeleteChecklistItem}
              onShare={onShareEvent}
              onDelete={(id) => {
                onSelectEvent(null);
                onDeleteEvent(id);
              }}
              onClose={() => onSelectEvent(null)}
            />
            <div className="p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:py-2.5 md:px-5 bg-[var(--bg-elevated)] border-t border-[var(--border-subtle)] flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onSelectEvent(null)}
                className="w-full md:w-auto px-4 py-2.5 md:py-1.5 rounded-xl md:rounded-lg bg-[var(--bg-hover)] hover:bg-[var(--bg-active)] text-[var(--text-primary)] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {t('common.close', '닫기')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

function areOperationsRunsheetViewPropsEqual(
  prev: OperationsRunsheetViewProps,
  next: OperationsRunsheetViewProps
): boolean {
  return (
    prev.selectedDate === next.selectedDate &&
    prev.selectedEvent === next.selectedEvent &&
    prev.viewerTimeZone === next.viewerTimeZone &&
    prev.selectedProjectId === next.selectedProjectId &&
    prev.emptyGuideText === next.emptyGuideText &&
    prev.isWorkspaceEmpty === next.isWorkspaceEmpty &&
    prev.onSelectDate === next.onSelectDate &&
    prev.onSelectEvent === next.onSelectEvent &&
    prev.onDeleteEvent === next.onDeleteEvent &&
    prev.onToggleComplete === next.onToggleComplete &&
    prev.onToggleChecklistItem === next.onToggleChecklistItem &&
    prev.onUpdateProject === next.onUpdateProject &&
    prev.onUpdateTimeZone === next.onUpdateTimeZone &&
    prev.onUpdateLocation === next.onUpdateLocation &&
    prev.onUpdateEventFields === next.onUpdateEventFields &&
    prev.onAddChecklistItem === next.onAddChecklistItem &&
    prev.onUpdateChecklistItemText === next.onUpdateChecklistItemText &&
    prev.onDeleteChecklistItem === next.onDeleteChecklistItem &&
    prev.onOpenCreateEvent === next.onOpenCreateEvent &&
    prev.onShareEvent === next.onShareEvent &&
    prev.onQuickAiPromptForDate === next.onQuickAiPromptForDate &&
    prev.onRequestReverseMilestones === next.onRequestReverseMilestones &&
    prev.onLoadSampleData === next.onLoadSampleData &&
    areShallowArraysEqual(prev.events, next.events) &&
    areShallowArraysEqual(prev.selectedDateEvents, next.selectedDateEvents) &&
    areShallowArraysEqual(prev.projects, next.projects) &&
    areShallowArraysEqual(prev.comparedProjectIds, next.comparedProjectIds)
  );
}

export const OperationsRunsheetView = React.memo(
  OperationsRunsheetViewComponent,
  areOperationsRunsheetViewPropsEqual
);
