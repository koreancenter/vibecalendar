import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Clock,
  MapPin,
  Trash2,
  CheckCircle,
  Circle,
  CheckSquare,
  Square,
  Download,
  AlertTriangle,
  X,
  FileText,
  ListTodo,
  FolderKanban,
  Share2,
  Plus,
  Loader2,
  Search,
  Pencil,
  Check,
  Repeat,
  History,
  RotateCcw,
  Lock,
  RefreshCw,
  Bell,
  BellOff,
  ChevronDown,
  Phone,
  Smartphone,
} from 'lucide-react';
import {
  CalendarCategory,
  CalendarEventItem,
  ProjectItem,
  RecurrenceFrequency,
} from '../types';
import { useLocaleText } from '../i18n/useLocaleText';
import { CALENDAR_CATEGORIES, getLocalizedCategory } from '../constants/categories';
import { formatLocalizedEventFields } from '../utils/eventLocalization';
import {
  detectBrowserTimeZone,
  getLocalizedTimeZoneCity,
  GLOBAL_EVENT_TIMEZONES,
  isValidTimeZone,
  projectEventToViewerTimeZone,
  TimeZoneOption,
} from '../shared/timeZoneUtils';
import {
  hasValidCoordinates,
  normalizeCoordinates,
  parseCoordinatePairFromString,
} from '../shared/locationUtils';
import {
  getLocalizedRecurrenceOptions,
  resolveMasterEventId,
} from '../shared/recurrenceUtils';
import {
  formatLeadMinutesLabel,
  getLocalizedLeadTimePresetOptions,
  MAX_CUSTOM_LEAD_MINUTES,
  MAX_LEAD_TIMES_PER_ITEM,
  normalizeLeadMinutesList,
  summarizeLeadMinutesList,
} from '../shared/notificationSchema';
import { useEventHistoryOptional } from '../hooks/useEventHistory';
import {
  describeEventFieldChanges,
  formatHistoryTimestamp,
} from '../utils/eventHistoryDiff';
import { resolveEventLuxuryTheme } from '../utils/eventTheme';
import { generateIcsContent, downloadIcsFile } from '../utils/icsExport';
import { resolveLocationDetails } from '../services/agentApi';
import { LocationPinPreviewCard } from './LocationPinPreviewCard';

interface EventDetailContentProps {
  event: CalendarEventItem;
  viewerTimeZone?: string;
  hasConflict?: boolean;
  projects?: ProjectItem[];
  variant?: 'modal' | 'panel';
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
  onToggleComplete: (id: string) => void;
  onToggleChecklistItem: (eventId: string, itemId: string) => void;
  onAddChecklistItem?: (eventId: string, text: string) => void;
  onUpdateChecklistItemText?: (eventId: string, itemId: string, text: string) => void;
  onDeleteChecklistItem?: (eventId: string, itemId: string) => void;
  onShare?: (event: CalendarEventItem) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

export const EventDetailContent: React.FC<EventDetailContentProps> = ({
  event,
  viewerTimeZone,
  hasConflict = false,
  projects = [],
  variant = 'modal',
  onUpdateProject,
  onUpdateTimeZone,
  onUpdateLocation,
  onUpdateEventFields,
  onToggleComplete,
  onToggleChecklistItem,
  onAddChecklistItem,
  onUpdateChecklistItemText,
  onDeleteChecklistItem,
  onShare,
  onDelete,
  onClose,
}) => {
  const { t, lang, lt } = useLocaleText();
  const localizedEvent = useMemo(
    () => formatLocalizedEventFields(event, { locale: lang }),
    [event, lang]
  );
  const recurrenceOptions = useMemo(() => getLocalizedRecurrenceOptions(lang), [lang]);
  const leadTimePresetOptions = useMemo(() => getLocalizedLeadTimePresetOptions(lang), [lang]);
  const theme = resolveEventLuxuryTheme(event, projects);
  const currentProject = theme.project;
  const isPanel = variant === 'panel';
  const isReadOnlyExternal = Boolean(event.externalSync?.readOnly);
  const isMaskedExternal = Boolean(event.externalSync?.isMasked);
  const effectiveUpdateEventFields = isReadOnlyExternal ? undefined : onUpdateEventFields;
  const effectiveUpdateLocation = isReadOnlyExternal ? undefined : onUpdateLocation;
  const effectiveUpdateTimeZone = isReadOnlyExternal ? undefined : onUpdateTimeZone;
  const effectiveAddChecklistItem = isReadOnlyExternal ? undefined : onAddChecklistItem;
  const effectiveUpdateChecklistItemText = isReadOnlyExternal ? undefined : onUpdateChecklistItemText;
  const effectiveDeleteChecklistItem = isReadOnlyExternal ? undefined : onDeleteChecklistItem;

  const externalProviderLabel = event.externalSync
    ? event.externalSync.provider === 'google'
      ? 'Google Calendar'
      : event.externalSync.provider === 'microsoft'
      ? 'Microsoft Outlook'
      : 'CalDAV'
    : null;

  const [isEditingLocation, setIsEditingLocation] = useState(false);
  const [locDraft, setLocDraft] = useState(event.location || '');
  const [addrDraft, setAddrDraft] = useState(event.locationAddress || '');
  const [phoneDraft, setPhoneDraft] = useState(event.locationPhone || '');
  const [mobilePhoneDraft, setMobilePhoneDraft] = useState(event.locationMobilePhone || '');
  const [latDraft, setLatDraft] = useState(
    hasValidCoordinates(event.locationLat, event.locationLng)
      ? event.locationLat!.toFixed(6)
      : ''
  );
  const [lngDraft, setLngDraft] = useState(
    hasValidCoordinates(event.locationLat, event.locationLng)
      ? event.locationLng!.toFixed(6)
      : ''
  );
  const [coordError, setCoordError] = useState<string | null>(null);
  const [isResolvingLocation, setIsResolvingLocation] = useState(false);
  const [resolveNotice, setResolveNotice] = useState<string | null>(null);

  const [isEditingCore, setIsEditingCore] = useState(false);
  const [titleDraft, setTitleDraft] = useState(event.title);
  const [dateDraft, setDateDraft] = useState(event.date);
  const [endDateDraft, setEndDateDraft] = useState(event.endDate || '');
  const [isAllDayDraft, setIsAllDayDraft] = useState(event.isAllDay);
  const [startTimeDraft, setStartTimeDraft] = useState(event.startTime);
  const [endTimeDraft, setEndTimeDraft] = useState(event.endTime);
  const [recurrenceFreqDraft, setRecurrenceFreqDraft] = useState<RecurrenceFrequency | 'none'>(
    event.recurrence?.frequency || 'none'
  );
  const [recurrenceUntilDraft, setRecurrenceUntilDraft] = useState(event.recurrence?.until || '');
  const [coreError, setCoreError] = useState<string | null>(null);

  const [isEditingContent, setIsEditingContent] = useState(false);
  const [contentDraft, setContentDraft] = useState(event.content || '');

  const [newCheckItemText, setNewCheckItemText] = useState('');
  const [editingCheckId, setEditingCheckId] = useState<string | null>(null);
  const [editingCheckText, setEditingCheckText] = useState('');
  const [isHistoryExpanded, setIsHistoryExpanded] = useState(false);
  const [isReminderEditorOpen, setIsReminderEditorOpen] = useState(false);
  const [customLeadInput, setCustomLeadInput] = useState('');

  const historyApi = useEventHistoryOptional();
  const masterEventId = useMemo(() => resolveMasterEventId(event.id), [event.id]);
  const eventHistoryEntries = useMemo(
    () => (historyApi ? historyApi.getEntriesForEvent(masterEventId) : []),
    [historyApi, masterEventId]
  );
  const restorableEntriesCount = useMemo(
    () =>
      eventHistoryEntries.filter((entry) =>
        entry.beforeEvents.some((ev) => ev.id === masterEventId)
      ).length,
    [eventHistoryEntries, masterEventId]
  );

  useEffect(() => {
    setIsEditingLocation(false);
    setLocDraft(event.location || '');
    setAddrDraft(event.locationAddress || '');
    setPhoneDraft(event.locationPhone || '');
    setMobilePhoneDraft(event.locationMobilePhone || '');
    const valid = hasValidCoordinates(event.locationLat, event.locationLng);
    setLatDraft(valid ? event.locationLat!.toFixed(6) : '');
    setLngDraft(valid ? event.locationLng!.toFixed(6) : '');
    setCoordError(null);
    setIsResolvingLocation(false);
    setResolveNotice(null);
  }, [
    event.id,
    event.location,
    event.locationAddress,
    event.locationLat,
    event.locationLng,
    event.locationPhone,
    event.locationMobilePhone,
  ]);

  useEffect(() => {
    setIsEditingCore(false);
    setTitleDraft(event.title);
    setDateDraft(event.date);
    setEndDateDraft(event.endDate || '');
    setIsAllDayDraft(event.isAllDay);
    setStartTimeDraft(event.startTime);
    setEndTimeDraft(event.endTime);
    setRecurrenceFreqDraft(event.recurrence?.frequency || 'none');
    setRecurrenceUntilDraft(event.recurrence?.until || '');
    setCoreError(null);
  }, [
    event.id,
    event.title,
    event.date,
    event.endDate,
    event.isAllDay,
    event.startTime,
    event.endTime,
    event.recurrence?.frequency,
    event.recurrence?.until,
  ]);

  useEffect(() => {
    setIsEditingContent(false);
    setContentDraft(event.content || '');
  }, [event.id, event.content]);

  useEffect(() => {
    setNewCheckItemText('');
    setEditingCheckId(null);
    setEditingCheckText('');
    setIsHistoryExpanded(false);
    setIsReminderEditorOpen(false);
    setCustomLeadInput('');
  }, [event.id]);

  const safeViewerZone = useMemo(
    () =>
      viewerTimeZone && isValidTimeZone(viewerTimeZone)
        ? viewerTimeZone
        : detectBrowserTimeZone(),
    [viewerTimeZone]
  );

  const timing = useMemo(
    () => projectEventToViewerTimeZone(event, safeViewerZone, lang),
    [event, safeViewerZone, lang]
  );

  const timeZoneOptions = useMemo(() => {
    const map = new Map<string, TimeZoneOption>();
    if (!GLOBAL_EVENT_TIMEZONES.some((tz) => tz.iana === timing.viewerMeta.iana)) {
      map.set(timing.viewerMeta.iana, timing.viewerMeta);
    }
    if (!GLOBAL_EVENT_TIMEZONES.some((tz) => tz.iana === timing.sourceMeta.iana)) {
      map.set(timing.sourceMeta.iana, timing.sourceMeta);
    }
    for (const tz of GLOBAL_EVENT_TIMEZONES) {
      map.set(tz.iana, tz);
    }
    return Array.from(map.values());
  }, [timing.viewerMeta, timing.sourceMeta]);

  const handleDownloadSingleIcs = () => {
    const ics = generateIcsContent([event], event.title);
    downloadIcsFile(`${event.title}.ics`, ics);
  };

  const handleCoordinateInputChange = (field: 'lat' | 'lng', rawVal: string) => {
    setCoordError(null);
    // "37.566535, 126.977969" 형태 붙여넣기 시 위도·경도 자동 분리
    const pair = parseCoordinatePairFromString(rawVal);
    if (pair) {
      setLatDraft(pair.lat.toFixed(6));
      setLngDraft(pair.lng.toFixed(6));
      return;
    }
    if (field === 'lat') {
      setLatDraft(rawVal);
    } else {
      setLngDraft(rawVal);
    }
  };

  const handleAutoResolveInView = async () => {
    if (!onUpdateLocation || isResolvingLocation) return;
    const queryLoc = event.location || event.title;
    setIsResolvingLocation(true);
    setResolveNotice(null);
    try {
      const res = await resolveLocationDetails({
        location: queryLoc,
        locationAddress: event.locationAddress,
      });
      if (res.found) {
        onUpdateLocation(
          event.id,
          res.location || event.location,
          res.locationAddress || event.locationAddress,
          res.locationLat ?? event.locationLat,
          res.locationLng ?? event.locationLng
        );
      } else {
        setResolveNotice(
          lt(
            '검색으로 확인되는 외부 도로명 주소·좌표가 없어 직접 편집에서 입력할 수 있습니다.',
            'No matching street address or coordinates found. You can enter them manually via Edit.',
            '検索で一致する住所・座標が見つかりませんでした。編集から手動で入力できます。'
          )
        );
      }
    } catch (err: unknown) {
      setResolveNotice(
        err instanceof Error && err.message
          ? err.message
          : lt(
              '위치 정보를 조회하지 못했습니다. 편집에서 직접 입력해 주세요.',
              'Failed to look up location details. Please enter them manually.',
              '位置情報を取得できませんでした。編集から手動で入力してください。'
            )
      );
    } finally {
      setIsResolvingLocation(false);
    }
  };

  const handleAutoResolveInEditor = async () => {
    if (isResolvingLocation) return;
    const queryLoc = locDraft.trim() || addrDraft.trim() || event.title;
    if (!queryLoc) {
      setCoordError(
        lt(
          '탐색할 장소명이나 주소를 먼저 입력해 주세요.',
          'Please enter a place name or address first.',
          '検索する場所名または住所を先に入力してください。'
        )
      );
      return;
    }
    setIsResolvingLocation(true);
    setCoordError(null);
    try {
      const res = await resolveLocationDetails({
        location: locDraft.trim() || queryLoc,
        locationAddress: addrDraft.trim() || undefined,
      });
      if (res.found) {
        if (res.location && !locDraft.trim()) {
          setLocDraft(res.location);
        }
        if (res.locationAddress) {
          setAddrDraft(res.locationAddress);
        }
        if (res.locationLat !== undefined && res.locationLng !== undefined) {
          setLatDraft(res.locationLat.toFixed(6));
          setLngDraft(res.locationLng.toFixed(6));
        }
      } else {
        setCoordError(
          lt(
            '외부 검색에서 정확한 주소·위경도를 찾지 못했습니다. 직접 입력해 주세요.',
            'Could not find an exact address or coordinates. Please enter them manually.',
            '外部検索で正確な住所・緯度経度が見つかりませんでした。手動で入力してください。'
          )
        );
      }
    } catch (err: unknown) {
      setCoordError(
        err instanceof Error && err.message
          ? err.message
          : lt(
              '위치 탐색 중 오류가 발생했습니다.',
              'An error occurred while searching for location.',
              '位置検索中にエラーが発生しました。'
            )
      );
    } finally {
      setIsResolvingLocation(false);
    }
  };

  const handleSaveLocation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateLocation) return;

    const trimmedLat = latDraft.trim();
    const trimmedLng = lngDraft.trim();

    let nextLat: number | undefined;
    let nextLng: number | undefined;

    if (trimmedLat || trimmedLng) {
      if (!trimmedLat || !trimmedLng) {
        setCoordError(
          lt(
            '위도와 경도를 함께 입력하거나 모두 비워 주세요.',
            'Enter both latitude and longitude, or leave both empty.',
            '緯度と経度を両方入力するか、どちらも空にしてください。'
          )
        );
        return;
      }
      const norm = normalizeCoordinates(trimmedLat, trimmedLng);
      if (norm.locationLat === undefined || norm.locationLng === undefined) {
        setCoordError(
          lt(
            '유효한 WGS84 위도(-90 ~ 90) 및 경도(-180 ~ 180) 숫자를 입력해 주세요.',
            'Please enter valid WGS84 latitude (-90 to 90) and longitude (-180 to 180).',
            '有効なWGS84緯度（-90～90）および経度（-180～180）を入力してください。'
          )
        );
        return;
      }
      nextLat = norm.locationLat;
      nextLng = norm.locationLng;
    }

    onUpdateLocation(
      event.id,
      locDraft,
      addrDraft,
      nextLat,
      nextLng,
      phoneDraft,
      mobilePhoneDraft
    );
    setIsEditingLocation(false);
  };

  const handleSaveCoreFields = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateEventFields) return;
    const cleanTitle = titleDraft.trim();
    if (!cleanTitle) {
      setCoreError(
        lt(
          '일정 제목을 입력해 주세요.',
          'Please enter an event title.',
          '予定タイトルを入力してください。'
        )
      );
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateDraft)) {
      setCoreError(
        lt(
          '유효한 시작 날짜를 선택해 주세요.',
          'Please select a valid start date.',
          '有効な開始日を選択してください。'
        )
      );
      return;
    }
    if (endDateDraft && endDateDraft < dateDraft) {
      setCoreError(
        lt(
          '종료일은 시작일 이후여야 합니다.',
          'End date must be on or after the start date.',
          '終了日は開始日以降である必要があります。'
        )
      );
      return;
    }
    if (!isAllDayDraft && endTimeDraft <= startTimeDraft) {
      setCoreError(
        lt(
          '종료 시간은 시작 시간보다 늦어야 합니다.',
          'End time must be later than start time.',
          '終了時刻は開始時刻より後である必要があります。'
        )
      );
      return;
    }
    if (recurrenceFreqDraft !== 'none' && recurrenceUntilDraft && recurrenceUntilDraft < dateDraft) {
      setCoreError(
        lt(
          '반복 종료일은 시작일 이후여야 합니다.',
          'Recurrence end date must be on or after the start date.',
          '繰り返しの終了日は開始日以降である必要があります。'
        )
      );
      return;
    }
    onUpdateEventFields(
      event.id,
      {
        title: cleanTitle,
        date: dateDraft,
        endDate: endDateDraft && endDateDraft > dateDraft ? endDateDraft : undefined,
        isAllDay: isAllDayDraft,
        startTime: startTimeDraft,
        endTime: endTimeDraft,
        recurrence:
          recurrenceFreqDraft !== 'none'
            ? {
                frequency: recurrenceFreqDraft,
                ...(recurrenceUntilDraft && recurrenceUntilDraft >= dateDraft
                  ? { until: recurrenceUntilDraft }
                  : {}),
              }
            : undefined,
      },
      lt(
        '일정 제목 및 일시가 수정되었습니다.',
        'Event title and date/time updated.',
        '予定のタイトルと日時を更新しました。'
      )
    );
    setIsEditingCore(false);
    setCoreError(null);
  };

  const handleSaveContent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateEventFields) return;
    onUpdateEventFields(
      event.id,
      { content: contentDraft.trim() || undefined },
      contentDraft.trim()
        ? lt(
            '일정 상세 메모가 저장되었습니다.',
            'Event notes saved.',
            '予定の詳細メモを保存しました。'
          )
        : lt(
            '일정 상세 메모가 비워졌습니다.',
            'Event notes cleared.',
            '予定の詳細メモを消去しました。'
          )
    );
    setIsEditingContent(false);
  };

  const handleSubmitNewChecklistItem = () => {
    if (!onAddChecklistItem) return;
    const trimmed = newCheckItemText.trim();
    if (!trimmed) return;
    onAddChecklistItem(event.id, trimmed);
    setNewCheckItemText('');
  };

  const handleCommitCheckEdit = (itemId: string) => {
    const trimmed = editingCheckText.trim();
    if (trimmed && onUpdateChecklistItemText) {
      onUpdateChecklistItemText(event.id, itemId, trimmed);
    }
    setEditingCheckId(null);
    setEditingCheckText('');
  };

  const hasAnyLocationData = Boolean(
    event.location ||
      event.locationAddress ||
      event.locationPhone ||
      event.locationMobilePhone ||
      hasValidCoordinates(event.locationLat, event.locationLng)
  );

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* 상단 액션 헤더 (Smoked Obsidian + Zero-Pill 무박스 메타데이터) */}
      <div
        className={
          isPanel
            ? 'h-11 px-5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0 bg-[var(--bg-surface)]'
            : 'px-4 py-3 sm:px-6 sm:py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 sm:gap-3 shrink-0 bg-[var(--bg-surface)]'
        }
      >
        <div className="flex items-center gap-1.5 text-xs text-neutral-400 min-w-0 truncate">
          <span className={`w-[6px] h-[6px] rounded-full shrink-0 ${theme.dotClass}`} />
          {currentProject && (
            <>
              <span
                className={`font-medium truncate max-w-[140px] ${theme.accentTextClass}`}
                title={currentProject.name}
              >
                {currentProject.code || currentProject.name}
              </span>
              <span aria-hidden="true" className="text-neutral-600 shrink-0">
                ·
              </span>
            </>
          )}
          {effectiveUpdateEventFields ? (
            <select
              value={event.category}
              onChange={(e) => {
                const catLabel = getLocalizedCategory(e.target.value, t);
                effectiveUpdateEventFields(
                  event.id,
                  { category: e.target.value as CalendarCategory },
                  lt(
                    `분류가 '${catLabel}'(으)로 변경되었습니다.`,
                    `Category changed to '${catLabel}'.`,
                    `カテゴリーを「${catLabel}」に変更しました。`
                  )
                );
              }}
              aria-label={lt('일정 분류 변경', 'Change event category', '予定カテゴリーを変更')}
              className="bg-transparent hover:text-white text-neutral-300 text-xs outline-hidden cursor-pointer shrink-0"
            >
              {CALENDAR_CATEGORIES.map((cat) => (
                <option key={cat} value={cat} className="bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                  {getLocalizedCategory(cat, t)}
                </option>
              ))}
            </select>
          ) : (
            <span className="text-neutral-300 shrink-0">{getLocalizedCategory(event.category, t)}</span>
          )}

          {externalProviderLabel && (
            <>
              <span aria-hidden="true" className="text-neutral-600 shrink-0">
                ·
              </span>
              <span className="inline-flex items-center gap-1 text-neutral-400 truncate">
                {isMaskedExternal ? (
                  <Lock className="w-3 h-3 text-neutral-500 shrink-0" />
                ) : (
                  <RefreshCw className="w-3 h-3 text-neutral-500 shrink-0" />
                )}
                <span className="truncate">
                  {externalProviderLabel}
                  {isMaskedExternal
                    ? lt(' · 마스킹', ' · Masked', ' · マスク')
                    : isReadOnlyExternal
                    ? lt(' · 읽기 전용', ' · Read-only', ' · 読み取り専用')
                    : lt(' · 하이브리드', ' · Hybrid', ' · ハイブリッド')}
                </span>
              </span>
            </>
          )}

          {hasConflict && (
            <>
              <span aria-hidden="true" className="text-neutral-600 shrink-0">
                ·
              </span>
              <span className="inline-flex items-center gap-1 text-amber-300 shrink-0">
                <AlertTriangle className="w-3 h-3 shrink-0" />
                <span>{lt('시간 겹침', 'Time Conflict', '時間の重複')}</span>
              </span>
            </>
          )}

          {event.isCompleted && (
            <>
              <span aria-hidden="true" className="text-neutral-600 shrink-0">
                ·
              </span>
              <span className="inline-flex items-center gap-1 text-emerald-300 shrink-0">
                <CheckCircle className="w-3 h-3 shrink-0" />
                <span>{lt('완료됨', 'Completed', '完了')}</span>
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {historyApi && (
            <button
              type="button"
              onClick={() => setIsHistoryExpanded((prev) => !prev)}
              aria-expanded={isHistoryExpanded}
              className={`relative min-h-8 min-w-8 sm:min-h-0 sm:min-w-0 p-2 sm:p-1.5 rounded-lg inline-flex items-center justify-center transition-colors cursor-pointer ${
                isHistoryExpanded
                  ? 'bg-white/[0.10] text-white'
                  : restorableEntriesCount > 0
                  ? 'text-neutral-300 hover:text-white hover:bg-white/[0.08]'
                  : 'text-neutral-500 hover:text-neutral-200 hover:bg-white/[0.08]'
              }`}
              title={
                restorableEntriesCount > 0
                  ? lt(
                      `이 일정의 수정 히스토리 (${restorableEntriesCount}건)`,
                      `Edit history for this event (${restorableEntriesCount})`,
                      `この予定の編集履歴（${restorableEntriesCount}件）`
                    )
                  : lt('이 일정의 수정 히스토리', 'Edit history for this event', 'この予定の編集履歴')
              }
            >
              <History className="w-4 h-4" />
              {restorableEntriesCount > 0 && !isHistoryExpanded && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 right-1.5 w-1 h-1 rounded-full bg-white/75"
                />
              )}
            </button>
          )}
          {onShare && (
            <button
              type="button"
              onClick={() => onShare(event)}
              className="min-h-8 min-w-8 sm:min-h-0 sm:min-w-0 p-2 sm:p-1.5 rounded-lg inline-flex items-center justify-center text-neutral-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
              title={lt('브리핑 패스 공유', 'Share Briefing Pass', 'ブリーフィングパスを共有')}
            >
              <Share2 className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={handleDownloadSingleIcs}
            className="min-h-8 min-w-8 sm:min-h-0 sm:min-w-0 p-2 sm:p-1.5 rounded-lg inline-flex items-center justify-center text-neutral-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
            title={lt('ICS 파일 다운로드', 'Download ICS file', 'ICSファイルをダウンロード')}
          >
            <Download className="w-4 h-4" />
          </button>
          {!isReadOnlyExternal && (
            <button
              type="button"
              onClick={() => onDelete(event.id)}
              className="min-h-8 min-w-8 sm:min-h-0 sm:min-w-0 p-2 sm:p-1.5 rounded-lg inline-flex items-center justify-center text-neutral-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
              title={lt('일정 삭제', 'Delete event', '予定を削除')}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="min-h-8 min-w-8 sm:min-h-0 sm:min-w-0 p-2 sm:p-1.5 rounded-lg inline-flex items-center justify-center text-neutral-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
            title={lt('닫기', 'Close', '閉じる')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 본문 스크롤 영역 (에디토리얼 헤어라인 브리핑 시트) */}
      <div className="flex-1 px-4 py-4 sm:px-6 sm:py-5 overflow-y-auto select-text">
        {/* 선택된 일정 전용 단계별 수정 히스토리 패널 */}
        {isHistoryExpanded && historyApi && (
          <div className="mb-5 pb-4 border-b border-white/[0.07] select-none">
            <div className="pb-2 border-b border-white/[0.06] flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs">
                <History className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                <span className="font-medium text-neutral-100">
                  {lt('수정 히스토리', 'Edit History', '編集履歴')}
                </span>
                {eventHistoryEntries.length > 0 && (
                  <>
                    <span aria-hidden="true" className="text-neutral-600">
                      ·
                    </span>
                    <span className="font-mono text-[11px] text-neutral-400 tabular-nums">
                      {lt(
                        `${eventHistoryEntries.length}건`,
                        `${eventHistoryEntries.length}`,
                        `${eventHistoryEntries.length}件`
                      )}
                    </span>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => setIsHistoryExpanded(false)}
                className="text-[11px] text-neutral-500 hover:text-neutral-200 transition-colors cursor-pointer"
              >
                {lt('접기', 'Collapse', '折りたたむ')}
              </button>
            </div>

            {eventHistoryEntries.length === 0 ? (
              <div className="px-3.5 py-4 text-center text-xs text-neutral-500">
                {lt(
                  '현재 세션에서 기록된 변경 내역이 없습니다',
                  'No changes recorded in the current session',
                  '現在のセッションで記録された変更はありません'
                )}
              </div>
            ) : (
              <div className="max-h-48 overflow-y-auto p-1.5 space-y-0.5">
                {eventHistoryEntries.map((entry) => {
                  const beforeEv = entry.beforeEvents.find((ev) => ev.id === masterEventId);
                  const afterEv = entry.afterEvents.find((ev) => ev.id === masterEventId);
                  const perEventDiff =
                    beforeEv && afterEv
                      ? describeEventFieldChanges(beforeEv, afterEv, lang)
                      : entry.detail;

                  return (
                    <div
                      key={entry.id}
                      className="px-2.5 py-1.5 rounded-lg hover:bg-white/[0.04] flex items-center justify-between gap-2.5 transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs text-neutral-200 truncate">
                          {perEventDiff || entry.label}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-neutral-500 font-mono tabular-nums truncate">
                          <span>{formatHistoryTimestamp(entry.timestamp, lang)}</span>
                          <span aria-hidden="true" className="text-neutral-600">
                            ·
                          </span>
                          <span className="font-sans truncate">{entry.label}</span>
                        </div>
                      </div>

                      {beforeEv ? (
                        <button
                          type="button"
                          onClick={() => historyApi.restoreEventSnapshot(entry.id, masterEventId)}
                          className="h-6 px-2 rounded-md bg-white/[0.05] hover:bg-white/[0.12] border border-white/[0.08] text-[11px] text-neutral-200 hover:text-white inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <RotateCcw className="w-2.5 h-2.5 shrink-0" />
                          <span>{lt('이전 상태 복원', 'Restore', '以前の状態に戻す')}</span>
                        </button>
                      ) : (
                        <span className="text-[11px] text-neutral-500 whitespace-nowrap shrink-0">
                          {lt('최초 등록', 'Created', '初回登録')}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
        {/* 제목 & 완료 토글 + 인라인 일시·시간대 편집 */}
        {isEditingCore ? (
          <form
            onSubmit={handleSaveCoreFields}
            className="mb-4 p-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-3"
          >
            <div>
              <label className="block text-[11px] text-neutral-400 mb-1">
                {lt('일정 제목', 'Event Title', '予定タイトル')}
              </label>
              <input
                type="text"
                value={titleDraft}
                onChange={(e) => {
                  setTitleDraft(e.target.value);
                  if (coreError) setCoreError(null);
                }}
                autoFocus
                className="w-full h-9 px-3 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-neutral-400 mb-1">
                  {lt('시작일', 'Start Date', '開始日')}
                </label>
                <input
                  type="date"
                  value={dateDraft}
                  onChange={(e) => {
                    setDateDraft(e.target.value);
                    if (endDateDraft && endDateDraft < e.target.value) {
                      setEndDateDraft('');
                    }
                  }}
                  className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs font-mono tabular-nums text-[var(--text-primary)] outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] text-neutral-400 mb-1">
                  {lt('종료일 (다일)', 'End Date (Multi-day)', '終了日（複数日）')}
                </label>
                <input
                  type="date"
                  min={dateDraft}
                  value={endDateDraft}
                  onChange={(e) => setEndDateDraft(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs font-mono tabular-nums text-[var(--text-primary)] outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <label className="inline-flex items-center gap-1.5 text-xs text-neutral-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isAllDayDraft}
                  onChange={(e) => setIsAllDayDraft(e.target.checked)}
                  className="rounded border-[var(--border-strong)] bg-[var(--bg-canvas)] accent-[var(--text-primary)] cursor-pointer"
                />
                <span>{lt('종일 일정', 'All-day event', '終日予定')}</span>
              </label>

              {!isAllDayDraft && (
                <div className="flex items-center gap-1.5 font-mono tabular-nums text-xs">
                  <input
                    type="time"
                    value={startTimeDraft}
                    onChange={(e) => setStartTimeDraft(e.target.value)}
                    className="h-8 px-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs font-mono tabular-nums text-[var(--text-primary)] outline-none"
                  />
                  <span className="text-neutral-500">–</span>
                  <input
                    type="time"
                    value={endTimeDraft}
                    onChange={(e) => setEndTimeDraft(e.target.value)}
                    className="h-8 px-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs font-mono tabular-nums text-[var(--text-primary)] outline-none"
                  />
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-white/[0.06] grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-neutral-400 mb-1 flex items-center gap-1">
                  <Repeat className="w-3 h-3 text-neutral-500 shrink-0" />
                  <span>{lt('반복 주기', 'Repeat', '繰り返し')}</span>
                </label>
                <select
                  value={recurrenceFreqDraft}
                  onChange={(e) => {
                    const nextVal = e.target.value as RecurrenceFrequency | 'none';
                    setRecurrenceFreqDraft(nextVal);
                    if (nextVal === 'none') {
                      setRecurrenceUntilDraft('');
                    }
                  }}
                  className="w-full h-8 px-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none cursor-pointer"
                >
                  {recurrenceOptions.map((opt) => (
                    <option key={opt.value} value={opt.value} className="bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {recurrenceFreqDraft !== 'none' && (
                <div>
                  <label className="block text-[11px] text-neutral-400 mb-1">
                    {lt('반복 종료일', 'Repeat Until', '繰り返し終了日')}
                  </label>
                  <input
                    type="date"
                    min={dateDraft}
                    value={recurrenceUntilDraft}
                    onChange={(e) => setRecurrenceUntilDraft(e.target.value)}
                    className="w-full h-8 px-2.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs font-mono tabular-nums text-[var(--text-primary)] outline-none"
                  />
                </div>
              )}
            </div>

            {coreError && <p className="text-[11px] text-rose-300">{coreError}</p>}

            <div className="flex items-center justify-end gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  setTitleDraft(event.title);
                  setDateDraft(event.date);
                  setEndDateDraft(event.endDate || '');
                  setIsAllDayDraft(event.isAllDay);
                  setStartTimeDraft(event.startTime);
                  setEndTimeDraft(event.endTime);
                  setRecurrenceFreqDraft(event.recurrence?.frequency || 'none');
                  setRecurrenceUntilDraft(event.recurrence?.until || '');
                  setCoreError(null);
                  setIsEditingCore(false);
                }}
                className="h-8 px-3 rounded-lg border border-white/[0.08] bg-white/[0.02] hover:bg-white/[0.06] text-xs text-neutral-300 transition-colors cursor-pointer whitespace-nowrap"
              >
                {lt('취소', 'Cancel', 'キャンセル')}
              </button>
              <button
                type="submit"
                className="h-8 px-3.5 rounded-lg bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 text-xs font-semibold transition-opacity cursor-pointer whitespace-nowrap"
              >
                {lt('저장', 'Save', '保存')}
              </button>
            </div>
          </form>
        ) : (
          <div className="relative pl-4 flex items-start gap-3 group/core pb-4">
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute left-0 top-1 bottom-4 w-[2px] rounded-full ${theme.inlayClass}`}
            />
            <button
              type="button"
              onClick={() => onToggleComplete(event.id)}
              className="mt-1 text-neutral-400 hover:text-emerald-400 transition-colors cursor-pointer shrink-0"
              title={
                event.isCompleted
                  ? lt('완료 취소', 'Mark incomplete', '未完了に戻す')
                  : lt('일정 완료', 'Mark complete', '完了にする')
              }
            >
              {event.isCompleted ? (
                <CheckCircle className="w-5 h-5 text-emerald-400" />
              ) : (
                <Circle className="w-5 h-5" />
              )}
            </button>
            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-3">
                <h3
                  onDoubleClick={() => {
                    if (effectiveUpdateEventFields) setIsEditingCore(true);
                  }}
                  className={`text-base sm:text-[18px] font-semibold tracking-tight leading-snug break-keep ${
                    event.isCompleted ? 'line-through text-neutral-400' : 'text-white'
                  }`}
                >
                  {localizedEvent.title}
                </h3>

                {effectiveUpdateEventFields && (
                  <button
                    type="button"
                    onClick={() => setIsEditingCore(true)}
                    className="h-6 px-2 rounded-md text-[11px] text-neutral-300 hover:text-white hover:bg-white/[0.06] inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    title={lt('제목 및 일시 편집', 'Edit title & date/time', 'タイトルと日時を編集')}
                  >
                    <Pencil className="w-3 h-3 shrink-0" />
                    <span>{t('common.edit', '편집')}</span>
                  </button>
                )}
              </div>

              <div className="text-xs text-neutral-300 mt-2 flex items-center gap-2 flex-wrap font-mono tabular-nums">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <Calendar className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                  <span className="text-neutral-100">
                    {localizedEvent.endDateLabel
                      ? `${localizedEvent.dateLabel} ~ ${localizedEvent.endDateLabel}`
                      : localizedEvent.dateLabel}
                  </span>
                </span>
                <span className="text-neutral-500" aria-hidden="true">
                  ·
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <Clock className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                  <span className="text-neutral-100">
                    {localizedEvent.timeLabel}
                  </span>
                </span>

                {!event.isAllDay &&
                  (effectiveUpdateTimeZone ? (
                    <select
                      value={timing.sourceTimeZone}
                      onChange={(e) => effectiveUpdateTimeZone(event.id, e.target.value)}
                      aria-label={lt('일정 기준 시간대', 'Event reference time zone', '予定の基準タイムゾーン')}
                      title={lt('일정 시간의 기준 시간대 선택', 'Select reference time zone for this event', 'この予定の基準タイムゾーンを選択')}
                      className="bg-transparent hover:bg-white/[0.06] border border-white/[0.08] hover:border-white/[0.18] rounded px-1.5 py-0.5 text-[11px] font-mono text-neutral-200 hover:text-white outline-hidden cursor-pointer transition-colors whitespace-nowrap shrink-0"
                    >
                      {timeZoneOptions.map((tz) => (
                        <option
                          key={tz.iana}
                          value={tz.iana}
                          className="bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                        >
                          {tz.shortCode} · {getLocalizedTimeZoneCity(tz, lang)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="text-[11px] text-neutral-300 whitespace-nowrap">
                      {timing.sourceMeta.shortCode}
                    </span>
                  ))}

                {event.recurrence && (
                  <>
                    <span className="text-neutral-500" aria-hidden="true">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-1 text-neutral-200 font-sans whitespace-nowrap">
                      <Repeat className="w-3 h-3 text-neutral-300 shrink-0" />
                      <span>{localizedEvent.recurrenceLabel}</span>
                    </span>
                  </>
                )}
              </div>

              {!event.isAllDay && timing.hasOffsetDiff && (
                <p className="mt-1.5 text-[11px] font-mono tabular-nums text-neutral-300">
                  {lt(
                    `내 위치(${getLocalizedTimeZoneCity(timing.viewerMeta, lang)}) 기준 `,
                    `Local (${getLocalizedTimeZoneCity(timing.viewerMeta, lang)}): `,
                    `現在地（${getLocalizedTimeZoneCity(timing.viewerMeta, lang)}）基準 `
                  )}
                  {timing.localDate !== event.date ? `${timing.localDate} ` : ''}
                  <span className="text-neutral-100">
                    {timing.localStartTime} – {timing.localEndTime}
                  </span>{' '}
                  <span className="text-neutral-400">{timing.viewerMeta.shortCode}</span>
                </p>
              )}
            </div>
          </div>
        )}

        {isMaskedExternal && (
          <div className="mb-3 py-2.5 px-3 rounded-lg bg-white/[0.02] border border-white/[0.06] text-xs text-neutral-300 leading-relaxed flex items-start gap-2.5 select-none">
            <Lock className="w-3.5 h-3.5 text-neutral-300 shrink-0 mt-0.5" />
            <span>
              {lt(
                '읽기 전용 가용시간 마스킹 모드로 동기화된 외부 일정입니다. 프라이버시 보호를 위해 원본 제목·장소·참석자·메모는 로컬 볼트에 저장되지 않으며 가용성(Busy) 시간대만 차단합니다.',
                'This external event is synced in read-only privacy masking mode. Original title, location, attendees, and notes are not stored in the local vault—only busy availability is blocked.',
                '読み取り専用の空き時間マスクモードで同期された外部予定です。プライバシー保護のため元のタイトル・場所・参加者・メモはローカルボールトに保存されず、予定あり（Busy）時間帯のみ表示されます。'
              )}
            </span>
          </div>
        )}

        {/* 컴팩트 키-밸류 메타데이터 레일 (소속 프로젝트 · 알림 리드타임 Progressive Disclosure) */}
        <div className="border-t border-white/[0.06] divide-y divide-white/[0.06]">
          {/* 소속 프로젝트 */}
          <div className="py-2.5 flex items-center justify-between text-xs gap-4">
            <div className="flex items-center gap-2 shrink-0 text-neutral-300">
              <FolderKanban className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
              <span className="font-medium">{lt('소속 프로젝트', 'Project', 'プロジェクト')}</span>
            </div>
            {onUpdateProject ? (
              <div className="flex items-center gap-1.5 min-w-0">
                {currentProject && (
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${theme.dotClass}`} />
                )}
                <select
                  value={event.projectId || ''}
                  onChange={(e) => onUpdateProject(event.id, e.target.value || undefined)}
                  className="bg-transparent hover:bg-[var(--bg-hover)] focus:bg-[var(--bg-elevated)] rounded-md px-2 py-1 text-xs font-medium text-[var(--text-primary)] outline-hidden cursor-pointer transition-colors max-w-[260px] truncate text-right"
                >
                  <option value="" className="bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                    {lt('지정 안 됨 (일반 일정)', 'Unassigned (General)', '指定なし（一般予定）')}
                  </option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id} className="bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <span className="text-neutral-300 truncate">
                {currentProject ? (
                  <span className="inline-flex items-center gap-1.5 font-medium text-white">
                    <span className={`w-1.5 h-1.5 rounded-full ${theme.dotClass}`} />
                    {currentProject.name}
                  </span>
                ) : (
                  lt('지정 안 됨', 'Unassigned', '指定なし')
                )}
              </span>
            )}
          </div>

          {/* 개별 일정 알림 리드타임 (기본 접힘 -> 클릭 시 확장) */}
          <div className="py-2.5 text-xs select-none">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 shrink-0 text-neutral-300">
                {Array.isArray(event.reminderMinutes) && event.reminderMinutes.length === 0 ? (
                  <BellOff className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                ) : (
                  <Bell className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                )}
                <span className="font-medium whitespace-nowrap">
                  {lt('일정 알림 리드타임', 'Event Reminder', '予定の通知タイミング')}
                </span>
              </div>

              {effectiveUpdateEventFields ? (
                <button
                  type="button"
                  onClick={() => setIsReminderEditorOpen((prev) => !prev)}
                  aria-expanded={isReminderEditorOpen}
                  className="inline-flex items-center gap-1.5 px-2 py-1 -mr-2 rounded-md text-xs font-mono tabular-nums text-neutral-200 hover:text-white hover:bg-white/[0.05] transition-colors cursor-pointer min-w-0"
                  title={lt('클릭하여 알림 리드타임 편집', 'Click to edit reminder timing', 'クリックして通知タイミングを編集')}
                >
                  <span className="truncate">
                    {event.reminderMinutes === undefined
                      ? lt('기본 설정 따름', 'Use default', 'デフォルト設定に従う')
                      : event.reminderMinutes.length === 0
                      ? lt('이 일정 알림 끔', 'Alert off', 'この予定の通知オフ')
                      : summarizeLeadMinutesList(event.reminderMinutes, lang)}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-neutral-500 shrink-0 transition-transform duration-150 ${
                      isReminderEditorOpen ? 'rotate-180 text-neutral-200' : ''
                    }`}
                  />
                </button>
              ) : (
                <span className="text-[11px] font-mono tabular-nums text-neutral-400 truncate">
                  {event.reminderMinutes === undefined
                    ? lt('기본 설정 따름', 'Use default', 'デフォルト設定に従う')
                    : event.reminderMinutes.length === 0
                    ? lt('이 일정 알림 끔', 'Alert off', 'この予定の通知オフ')
                    : summarizeLeadMinutesList(event.reminderMinutes, lang)}
                </span>
              )}
            </div>

            {effectiveUpdateEventFields && isReminderEditorOpen && (
              <div className="pt-3 pb-1 space-y-2">
                <div className="flex items-center gap-1 flex-wrap">
                  <button
                    type="button"
                    onClick={() =>
                      effectiveUpdateEventFields(
                        event.id,
                        { reminderMinutes: undefined },
                        lt(
                          '일정 알림이 워크스페이스 기본 설정으로 복원되었습니다.',
                          'Event reminder restored to workspace default.',
                          '予定の通知をワークスペースのデフォルトに戻しました。'
                        )
                      )
                    }
                    className={`h-7 px-2 rounded-md text-[11px] border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      event.reminderMinutes === undefined
                        ? 'bg-white/[0.12] border-white/[0.24] text-white font-medium'
                        : 'bg-transparent border-white/[0.07] text-neutral-400 hover:text-neutral-200 hover:border-white/[0.16]'
                    }`}
                  >
                    {lt('기본 설정', 'Default', 'デフォルト')}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      effectiveUpdateEventFields(
                        event.id,
                        { reminderMinutes: [] },
                        lt(
                          '이 일정의 로컬·백그라운드 알림이 해제되었습니다.',
                          'Local and background alerts disabled for this event.',
                          'この予定のローカル・バックグラウンド通知をオフにしました。'
                        )
                      )
                    }
                    className={`h-7 px-2 rounded-md text-[11px] border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      Array.isArray(event.reminderMinutes) && event.reminderMinutes.length === 0
                        ? 'bg-white/[0.12] border-white/[0.24] text-white font-medium'
                        : 'bg-transparent border-white/[0.07] text-neutral-400 hover:text-neutral-200 hover:border-white/[0.16]'
                    }`}
                  >
                    {lt('알림 끔', 'Off', '通知オフ')}
                  </button>

                  {leadTimePresetOptions.map((preset) => {
                    const activeList = Array.isArray(event.reminderMinutes)
                      ? event.reminderMinutes
                      : [];
                    const isSelected = activeList.includes(preset.minutes);
                    return (
                      <button
                        key={preset.minutes}
                        type="button"
                        onClick={() => {
                          const base = Array.isArray(event.reminderMinutes)
                            ? event.reminderMinutes
                            : [];
                          const nextList = isSelected
                            ? base.filter((m) => m !== preset.minutes)
                            : normalizeLeadMinutesList([...base, preset.minutes]).slice(
                                0,
                                MAX_LEAD_TIMES_PER_ITEM
                              );
                          const summary = summarizeLeadMinutesList(nextList, lang);
                          effectiveUpdateEventFields(
                            event.id,
                            { reminderMinutes: nextList },
                            nextList.length === 0
                              ? lt(
                                  '이 일정의 알림이 해제되었습니다.',
                                  'Event alerts turned off.',
                                  'この予定の通知をオフにしました。'
                                )
                              : lt(
                                  `일정 알림이 '${summary}'(으)로 설정되었습니다.`,
                                  `Reminder set to '${summary}'.`,
                                  `予定の通知を「${summary}」に設定しました。`
                                )
                          );
                        }}
                        className={`h-7 px-2 rounded-md text-[11px] font-mono tabular-nums border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          isSelected
                            ? 'bg-white/[0.12] border-white/[0.24] text-white font-medium'
                            : 'bg-transparent border-white/[0.07] text-neutral-400 hover:text-neutral-200 hover:border-white/[0.16]'
                        }`}
                      >
                        {preset.shortLabel}
                      </button>
                    );
                  })}

                  {Array.isArray(event.reminderMinutes) &&
                    event.reminderMinutes
                      .filter(
                        (m) => !leadTimePresetOptions.some((preset) => preset.minutes === m)
                      )
                      .map((customMin) => (
                        <button
                          key={`custom-${customMin}`}
                          type="button"
                          onClick={() => {
                            const nextList = (event.reminderMinutes || []).filter(
                              (m) => m !== customMin
                            );
                            const summary = summarizeLeadMinutesList(nextList, lang);
                            effectiveUpdateEventFields(
                              event.id,
                              { reminderMinutes: nextList },
                              nextList.length === 0
                                ? lt(
                                    '이 일정의 알림이 해제되었습니다.',
                                    'Event alerts turned off.',
                                    'この予定の通知をオフにしました。'
                                  )
                                : lt(
                                    `일정 알림이 '${summary}'(으)로 변경되었습니다.`,
                                    `Reminder updated to '${summary}'.`,
                                    `予定の通知を「${summary}」に変更しました。`
                                  )
                            );
                          }}
                          title={lt('클릭하여 커스텀 리드타임 제거', 'Click to remove custom alert', 'クリックしてカスタム通知を削除')}
                          className="h-7 px-2 rounded-md text-[11px] font-mono tabular-nums bg-white/[0.12] border border-white/[0.24] text-white font-medium inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <span>{formatLeadMinutesLabel(customMin, true, lang)}</span>
                          <X className="w-2.5 h-2.5 text-neutral-300" />
                        </button>
                      ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={MAX_CUSTOM_LEAD_MINUTES}
                    value={customLeadInput}
                    onChange={(e) => setCustomLeadInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        const num = Number(customLeadInput);
                        if (Number.isFinite(num) && num >= 0 && num <= MAX_CUSTOM_LEAD_MINUTES) {
                          const base = Array.isArray(event.reminderMinutes)
                            ? event.reminderMinutes
                            : [];
                          const nextList = normalizeLeadMinutesList([...base, Math.round(num)]).slice(
                            0,
                            MAX_LEAD_TIMES_PER_ITEM
                          );
                          const addedLabel = formatLeadMinutesLabel(Math.round(num), true, lang);
                          effectiveUpdateEventFields(
                            event.id,
                            { reminderMinutes: nextList },
                            lt(
                              `일정 알림에 '${addedLabel}' 리드타임이 추가되었습니다.`,
                              `Added '${addedLabel}' reminder.`,
                              `予定の通知に「${addedLabel}」を追加しました。`
                            )
                          );
                          setCustomLeadInput('');
                        }
                      }
                    }}
                    placeholder={lt('커스텀 분 입력 (예: 25, 45, 90)', 'Custom minutes (e.g., 25, 45, 90)', 'カスタム分数（例: 25, 45, 90）')}
                    className="h-7 flex-1 min-w-0 px-2.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[11px] font-mono tabular-nums text-[var(--text-primary)] placeholder:text-neutral-500 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const num = Number(customLeadInput);
                      if (!Number.isFinite(num) || num < 0 || num > MAX_CUSTOM_LEAD_MINUTES) return;
                      const base = Array.isArray(event.reminderMinutes) ? event.reminderMinutes : [];
                      const nextList = normalizeLeadMinutesList([...base, Math.round(num)]).slice(
                        0,
                        MAX_LEAD_TIMES_PER_ITEM
                      );
                      const addedLabel = formatLeadMinutesLabel(Math.round(num), true, lang);
                      effectiveUpdateEventFields(
                        event.id,
                        { reminderMinutes: nextList },
                        lt(
                          `일정 알림에 '${addedLabel}' 리드타임이 추가되었습니다.`,
                          `Added '${addedLabel}' reminder.`,
                          `予定の通知に「${addedLabel}」を追加しました。`
                        )
                      );
                      setCustomLeadInput('');
                    }}
                    className="h-7 px-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.11] border border-white/[0.08] text-[11px] text-neutral-200 inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3 h-3 shrink-0" />
                    <span>{lt('분 전 추가', 'Add min before', '分前を追加')}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 1순위(실행 우선): 체크리스트 (무박스 에디토리얼 리스트 · 조회/토글/추가/수정/삭제) */}
        {((event.checklist && event.checklist.length > 0) || Boolean(effectiveAddChecklistItem)) && (
          <div className="border-t border-white/[0.06] pt-4 mt-1 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-neutral-300 flex items-center gap-1.5">
                <ListTodo className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                <span>{lt('체크리스트', 'Checklist', 'チェックリスト')}</span>
              </span>
              {event.checklist && event.checklist.length > 0 && (
                <span className="text-[11px] font-mono text-neutral-300 tabular-nums">
                  {event.checklist.filter((c) => c.done).length} / {event.checklist.length}
                </span>
              )}
            </div>

            <div className="space-y-0.5">
              {event.checklist?.map((item) => {
                const isEditingItem = editingCheckId === item.id;
                return (
                  <div
                    key={item.id}
                    className="flex items-center gap-2.5 py-1.5 px-1.5 -mx-1.5 rounded-md hover:bg-white/[0.03] transition-colors group select-none"
                  >
                    {isEditingItem ? (
                      <div className="flex-1 flex items-center gap-1.5">
                        <input
                          type="text"
                          value={editingCheckText}
                          onChange={(e) => setEditingCheckText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleCommitCheckEdit(item.id);
                            } else if (e.key === 'Escape') {
                              e.preventDefault();
                              setEditingCheckId(null);
                              setEditingCheckText('');
                            }
                          }}
                          autoFocus
                          className="flex-1 h-7 px-2 rounded bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-xs text-[var(--text-primary)] outline-hidden"
                        />
                        <button
                          type="button"
                          onClick={() => handleCommitCheckEdit(item.id)}
                          className="min-h-8 min-w-8 sm:min-h-0 sm:min-w-0 p-2 sm:p-1 rounded inline-flex items-center justify-center text-emerald-400 hover:bg-white/[0.07] cursor-pointer shrink-0"
                          title={lt('저장', 'Save', '保存')}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onToggleChecklistItem(event.id, item.id)}
                          className="flex items-start gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
                        >
                          {item.done ? (
                            <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                          ) : (
                            <Square className="w-4 h-4 text-neutral-400 group-hover:text-neutral-200 shrink-0 mt-0.5" />
                          )}
                          <span
                            className={`text-sm leading-snug break-keep ${
                              item.done ? 'line-through text-neutral-400' : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {item.text}
                          </span>
                        </button>

                        {(effectiveUpdateChecklistItemText || effectiveDeleteChecklistItem) && (
                          <div className="flex items-center gap-0.5 opacity-75 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity shrink-0">
                            {effectiveUpdateChecklistItemText && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCheckId(item.id);
                                  setEditingCheckText(item.text);
                                }}
                                className="min-h-8 min-w-8 sm:min-h-0 sm:min-w-0 p-2 sm:p-1 rounded inline-flex items-center justify-center text-neutral-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                                title={lt('항목 수정', 'Edit item', '項目を編集')}
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            )}
                            {effectiveDeleteChecklistItem && (
                              <button
                                type="button"
                                onClick={() => effectiveDeleteChecklistItem(event.id, item.id)}
                                className="min-h-8 min-w-8 sm:min-h-0 sm:min-w-0 p-2 sm:p-1 rounded inline-flex items-center justify-center text-neutral-400 hover:text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                                title={lt('항목 삭제', 'Delete item', '項目を削除')}
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}

              {effectiveAddChecklistItem && (
                <div className="flex items-center gap-2 pt-2 mt-1 border-t border-white/[0.04]">
                  <Plus className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                  <input
                    type="text"
                    value={newCheckItemText}
                    onChange={(e) => setNewCheckItemText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSubmitNewChecklistItem();
                      }
                    }}
                    placeholder={lt('새 준비 항목 입력 후 Enter...', 'Add checklist item & press Enter...', '新しい項目を入力してEnter...')}
                    className="flex-1 h-7 bg-transparent text-xs text-neutral-100 placeholder:text-neutral-400 outline-hidden"
                  />
                  {newCheckItemText.trim() && (
                    <button
                      type="button"
                      onClick={handleSubmitNewChecklistItem}
                      className="h-6 px-2 rounded-md bg-white/[0.08] hover:bg-white/[0.14] text-[11px] font-medium text-neutral-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      title={lt('체크리스트 항목 추가', 'Add checklist item', 'チェックリスト項目を追加')}
                    >
                      {lt('추가', 'Add', '追加')}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 2순위: 상세 메모 및 파트너 정보 (에디토리얼 본문 · 박스 제거) */}
        {(isEditingContent || event.content || effectiveUpdateEventFields) && (
          <div className="border-t border-white/[0.06] pt-4 mt-4">
            {isEditingContent ? (
              <form
                onSubmit={handleSaveContent}
                className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2.5"
              >
                <span className="text-xs font-medium text-neutral-200 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                  <span>{lt('상세 메모 및 파트너 정보 편집', 'Edit Notes & Partner Info', '詳細メモ・パートナー情報を編集')}</span>
                </span>
                <textarea
                  rows={4}
                  value={contentDraft}
                  onChange={(e) => setContentDraft(e.target.value)}
                  autoFocus
                  placeholder={lt('담당자 연락처, 견적·세팅 지침, 반입 동선 기록...', 'Contact notes, setup instructions, logistics details...', '担当者連絡先、設営指示、搬入動線などを記録...')}
                  className="w-full p-3 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-neutral-500 outline-none resize-y leading-relaxed"
                />
                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setContentDraft(event.content || '');
                      setIsEditingContent(false);
                    }}
                    className="h-8 px-3 rounded-lg border border-white/[0.08] bg-white/[0.02] hover:bg-white/[0.06] text-xs text-neutral-200 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {lt('취소', 'Cancel', 'キャンセル')}
                  </button>
                  <button
                    type="submit"
                    className="h-8 px-3.5 rounded-lg bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 text-xs font-semibold transition-opacity cursor-pointer whitespace-nowrap"
                  >
                    {lt('저장', 'Save', '保存')}
                  </button>
                </div>
              </form>
            ) : event.content ? (
              <div className="space-y-2 group/memo">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-neutral-300 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                    <span>{lt('상세 메모 및 파트너 정보', 'Notes & Partner Info', '詳細メモ・パートナー情報')}</span>
                  </span>
                  {effectiveUpdateEventFields && (
                    <button
                      type="button"
                      onClick={() => setIsEditingContent(true)}
                      className="h-6 px-2 rounded-md text-[11px] text-neutral-300 hover:text-white hover:bg-white/[0.06] inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Pencil className="w-3 h-3 shrink-0" />
                      <span>{lt('편집', 'Edit', '編集')}</span>
                    </button>
                  )}
                </div>
                <div className="text-sm text-[var(--text-primary)] whitespace-pre-wrap leading-[1.68]">
                  {event.content}
                </div>
              </div>
            ) : effectiveUpdateEventFields ? (
              <button
                type="button"
                onClick={() => setIsEditingContent(true)}
                className="w-full py-1.5 text-xs text-neutral-300 hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer select-none"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>{lt('상세 메모 · 파트너 정보 추가', 'Add Notes & Partner Info', '詳細メモ・パートナー情報を追加')}</span>
              </button>
            ) : null}
          </div>
        )}

        {/* 3순위: 핀 위치 미리보기 & 상세 주소 · 연락처 명세 */}
        {(isEditingLocation || hasAnyLocationData || effectiveUpdateLocation) && (
          <div className="border-t border-white/[0.06] pt-4 mt-4">
            {isEditingLocation ? (
              <form
                onSubmit={handleSaveLocation}
                className="p-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-neutral-200 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                    <span>{lt('장소명 및 상세 주소 편집', 'Edit Venue & Address', '場所名・詳細住所を編集')}</span>
                  </span>

                  <button
                    type="button"
                    onClick={handleAutoResolveInEditor}
                    disabled={isResolvingLocation}
                    className="h-7 px-2.5 rounded-md bg-white/[0.05] hover:bg-white/[0.10] disabled:opacity-50 border border-white/[0.09] text-[11px] text-neutral-200 hover:text-white inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    title={lt('장소명 또는 주소로 도로명 주소를 자동 검색합니다', 'Auto-lookup street address by place name or address', '場所名や住所から住所・座標を自動検索します')}
                  >
                    {isResolvingLocation ? (
                      <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                    ) : (
                      <Search className="w-3 h-3 shrink-0" />
                    )}
                    <span>
                      {isResolvingLocation
                        ? lt('탐색 중...', 'Searching...', '検索中...')
                        : lt('주소 자동 탐색', 'Lookup Address', '住所を自動検索')}
                    </span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  <div>
                    <label className="block text-[11px] text-neutral-400 mb-1">
                      {lt('공식 장소명 · 건물 · 층 · 호실', 'Venue Name · Building · Floor · Room', '場所名・建物・階・部屋番号')}
                    </label>
                    <input
                      type="text"
                      value={locDraft}
                      onChange={(e) => setLocDraft(e.target.value)}
                      placeholder={lt('예: 아스트라 타워 서관 3층 대회의실', 'e.g., Grand Hall 3F, West Wing', '例：グランドホール 西館3階 大会議室')}
                      autoFocus
                      className="w-full h-9 px-3 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-neutral-600 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-neutral-400 mb-1">
                      {lt('상세 도로명 · 지번 주소', 'Street Address', '詳細住所')}
                    </label>
                    <input
                      type="text"
                      value={addrDraft}
                      onChange={(e) => setAddrDraft(e.target.value)}
                      placeholder={lt('예: 서울특별시 성동구 에테르대로 142', 'e.g., 142 Main St, Seoul', '例：東京都千代田区丸の内1-1-1')}
                      className="w-full h-9 px-3 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-neutral-600 outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
                    <div>
                      <label className="block text-[11px] text-neutral-400 mb-1 flex items-center gap-1.5">
                        <Phone className="w-3 h-3 text-sky-400 shrink-0" />
                        <span>{lt('장소 대표 유선 전화번호', 'Venue Landline', '代表電話番号')}</span>
                      </label>
                      <input
                        type="tel"
                        value={phoneDraft}
                        onChange={(e) => setPhoneDraft(e.target.value)}
                        placeholder={lt('예: 02-588-4100', 'e.g., +82-2-588-4100', '例：03-1234-5678')}
                        className="w-full h-9 px-3 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs font-mono tabular-nums text-[var(--text-primary)] placeholder:text-neutral-600 outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] text-neutral-400 mb-1 flex items-center gap-1.5">
                        <Smartphone className="w-3 h-3 text-emerald-400 shrink-0" />
                        <span>{lt('현장 안내 / 담당자 휴대전화', 'On-site Mobile Contact', '現場担当者・携帯電話')}</span>
                      </label>
                      <input
                        type="tel"
                        value={mobilePhoneDraft}
                        onChange={(e) => setMobilePhoneDraft(e.target.value)}
                        placeholder={lt('예: 010-8492-3104', 'e.g., +82-10-8492-3104', '例：090-1234-5678')}
                        className="w-full h-9 px-3 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs font-mono tabular-nums text-[var(--text-primary)] placeholder:text-neutral-600 outline-none"
                      />
                    </div>
                  </div>
                </div>

                {coordError && (
                  <p className="text-[11px] text-rose-300 leading-snug">{coordError}</p>
                )}

                <div className="flex items-center justify-end gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setLocDraft(event.location || '');
                      setAddrDraft(event.locationAddress || '');
                      setPhoneDraft(event.locationPhone || '');
                      setMobilePhoneDraft(event.locationMobilePhone || '');
                      const valid = hasValidCoordinates(event.locationLat, event.locationLng);
                      setLatDraft(valid ? event.locationLat!.toFixed(6) : '');
                      setLngDraft(valid ? event.locationLng!.toFixed(6) : '');
                      setCoordError(null);
                      setIsEditingLocation(false);
                    }}
                    className="h-8 px-3 rounded-lg border border-white/[0.08] bg-white/[0.02] hover:bg-white/[0.06] text-xs text-neutral-300 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {lt('취소', 'Cancel', 'キャンセル')}
                  </button>
                  <button
                    type="submit"
                    className="h-8 px-3.5 rounded-lg bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 text-xs font-semibold transition-opacity cursor-pointer whitespace-nowrap"
                  >
                    {lt('저장', 'Save', '保存')}
                  </button>
                </div>
              </form>
            ) : hasAnyLocationData ? (
              <LocationPinPreviewCard
                event={event}
                accentHex={currentProject?.color || '#60a5fa'}
                accentDotClass={theme.dotClass}
                compact={isPanel}
                isAutoResolving={isResolvingLocation}
                autoResolveNotice={resolveNotice}
                onEdit={effectiveUpdateLocation ? () => setIsEditingLocation(true) : undefined}
                onAutoResolve={effectiveUpdateLocation ? handleAutoResolveInView : undefined}
              />
            ) : effectiveUpdateLocation ? (
              <button
                type="button"
                onClick={() => setIsEditingLocation(true)}
                className="w-full py-1.5 text-xs text-neutral-300 hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer select-none"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>{lt('장소명 · 상세 주소 · 연락처 등록', 'Add Location · Address · Contact', '場所名・住所・連絡先を登録')}</span>
              </button>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
};
