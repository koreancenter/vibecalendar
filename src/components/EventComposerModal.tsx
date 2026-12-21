import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  ChevronUp,
  Clock,
  CornerDownLeft,
  FolderKanban,
  Globe,
  ListTodo,
  Loader2,
  MapPin,
  Phone,
  Plus,
  Repeat,
  ScanText,
  Smartphone,
  X,
} from 'lucide-react';
import { useLocaleText } from '../i18n/useLocaleText';
import {
  AiModelSelection,
  CalendarCategory,
  CalendarEventItem,
  ChecklistItem,
  ProjectItem,
  RecurrenceFrequency,
} from '../types';
import { HelpTooltip } from './common/HelpTooltip';
import { CALENDAR_CATEGORIES, CATEGORY_COLORS, getLocalizedCategory } from '../constants/categories';
import { getProjectThemeClasses } from '../constants/projects';
import { ManualEventDraft } from '../hooks/useCalendarEvents';
import {
  ComposerChipPopover,
  type ChipPopoverKey,
  type OverrideFieldKey,
} from './composer/ComposerChipPopover';
import { ComposerDetailsDrawer } from './composer/ComposerDetailsDrawer';
import { MAX_CUSTOM_LEAD_MINUTES } from '../shared/notificationSchema';
import {
  formatRecurrenceShortLabel,
  getLocalizedRecurrenceOptions,
} from '../shared/recurrenceUtils';
import {
  detectBrowserTimeZone,
  getLocalizedTimeZoneCity,
  getTimeZoneMeta,
  GLOBAL_EVENT_TIMEZONES,
  isValidTimeZone,
  mapEventsToViewerZone,
  TimeZoneOption,
  toViewerProjectedEvent,
} from '../shared/timeZoneUtils';
import { detectConflictAndSuggest } from '../shared/scheduleUtils';
import {
  formatCombinedLocation,
  hasValidCoordinates,
  normalizeCoordinates,
  normalizePlaceAndAddress,
  parseCoordinatePairFromString,
} from '../shared/locationUtils';
import { addDays, getTodayDateString } from '../shared/dateUtils';
import {
  DEFAULT_AI_MODEL_SELECTION,
  resolveLocationDetails,
  sendAgentCommand,
} from '../services/agentApi';
import { ensureCloudKeyHydrated } from '../utils/cloudApiKeyStorage';
import { computeNextHourSlot, parseNaturalEventText } from '../utils/naturalEventParser';

export interface EventComposerSeed {
  title?: string;
  date: string;
  endDate?: string;
  startTime?: string;
  endTime?: string;
  isAllDay?: boolean;
  projectId?: string;
  category?: CalendarCategory;
  location?: string;
  locationAddress?: string;
  locationPhone?: string;
  locationMobilePhone?: string;
}

interface EventComposerModalProps {
  isOpen: boolean;
  seed: EventComposerSeed;
  viewerTimeZone?: string;
  existingEvents: CalendarEventItem[];
  projects: ProjectItem[];
  onClose: () => void;
  onSubmit: (draft: ManualEventDraft) => void;
}

interface ResolvedGeoSnapshot {
  combinedInput: string;
  location?: string;
  locationAddress?: string;
  locationLat?: number;
  locationLng?: number;
}

async function resolveComposerAiSelection(): Promise<{
  configured: boolean;
  selection: AiModelSelection;
}> {
  const { apiKey, models } = await ensureCloudKeyHydrated();
  let parsed: Partial<AiModelSelection> | null = null;
  try {
    const raw = localStorage.getItem('vibe_ai_model_selection_v1');
    if (raw) {
      parsed = JSON.parse(raw) as Partial<AiModelSelection>;
    }
  } catch {
    parsed = null;
  }

  const savedOllamaUrl =
    typeof parsed?.ollamaBaseUrl === 'string' && parsed.ollamaBaseUrl
      ? parsed.ollamaBaseUrl
      : DEFAULT_AI_MODEL_SELECTION.ollamaBaseUrl;

  if (
    parsed &&
    (parsed.provider === 'ollama' || parsed.provider === 'webllm') &&
    typeof parsed.modelId === 'string' &&
    parsed.modelId
  ) {
    return {
      configured: true,
      selection: {
        provider: parsed.provider,
        modelId: parsed.modelId,
        displayName: parsed.displayName || parsed.modelId,
        ollamaBaseUrl: savedOllamaUrl,
      },
    };
  }

  if (apiKey && models.length > 0) {
    const matched = models.find((m) => m.id === parsed?.modelId) || models[0];
    return {
      configured: true,
      selection: {
        provider: 'cloud',
        modelId: matched.id,
        displayName: matched.label,
        ollamaBaseUrl: savedOllamaUrl,
      },
    };
  }

  return {
    configured: false,
    selection: DEFAULT_AI_MODEL_SELECTION,
  };
}

export const EventComposerModal: React.FC<EventComposerModalProps> = ({
  isOpen,
  seed,
  viewerTimeZone,
  existingEvents,
  projects,
  onClose,
  onSubmit,
}) => {
  const { t, lang, lt } = useLocaleText();
  const recurrenceOptions = useMemo(() => getLocalizedRecurrenceOptions(lang), [lang]);
  const safeViewerZone = useMemo(
    () =>
      viewerTimeZone && isValidTimeZone(viewerTimeZone)
        ? viewerTimeZone
        : detectBrowserTimeZone(),
    [viewerTimeZone]
  );

  const initialSeedParse = useMemo(() => {
    const baseDate = seed?.date || getTodayDateString();
    const baseStart = seed?.startTime || '10:00';
    const baseEnd = seed?.endTime || computeNextHourSlot(baseStart);
    const seedText = seed?.title || '';
    const parsed = parseNaturalEventText(seedText, {
      baseDate,
      defaultStartTime: baseStart,
      defaultEndTime: baseEnd,
      defaultIsAllDay: Boolean(seed?.isAllDay),
      defaultCategory: seed?.category || '업무',
      defaultProjectId: seed?.projectId || '',
      defaultLocation: seed?.location || '',
      defaultLocationAddress: seed?.locationAddress || '',
      defaultLocationPhone: seed?.locationPhone || '',
      defaultLocationMobilePhone: seed?.locationMobilePhone || '',
      viewerTimeZone: safeViewerZone,
      projects,
    });
    return { seedText, baseDate, baseStart, baseEnd, parsed };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 1. Primary Omni-Input State
  const [omniInput, setOmniInput] = useState(initialSeedParse.seedText);

  // 2. Live Parsed + Overridable Event Fields
  const [title, setTitle] = useState(
    initialSeedParse.seedText ? initialSeedParse.parsed.title : ''
  );
  const [category, setCategory] = useState<CalendarCategory>(
    initialSeedParse.seedText ? initialSeedParse.parsed.category : seed?.category || '업무'
  );
  const [date, setDate] = useState(
    initialSeedParse.seedText ? initialSeedParse.parsed.date : initialSeedParse.baseDate
  );
  const [endDate, setEndDate] = useState(
    initialSeedParse.seedText
      ? initialSeedParse.parsed.endDate || seed?.endDate || ''
      : seed?.endDate || ''
  );
  const [showEndDateInput, setShowEndDateInput] = useState(
    Boolean(
      initialSeedParse.seedText
        ? initialSeedParse.parsed.endDate || seed?.endDate
        : seed?.endDate
    )
  );
  const [isAllDay, setIsAllDay] = useState(
    initialSeedParse.seedText ? initialSeedParse.parsed.isAllDay : Boolean(seed?.isAllDay)
  );
  const [startTime, setStartTime] = useState(
    initialSeedParse.seedText ? initialSeedParse.parsed.startTime : initialSeedParse.baseStart
  );
  const [endTime, setEndTime] = useState(
    initialSeedParse.seedText ? initialSeedParse.parsed.endTime : initialSeedParse.baseEnd
  );
  const [timeZone, setTimeZone] = useState<string>(
    initialSeedParse.seedText ? initialSeedParse.parsed.timeZone : safeViewerZone
  );
  const [projectId, setProjectId] = useState<string>(
    initialSeedParse.seedText ? initialSeedParse.parsed.projectId : seed?.projectId || ''
  );

  const [locationQuery, setLocationQuery] = useState(
    formatCombinedLocation(
      initialSeedParse.seedText ? initialSeedParse.parsed.location : seed?.location,
      initialSeedParse.seedText ? initialSeedParse.parsed.locationAddress : seed?.locationAddress,
      ' · '
    )
  );
  const [resolvedGeo, setResolvedGeo] = useState<ResolvedGeoSnapshot | null>(null);

  const [locationPhone, setLocationPhone] = useState(
    initialSeedParse.seedText
      ? initialSeedParse.parsed.locationPhone
      : seed?.locationPhone || ''
  );
  const [locationMobilePhone, setLocationMobilePhone] = useState(
    initialSeedParse.seedText
      ? initialSeedParse.parsed.locationMobilePhone
      : seed?.locationMobilePhone || ''
  );
  const [content, setContent] = useState('');
  const [checklist, setChecklist] = useState<ChecklistItem[]>(
    initialSeedParse.seedText
      ? initialSeedParse.parsed.checklistItems.map((itemText, idx) => ({
          id: `nlp-chk-${idx}`,
          text: itemText,
          done: false,
        }))
      : []
  );
  const [newCheckText, setNewCheckText] = useState('');

  const [recurrenceFreq, setRecurrenceFreq] = useState<RecurrenceFrequency | 'none'>(
    initialSeedParse.seedText ? initialSeedParse.parsed.recurrence?.frequency || 'none' : 'none'
  );
  const [recurrenceUntil, setRecurrenceUntil] = useState('');
  const [reminderOption, setReminderOption] = useState<string>('default');
  const [customReminderMins, setCustomReminderMins] = useState<string>('25');

  // 3. Progressive Disclosure & Chip Popover State
  const [isDetailedFormOpen, setIsDetailedFormOpen] = useState(false);
  const [activePopover, setActivePopover] = useState<ChipPopoverKey | null>(null);

  // 4. Micro-animation & Feedback State
  const [pulsingChips, setPulsingChips] = useState<Partial<Record<ChipPopoverKey, boolean>>>({});
  const [isAiParsing, setIsAiParsing] = useState(false);
  const [aiNotice, setAiNotice] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const [isResolvingLoc, setIsResolvingLoc] = useState(false);
  const [locNotice, setLocNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const omniInputRef = useRef<HTMLTextAreaElement>(null);
  const locationInputRef = useRef<HTMLInputElement>(null);
  const phoneInputRef = useRef<HTMLInputElement>(null);
  const checklistInputRef = useRef<HTMLInputElement>(null);
  const chipZoneRef = useRef<HTMLDivElement>(null);
  const manualOverridesRef = useRef<Set<OverrideFieldKey>>(new Set());
  const prevChipSignaturesRef = useRef<Partial<Record<ChipPopoverKey, string>>>({});
  const pulseTimersRef = useRef<Partial<Record<ChipPopoverKey, number>>>({});
  const aiRequestSeqRef = useRef(0);
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;

  const triggerChipPulse = useCallback((chipKey: ChipPopoverKey) => {
    const existingTimer = pulseTimersRef.current[chipKey];
    if (existingTimer) {
      window.clearTimeout(existingTimer);
    }
    setPulsingChips((prev) => ({ ...prev, [chipKey]: true }));
    pulseTimersRef.current[chipKey] = window.setTimeout(() => {
      setPulsingChips((prev) => ({ ...prev, [chipKey]: false }));
      delete pulseTimersRef.current[chipKey];
    }, 420);
  }, []);

  const syncChipPulsesFromValues = useCallback(
    (nextSigs: Partial<Record<ChipPopoverKey, string>>, shouldPulse: boolean) => {
      const prev = prevChipSignaturesRef.current;
      if (shouldPulse) {
        (Object.keys(nextSigs) as ChipPopoverKey[]).forEach((key) => {
          if (prev[key] !== undefined && prev[key] !== nextSigs[key]) {
            triggerChipPulse(key);
          }
        });
      }
      prevChipSignaturesRef.current = nextSigs;
    },
    [triggerChipPulse]
  );

  const autoResizeOmniTextarea = useCallback(() => {
    const el = omniInputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(60, Math.min(144, el.scrollHeight))}px`;
  }, []);

  // Baseline defaults derived from seed
  const baselineDefaults = useMemo(() => {
    const baseDate = seed?.date || getTodayDateString();
    const baseStart = seed?.startTime || '10:00';
    const baseEnd = seed?.endTime || computeNextHourSlot(baseStart);
    return {
      baseDate,
      baseStart,
      baseEnd,
      baseAllDay: Boolean(seed?.isAllDay),
      baseCategory: seed?.category || ('업무' as CalendarCategory),
      baseProjectId: seed?.projectId || '',
      baseLoc: seed?.location || '',
      baseAddr: seed?.locationAddress || '',
      basePhone: seed?.locationPhone || '',
      baseMobile: seed?.locationMobilePhone || '',
    };
  }, [seed]);

  // Apply deterministic parse to non-overridden fields
  const applyLiveNaturalParse = useCallback(
    (inputText: string, pulseChanges: boolean) => {
      const parsed = parseNaturalEventText(inputText, {
        baseDate: baselineDefaults.baseDate,
        defaultStartTime: baselineDefaults.baseStart,
        defaultEndTime: baselineDefaults.baseEnd,
        defaultIsAllDay: baselineDefaults.baseAllDay,
        defaultCategory: baselineDefaults.baseCategory,
        defaultProjectId: baselineDefaults.baseProjectId,
        defaultLocation: baselineDefaults.baseLoc,
        defaultLocationAddress: baselineDefaults.baseAddr,
        defaultLocationPhone: baselineDefaults.basePhone,
        defaultLocationMobilePhone: baselineDefaults.baseMobile,
        viewerTimeZone: safeViewerZone,
        projects,
      });

      const overrides = manualOverridesRef.current;

      const resolvedTitle = overrides.has('title') ? title : parsed.title;
      const resolvedDate = overrides.has('date') ? date : parsed.date;
      const resolvedEndDate = overrides.has('date') ? endDate : parsed.endDate || '';
      const resolvedStartTime = overrides.has('time') ? startTime : parsed.startTime;
      const resolvedEndTime = overrides.has('time') ? endTime : parsed.endTime;
      const resolvedAllDay = overrides.has('time') ? isAllDay : parsed.isAllDay;
      const resolvedTz = overrides.has('timeZone') ? timeZone : parsed.timeZone;
      const resolvedCategory = overrides.has('category') ? category : parsed.category;
      const resolvedProj = overrides.has('project') ? projectId : parsed.projectId;
      const parsedLocCombined = formatCombinedLocation(
        parsed.location,
        parsed.locationAddress,
        ' · '
      );
      const resolvedLocQuery = overrides.has('location') ? locationQuery : parsedLocCombined;
      const resolvedPhone = overrides.has('phone') ? locationPhone : parsed.locationPhone;
      const resolvedMobile = overrides.has('phone')
        ? locationMobilePhone
        : parsed.locationMobilePhone;
      const resolvedChecklist = overrides.has('checklist')
        ? checklist
        : parsed.checklistItems.map((itemText, idx) => ({
            id: `nlp-chk-${idx}`,
            text: itemText,
            done: false,
          }));
      const resolvedRecurrence = overrides.has('recurrence')
        ? recurrenceFreq
        : parsed.recurrence?.frequency || 'none';

      if (!overrides.has('title')) setTitle(resolvedTitle);
      if (!overrides.has('date')) {
        setDate(resolvedDate);
        setEndDate(resolvedEndDate);
        setShowEndDateInput(Boolean(resolvedEndDate));
      }
      if (!overrides.has('time')) {
        setIsAllDay(resolvedAllDay);
        setStartTime(resolvedStartTime);
        setEndTime(resolvedEndTime);
      }
      if (!overrides.has('timeZone')) setTimeZone(resolvedTz);
      if (!overrides.has('category')) setCategory(resolvedCategory);
      if (!overrides.has('project')) setProjectId(resolvedProj);
      if (!overrides.has('location')) {
        setLocationQuery(resolvedLocQuery);
        if (resolvedGeo && resolvedLocQuery !== resolvedGeo.combinedInput) {
          setResolvedGeo(null);
        }
      }
      if (!overrides.has('phone')) {
        setLocationPhone(resolvedPhone);
        setLocationMobilePhone(resolvedMobile);
      }
      if (!overrides.has('checklist')) {
        setChecklist(resolvedChecklist);
      }
      if (!overrides.has('recurrence')) {
        setRecurrenceFreq(resolvedRecurrence);
      }

      syncChipPulsesFromValues(
        {
          date: `${resolvedDate}|${resolvedEndDate}`,
          time: resolvedAllDay ? 'all-day' : `${resolvedStartTime}-${resolvedEndTime}`,
          timeZone: resolvedTz,
          category: resolvedCategory,
          project: resolvedProj,
          location: resolvedLocQuery,
          phone: `${resolvedMobile}|${resolvedPhone}`,
          checklist: resolvedChecklist.map((c) => c.text).join('|'),
          recurrence: resolvedRecurrence,
        },
        pulseChanges
      );
    },
    [
      baselineDefaults,
      safeViewerZone,
      projects,
      title,
      date,
      endDate,
      startTime,
      endTime,
      isAllDay,
      timeZone,
      category,
      projectId,
      locationQuery,
      resolvedGeo,
      locationPhone,
      locationMobilePhone,
      checklist,
      recurrenceFreq,
      syncChipPulsesFromValues,
    ]
  );

  // Initialize / Reset on modal open
  useEffect(() => {
    if (!isOpen) return;

    manualOverridesRef.current = new Set();
    aiRequestSeqRef.current += 1;

    const initialSeedText = seed?.title || '';
    const initialParsed = parseNaturalEventText(initialSeedText, {
      baseDate: baselineDefaults.baseDate,
      defaultStartTime: baselineDefaults.baseStart,
      defaultEndTime: baselineDefaults.baseEnd,
      defaultIsAllDay: baselineDefaults.baseAllDay,
      defaultCategory: baselineDefaults.baseCategory,
      defaultProjectId: baselineDefaults.baseProjectId,
      defaultLocation: baselineDefaults.baseLoc,
      defaultLocationAddress: baselineDefaults.baseAddr,
      defaultLocationPhone: baselineDefaults.basePhone,
      defaultLocationMobilePhone: baselineDefaults.baseMobile,
      viewerTimeZone: safeViewerZone,
      projects,
    });

    const initDate = initialSeedText ? initialParsed.date : baselineDefaults.baseDate;
    const initEndDate = initialSeedText
      ? initialParsed.endDate || seed?.endDate || ''
      : seed?.endDate || '';
    const initAllDay = initialSeedText ? initialParsed.isAllDay : baselineDefaults.baseAllDay;
    const initStart = initialSeedText ? initialParsed.startTime : baselineDefaults.baseStart;
    const initEnd = initialSeedText ? initialParsed.endTime : baselineDefaults.baseEnd;
    const initTz = initialSeedText ? initialParsed.timeZone : safeViewerZone;
    const initCat = initialSeedText ? initialParsed.category : baselineDefaults.baseCategory;
    const initProj = initialSeedText ? initialParsed.projectId : baselineDefaults.baseProjectId;
    const initLoc = formatCombinedLocation(
      initialSeedText ? initialParsed.location : baselineDefaults.baseLoc,
      initialSeedText ? initialParsed.locationAddress : baselineDefaults.baseAddr,
      ' · '
    );
    const initPhone = initialSeedText ? initialParsed.locationPhone : baselineDefaults.basePhone;
    const initMobile = initialSeedText
      ? initialParsed.locationMobilePhone
      : baselineDefaults.baseMobile;
    const initChecklist = initialSeedText
      ? initialParsed.checklistItems.map((tItem, idx) => ({
          id: `nlp-chk-${idx}`,
          text: tItem,
          done: false,
        }))
      : [];
    const initRecurrence = initialSeedText
      ? initialParsed.recurrence?.frequency || 'none'
      : 'none';

    setOmniInput(initialSeedText);
    setTitle(initialSeedText ? initialParsed.title : '');
    setCategory(initCat);
    setDate(initDate);
    setEndDate(initEndDate);
    setShowEndDateInput(Boolean(initEndDate));
    setIsAllDay(initAllDay);
    setStartTime(initStart);
    setEndTime(initEnd);
    setTimeZone(initTz);
    setProjectId(initProj);
    setLocationQuery(initLoc);
    setResolvedGeo(null);
    setLocationPhone(initPhone);
    setLocationMobilePhone(initMobile);
    setContent('');
    setChecklist(initChecklist);
    setNewCheckText('');
    setRecurrenceFreq(initRecurrence);
    setRecurrenceUntil('');
    setReminderOption('default');
    setCustomReminderMins('25');

    setIsDetailedFormOpen(false);
    setActivePopover(null);
    setPulsingChips({});
    setIsAiParsing(false);
    setAiNotice(null);
    setIsResolvingLoc(false);
    setLocNotice(null);
    setFormError(null);

    prevChipSignaturesRef.current = {
      date: `${initDate}|${initEndDate}`,
      time: initAllDay ? 'all-day' : `${initStart}-${initEnd}`,
      timeZone: initTz,
      category: initCat,
      project: initProj,
      location: initLoc,
      phone: `${initMobile}|${initPhone}`,
      checklist: initChecklist.map((c) => c.text).join('|'),
      recurrence: initRecurrence,
    };

    const timer = window.setTimeout(() => {
      omniInputRef.current?.focus();
      autoResizeOmniTextarea();
    }, 40);

    return () => {
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, seed, safeViewerZone]);

  useEffect(() => {
    const timersMap = pulseTimersRef.current;
    return () => {
      Object.values(timersMap).forEach((id) => {
        if (id) window.clearTimeout(id);
      });
    };
  }, []);

  // Close popover first on outside click or Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (activePopover) {
          setActivePopover(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, activePopover, onClose]);

  useEffect(() => {
    if (!isOpen || !activePopover) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (chipZoneRef.current && !chipZoneRef.current.contains(e.target as Node)) {
        setActivePopover(null);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [isOpen, activePopover]);

  useEffect(() => {
    if (!isOpen || !activePopover) return;
    const timer = window.setTimeout(() => {
      if (activePopover === 'location') {
        locationInputRef.current?.focus();
      } else if (activePopover === 'phone') {
        phoneInputRef.current?.focus();
      } else if (activePopover === 'checklist') {
        checklistInputRef.current?.focus();
      }
    }, 20);
    return () => window.clearTimeout(timer);
  }, [isOpen, activePopover]);

  const timeZoneOptions = useMemo(() => {
    const map = new Map<string, TimeZoneOption>();
    for (const tz of GLOBAL_EVENT_TIMEZONES) {
      map.set(tz.iana, tz);
    }
    if (!map.has(safeViewerZone)) {
      map.set(safeViewerZone, {
        iana: safeViewerZone,
        shortCode: 'LOCAL',
        cityKo: safeViewerZone,
        cityEn: safeViewerZone,
        countryKo: lt('현재 위치', 'Current Location', '現在地'),
      });
    }
    return Array.from(map.values());
  }, [safeViewerZone, lt]);

  const activeTimeZoneMeta = useMemo(() => getTimeZoneMeta(timeZone), [timeZone]);

  const selectedProject = useMemo(
    () => (projectId ? projects.find((p) => p.id === projectId) ?? null : null),
    [projectId, projects]
  );

  const selectedProjectTheme = useMemo(
    () => getProjectThemeClasses(selectedProject?.color),
    [selectedProject?.color]
  );

  const liveConflict = useMemo(() => {
    if (!isOpen || isAllDay || !date || !startTime || !endTime || endTime <= startTime) {
      return null;
    }
    const probeEvent: CalendarEventItem = {
      id: '__composer_probe__',
      title: title || omniInput.trim() || lt('새 일정', 'New Event', '新しい予定'),
      date,
      startTime,
      endTime,
      timeZone: timeZone || safeViewerZone,
      isAllDay: false,
      category,
    };
    const projectedProbe = toViewerProjectedEvent(probeEvent, safeViewerZone);
    const projectedExisting = mapEventsToViewerZone(existingEvents, safeViewerZone);
    const result = detectConflictAndSuggest(
      projectedProbe.date,
      projectedProbe.startTime,
      projectedProbe.endTime,
      projectedExisting,
      undefined,
      lang
    );
    return result.hasConflict ? result : null;
  }, [
    isOpen,
    isAllDay,
    date,
    startTime,
    endTime,
    timeZone,
    safeViewerZone,
    title,
    omniInput,
    category,
    existingEvents,
    lang,
    lt,
  ]);

  if (!isOpen) return null;

  const markManualOverride = (field: OverrideFieldKey) => {
    manualOverridesRef.current.add(field);
  };

  const handleOmniInputChange = (nextVal: string) => {
    setOmniInput(nextVal);
    if (formError) setFormError(null);
    if (aiNotice) setAiNotice(null);
    applyLiveNaturalParse(nextVal, true);
    window.requestAnimationFrame(autoResizeOmniTextarea);
  };

  const handleStartTimeChange = (nextStart: string) => {
    markManualOverride('time');
    setStartTime(nextStart);
    if (nextStart >= endTime) {
      setEndTime(computeNextHourSlot(nextStart));
    }
    triggerChipPulse('time');
    setFormError(null);
  };

  const handleLocationQueryChange = (nextVal: string) => {
    markManualOverride('location');
    setLocationQuery(nextVal);
    if (resolvedGeo && nextVal.trim() !== resolvedGeo.combinedInput) {
      setResolvedGeo(null);
    }
    if (locNotice) {
      setLocNotice(null);
    }
  };

  const handleAddChecklistDraft = () => {
    const trimmed = newCheckText.trim();
    if (!trimmed) return;
    markManualOverride('checklist');
    setChecklist((prev) => [
      ...prev,
      {
        id: `cchk-${Date.now()}-${prev.length}`,
        text: trimmed,
        done: false,
      },
    ]);
    setNewCheckText('');
    triggerChipPulse('checklist');
  };

  const handleAutoResolveLocation = async () => {
    if (isResolvingLoc) return;
    const rawInput = locationQuery.trim();
    const fallbackQuery = rawInput || title.trim() || omniInput.trim();
    if (!fallbackQuery) {
      setLocNotice(
        lt(
          '탐색할 장소명이나 주소를 먼저 입력해 주세요.',
          'Please enter a place name or address first.',
          '検索する場所名または住所を先に入力してください。'
        )
      );
      return;
    }

    const parsedInput = normalizePlaceAndAddress(rawInput);
    setIsResolvingLoc(true);
    setLocNotice(null);

    try {
      const res = await resolveLocationDetails({
        location: parsedInput.location || fallbackQuery,
        locationAddress: parsedInput.locationAddress,
      });

      if (!isOpenRef.current) return;

      if (res.found) {
        const nextLoc = res.location || parsedInput.location || rawInput || fallbackQuery;
        const nextAddr = res.locationAddress || parsedInput.locationAddress;
        const coords = normalizeCoordinates(res.locationLat, res.locationLng);
        const combined = formatCombinedLocation(nextLoc, nextAddr, ' · ');

        markManualOverride('location');
        setLocationQuery(combined);
        setResolvedGeo({
          combinedInput: combined,
          location: nextLoc || undefined,
          locationAddress: nextAddr || undefined,
          locationLat: coords.locationLat,
          locationLng: coords.locationLng,
        });
        triggerChipPulse('location');
        setLocNotice(
          hasValidCoordinates(coords.locationLat, coords.locationLng)
            ? lt(
                `좌표 확인됨 · ${coords.locationLat!.toFixed(5)}, ${coords.locationLng!.toFixed(5)}`,
                `Coordinates verified · ${coords.locationLat!.toFixed(5)}, ${coords.locationLng!.toFixed(5)}`,
                `座標を確認 · ${coords.locationLat!.toFixed(5)}, ${coords.locationLng!.toFixed(5)}`
              )
            : lt(
                '도로명 주소가 확인되었습니다.',
                'Street address verified.',
                '住所が確認されました。'
              )
        );
      } else {
        setLocNotice(
          lt(
            '일치하는 상세 주소를 찾지 못했습니다. 장소·주소를 직접 입력할 수 있습니다.',
            'No matching address found. You can enter the place or address manually.',
            '一致する詳細住所が見つかりませんでした。場所・住所を手動で入力できます。'
          )
        );
      }
    } catch (err: unknown) {
      if (!isOpenRef.current) return;
      setLocNotice(
        err instanceof Error && err.message
          ? err.message
          : lt(
              '장소 자동 탐색 중 오류가 발생했습니다.',
              'An error occurred while searching for the location.',
              '場所の自動検索中にエラーが発生しました。'
            )
      );
    } finally {
      if (isOpenRef.current) {
        setIsResolvingLoc(false);
      }
    }
  };

  const handleAiDeepParse = async () => {
    const rawPrompt = omniInput.trim();
    if (!rawPrompt) {
      setAiNotice({
        kind: 'info',
        text: lt(
          '분석할 자연어 일정 문장을 먼저 입력해 주세요.',
          'Please enter a natural-language event description first.',
          '解析する予定の文章を先に入力してください。'
        ),
      });
      omniInputRef.current?.focus();
      return;
    }
    if (isAiParsing) return;

    setIsAiParsing(true);
    setAiNotice(null);
    const reqId = ++aiRequestSeqRef.current;

    try {
      const { configured, selection } = await resolveComposerAiSelection();
      if (!isOpenRef.current || aiRequestSeqRef.current !== reqId) return;

      if (!configured) {
        setAiNotice({
          kind: 'error',
          text: lt(
            'AI 어시스턴트 설정에서 Gemini API Key 또는 로컬 모델을 연결하면 정밀 분석을 사용할 수 있습니다.',
            'Connect a Gemini API Key or local model in AI Assistant settings to use deep analysis.',
            'AIアシスタント設定でGemini API Keyまたはローカルモデルを接続すると精密解析を利用できます。'
          ),
        });
        return;
      }

      const extractionPrompt = [
        '다음 단일 문장에서 일정 1개의 세부 정보(제목, 날짜, 시작/종료 시각, 종일 여부, 시간대, 카테고리, 소속 프로젝트, 장소명과 상세 도로명 주소, 연락처, 사전 준비 체크리스트, 반복 주기, 상세 메모)를 정밀 추출하여 CREATE_EVENT로 반환해 주세요.',
        `입력 문장: "${rawPrompt}"`,
      ].join('\n');

      const res = await sendAgentCommand(
        extractionPrompt,
        {
          currentYear: parseInt((date || baselineDefaults.baseDate).slice(0, 4), 10) || 2026,
          selectedDate: date || baselineDefaults.baseDate,
          viewerTimeZone: safeViewerZone,
          existingEvents,
          projects,
          selectedProjectId: projectId || 'all',
        },
        undefined,
        undefined,
        selection
      );

      if (!isOpenRef.current || aiRequestSeqRef.current !== reqId) return;

      const extracted = res.createdEvents?.[0];
      if (!extracted) {
        setAiNotice({
          kind: 'info',
          text: lt(
            '추가 세부 항목을 추출하지 못해 실시간 파싱 결과를 유지합니다.',
            'No additional details extracted; keeping live parsed values.',
            '追加の詳細項目を抽出できなかったため、リアルタイム解析結果を維持します。'
          ),
        });
        return;
      }

      const nextTitle = extracted.title?.trim() || title || rawPrompt;
      setTitle(nextTitle);
      markManualOverride('title');

      if (extracted.date && /^\d{4}-\d{2}-\d{2}$/.test(extracted.date)) {
        setDate(extracted.date);
        const nextEndDate =
          extracted.endDate && extracted.endDate > extracted.date ? extracted.endDate : '';
        setEndDate(nextEndDate);
        setShowEndDateInput(Boolean(nextEndDate));
        markManualOverride('date');
        triggerChipPulse('date');
      }

      if (typeof extracted.isAllDay === 'boolean') {
        setIsAllDay(extracted.isAllDay);
      }
      if (extracted.startTime) {
        setStartTime(extracted.startTime);
      }
      if (extracted.endTime) {
        setEndTime(extracted.endTime);
      }
      if (extracted.startTime || extracted.endTime || typeof extracted.isAllDay === 'boolean') {
        markManualOverride('time');
        triggerChipPulse('time');
      }

      if (extracted.timeZone && isValidTimeZone(extracted.timeZone)) {
        setTimeZone(extracted.timeZone);
        markManualOverride('timeZone');
        triggerChipPulse('timeZone');
      }

      if (extracted.category && CALENDAR_CATEGORIES.includes(extracted.category)) {
        setCategory(extracted.category);
        markManualOverride('category');
        triggerChipPulse('category');
      }

      if (extracted.projectId && projects.some((p) => p.id === extracted.projectId)) {
        setProjectId(extracted.projectId);
        markManualOverride('project');
        triggerChipPulse('project');
      }

      if (extracted.location || extracted.locationAddress) {
        const combined = formatCombinedLocation(
          extracted.location,
          extracted.locationAddress,
          ' · '
        );
        const coords = normalizeCoordinates(extracted.locationLat, extracted.locationLng);
        setLocationQuery(combined);
        setResolvedGeo({
          combinedInput: combined,
          location: extracted.location || undefined,
          locationAddress: extracted.locationAddress || undefined,
          locationLat: coords.locationLat,
          locationLng: coords.locationLng,
        });
        markManualOverride('location');
        triggerChipPulse('location');
      }

      if (extracted.locationPhone || extracted.locationMobilePhone) {
        if (extracted.locationPhone) setLocationPhone(extracted.locationPhone);
        if (extracted.locationMobilePhone) setLocationMobilePhone(extracted.locationMobilePhone);
        markManualOverride('phone');
        triggerChipPulse('phone');
      }

      if (extracted.content) {
        setContent(extracted.content);
      }

      if (Array.isArray(extracted.checklist) && extracted.checklist.length > 0) {
        setChecklist(
          extracted.checklist.map((item, idx) => ({
            id: item.id || `ai-chk-${Date.now()}-${idx}`,
            text: item.text,
            done: Boolean(item.done),
          }))
        );
        markManualOverride('checklist');
        triggerChipPulse('checklist');
      }

      if (extracted.recurrence?.frequency) {
        setRecurrenceFreq(extracted.recurrence.frequency);
        if (extracted.recurrence.until) {
          setRecurrenceUntil(extracted.recurrence.until);
        }
        markManualOverride('recurrence');
        triggerChipPulse('recurrence');
      }

      setAiNotice({
        kind: 'info',
        text: lt(
          'AI 정밀 분석 결과가 라이브 프리뷰에 반영되었습니다.',
          'AI deep analysis applied to the live preview.',
          'AI精密解析の結果をライブプレビューに反映しました。'
        ),
      });
    } catch (err: unknown) {
      if (!isOpenRef.current || aiRequestSeqRef.current !== reqId) return;
      setAiNotice({
        kind: 'error',
        text:
          err instanceof Error && err.message
            ? err.message
            : lt(
                'AI 정밀 분석 중 오류가 발생했습니다.',
                'An error occurred during AI deep analysis.',
                'AI精密解析中にエラーが発生しました。'
              ),
      });
    } finally {
      if (isOpenRef.current && aiRequestSeqRef.current === reqId) {
        setIsAiParsing(false);
      }
    }
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const resolvedFinalTitle = title.trim() || omniInput.trim();
    if (!resolvedFinalTitle) {
      setFormError(
        lt(
          '일정 내용이나 제목을 입력해 주세요.',
          'Please enter an event description or title.',
          '予定の内容またはタイトルを入力してください。'
        )
      );
      omniInputRef.current?.focus();
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setFormError(
        lt(
          '유효한 시작 날짜를 선택해 주세요.',
          'Please select a valid start date.',
          '有効な開始日を選択してください。'
        )
      );
      return;
    }
    if (endDate && endDate < date) {
      setFormError(
        lt(
          '종료일은 시작일 이후여야 합니다.',
          'End date must be on or after the start date.',
          '終了日は開始日以降である必要があります。'
        )
      );
      return;
    }
    if (!isAllDay && endTime <= startTime) {
      setFormError(
        lt(
          '종료 시간은 시작 시간보다 늦어야 합니다.',
          'End time must be later than start time.',
          '終了時刻は開始時刻より後である必要があります。'
        )
      );
      return;
    }
    if (recurrenceFreq !== 'none' && recurrenceUntil && recurrenceUntil < date) {
      setFormError(
        lt(
          '반복 종료일은 시작일 이후여야 합니다.',
          'Recurrence end date must be on or after the start date.',
          '繰り返しの終了日は開始日以降である必要があります。'
        )
      );
      return;
    }

    const pendingChecks = newCheckText.trim()
      ? [
          ...checklist,
          { id: `cchk-${Date.now()}-last`, text: newCheckText.trim(), done: false },
        ]
      : checklist;

    const trimmedLocQuery = locationQuery.trim();
    let finalLocation: string | undefined;
    let finalAddress: string | undefined;
    let finalLat: number | undefined;
    let finalLng: number | undefined;

    if (trimmedLocQuery) {
      if (resolvedGeo && trimmedLocQuery === resolvedGeo.combinedInput) {
        finalLocation = resolvedGeo.location;
        finalAddress = resolvedGeo.locationAddress;
        finalLat = resolvedGeo.locationLat;
        finalLng = resolvedGeo.locationLng;
      } else {
        const directCoords = parseCoordinatePairFromString(trimmedLocQuery);
        if (directCoords) {
          finalLocation = trimmedLocQuery;
          finalLat = directCoords.lat;
          finalLng = directCoords.lng;
        } else {
          const normalized = normalizePlaceAndAddress(trimmedLocQuery);
          finalLocation = normalized.location || trimmedLocQuery;
          finalAddress = normalized.locationAddress;
        }
      }
    }

    let resolvedReminderMinutes: number[] | undefined;
    if (reminderOption === 'off') {
      resolvedReminderMinutes = [];
    } else if (reminderOption === 'custom') {
      const parsedCustom = Number(customReminderMins);
      if (
        !Number.isFinite(parsedCustom) ||
        parsedCustom < 0 ||
        parsedCustom > MAX_CUSTOM_LEAD_MINUTES
      ) {
        setFormError(
          lt(
            `커스텀 알림 시간은 0 ~ ${MAX_CUSTOM_LEAD_MINUTES}분 사이로 입력해 주세요.`,
            `Custom alert time must be between 0 and ${MAX_CUSTOM_LEAD_MINUTES} minutes.`,
            `カスタム通知時間は0〜${MAX_CUSTOM_LEAD_MINUTES}分の間で入力してください。`
          )
        );
        return;
      }
      resolvedReminderMinutes = [Math.round(parsedCustom)];
    } else if (reminderOption !== 'default') {
      resolvedReminderMinutes = reminderOption
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n) && n >= 0 && n <= MAX_CUSTOM_LEAD_MINUTES);
    }

    onSubmit({
      title: resolvedFinalTitle,
      date,
      endDate: endDate && endDate > date ? endDate : undefined,
      startTime,
      endTime,
      timeZone: isAllDay ? undefined : timeZone === safeViewerZone ? undefined : timeZone,
      isAllDay,
      category,
      projectId: projectId || undefined,
      location: finalLocation,
      locationAddress: finalAddress,
      locationLat: finalLat,
      locationLng: finalLng,
      locationPhone: locationPhone.trim() || undefined,
      locationMobilePhone: locationMobilePhone.trim() || undefined,
      content: content.trim() || undefined,
      checklist: pendingChecks.length > 0 ? pendingChecks : undefined,
      recurrence:
        recurrenceFreq !== 'none'
          ? {
              frequency: recurrenceFreq,
              ...(recurrenceUntil && recurrenceUntil >= date ? { until: recurrenceUntil } : {}),
            }
          : undefined,
      reminderMinutes: resolvedReminderMinutes,
    });
    onClose();
  };

  const handleFormKeyDown = (e: React.KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      handleSubmit();
    }
  };

  const activeCategoryStyle = CATEGORY_COLORS[category] || CATEGORY_COLORS['업무'];
  const combinedPhoneDisplay = locationMobilePhone || locationPhone;
  const totalChecklistCount = checklist.length + (newCheckText.trim() ? 1 : 0);
  const recurrenceShort =
    recurrenceFreq !== 'none' ? formatRecurrenceShortLabel({ frequency: recurrenceFreq }, lang) : '';

  const optionalSummaryCount =
    (content.trim() ? 1 : 0) +
    totalChecklistCount +
    (locationPhone.trim() || locationMobilePhone.trim() ? 1 : 0) +
    (reminderOption !== 'default' ? 1 : 0);

  const togglePopover = (key: ChipPopoverKey) => {
    setActivePopover((prev) => (prev === key ? null : key));
  };

  const durationMinutes = (() => {
    const [sh, sm] = startTime.split(':').map(Number);
    const [eh, em] = endTime.split(':').map(Number);
    if ([sh, sm, eh, em].some((v) => !Number.isFinite(v))) return 60;
    return Math.max(15, eh * 60 + em - (sh * 60 + sm));
  })();

  const todayIso = getTodayDateString();
  const tomorrowIso = addDays(todayIso, 1);
  const dayAfterIso = addDays(todayIso, 2);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center pt-[8dvh] sm:pt-[10dvh] px-3 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-4 bg-black/68 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={lt('새 일정 등록', 'New Event', '新しい予定を登録')}
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        onKeyDown={handleFormKeyDown}
        className="luxury-glass-border luxury-popover-surface relative w-full max-w-2xl backdrop-blur-xl backdrop-saturate-150 rounded-2xl shadow-[0_24px_56px_-12px_rgba(0,0,0,0.82),0_8px_20px_-4px_rgba(0,0,0,0.5)] flex flex-col max-h-[84dvh] sm:max-h-[82dvh]"
      >
        {/* 헤더 */}
        <div className="px-4 py-3 sm:px-5 rounded-t-2xl border-b border-white/[0.06] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-xs text-neutral-300 min-w-0">
            <Calendar className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
            <span className="font-semibold text-white tracking-tight">
              {lt('새 일정 등록', 'New Event', '新しい予定')}
            </span>
            <span aria-hidden="true" className="text-neutral-600">
              ·
            </span>
            <span className="font-mono tabular-nums text-neutral-400">{date}</span>
            <HelpTooltip
              title={lt('자연어 빠른 등록', 'Quick Natural-Language Entry', '自然言語クイック登録')}
              content={lt(
                '날짜·시간·장소·연락처·준비물을 한 문장으로 입력하면 실시간으로 분석되어 칩으로 표시됩니다. 각 칩을 클릭해 세부 값을 바로 수정할 수 있습니다.',
                'Type date, time, venue, contacts, and checklist items in one sentence to parse them into live chips. Click any chip to adjust details.',
                '日付・時間・場所・連絡先・持ち物を一文で入力するとリアルタイムで解析されチップとして表示されます。各チップをクリックして詳細を直接修正できます。'
              )}
              align="left"
              placement="bottom"
            />
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 sm:h-7 sm:w-7 rounded-lg flex items-center justify-center text-neutral-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer shrink-0"
            title={lt('닫기 (Esc)', 'Close (Esc)', '閉じる (Esc)')}
            aria-label={lt('닫기', 'Close', '閉じる')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 본문 */}
        <div className="p-4 sm:p-5 select-text space-y-3.5 overflow-visible">
          {/* 1. Primary Single Omni-Input Surface */}
          <div className="rounded-xl bg-white/[0.025] border border-white/[0.09] px-4 pt-3.5 pb-2.5">
            <textarea
              ref={omniInputRef}
              rows={2}
              value={omniInput}
              onChange={(e) => handleOmniInputChange(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === 'Enter' &&
                  !e.shiftKey &&
                  !e.metaKey &&
                  !e.ctrlKey &&
                  !e.nativeEvent.isComposing &&
                  e.keyCode !== 229
                ) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder={lt(
                '예: 내일 오후 2시 강남역 코엑스 3층 파트너사 미팅 010-1234-5678 (준비물: 제안서 출력)',
                'e.g., Tomorrow 2pm Partner Meeting at COEX 3F +82-10-1234-5678 (Checklist: Print deck)',
                '例：明日午後2時 渋谷ヒカリエ3階 パートナー打ち合わせ 090-1234-5678（持ち物：提案書印刷）'
              )}
              aria-label={lt('자연어 일정 빠른 입력', 'Quick natural-language event input', '自然言語予定クイック入力')}
              className="w-full bg-transparent text-[15px] leading-relaxed font-medium text-white placeholder:text-neutral-500/80 outline-none no-focus-outline resize-none"
            />

            <div className="mt-2 pt-2 border-t border-white/[0.05] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {omniInput.trim() && title.trim() && title.trim() !== omniInput.trim() ? (
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-neutral-400 min-w-0">
                    <span className="text-neutral-500 shrink-0">{lt('제목', 'Title', 'タイトル')}</span>
                    <span className="text-neutral-200 font-medium truncate max-w-[260px]">
                      {title}
                    </span>
                  </span>
                ) : (
                  <span className="hidden sm:inline text-[11px] text-neutral-500 whitespace-nowrap">
                    {lt('Enter 등록 · Shift+Enter 줄바꿈', 'Enter to save · Shift+Enter for new line', 'Enterで登録 · Shift+Enterで改行')}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => void handleAiDeepParse()}
                disabled={isAiParsing}
                title={lt(
                  'AI 모델로 장소 주소, 체크리스트, 시차 등을 정밀 추출해 프리뷰에 반영합니다',
                  'Use AI to extract detailed address, checklist, and time zone into the live preview',
                  'AIモデルで住所、チェックリスト、タイムゾーンなどを精密抽出してプレビューに反映します'
                )}
                className="h-7 px-2.5 rounded-md bg-white/[0.05] hover:bg-white/[0.11] border border-white/[0.09] hover:border-white/[0.20] text-xs font-medium text-neutral-200 hover:text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                {isAiParsing ? (
                  <Loader2 className="w-3 h-3 animate-spin text-indigo-300 shrink-0" />
                ) : (
                  <ScanText className="w-3 h-3 text-amber-300 shrink-0" />
                )}
                <span>
                  {isAiParsing
                    ? lt('정밀 분석 중...', 'Analyzing...', '精密解析中...')
                    : lt('AI 정밀 분석', 'AI Deep Parse', 'AI精密解析')}
                </span>
              </button>
            </div>
          </div>

          {aiNotice && (
            <p
              className={`text-[11px] px-1 ${
                aiNotice.kind === 'error' ? 'text-amber-300' : 'text-indigo-200'
              }`}
            >
              {aiNotice.text}
            </p>
          )}

          {/* 2. Real-Time Live Extracted Chips + Absolute Floating Popover */}
          <div ref={chipZoneRef} className="relative z-20">
            {activePopover && (
              <div
                className="fixed inset-0 z-10"
                onClick={() => setActivePopover(null)}
                aria-hidden="true"
              />
            )}
            <div className="relative z-20 flex items-center gap-1.5 flex-wrap">
              {/* Date Chip */}
              <button
                type="button"
                onClick={() => togglePopover('date')}
                className={`h-7 px-2.5 rounded-md border text-xs font-mono tabular-nums inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  pulsingChips.date ? 'chip-detected-pulse ' : ''
                }${
                  activePopover === 'date'
                    ? 'bg-white/[0.13] border-white/[0.28] text-white'
                    : 'bg-white/[0.03] border-white/[0.09] hover:border-white/[0.20] text-neutral-200'
                }`}
                title={lt('날짜 수정', 'Edit date', '日付を編集')}
              >
                <Calendar className="w-3 h-3 text-neutral-400 shrink-0" />
                <span>
                  {date}
                  {endDate && endDate > date ? ` ~ ${endDate.slice(5)}` : ''}
                </span>
              </button>

              {/* Time Chip */}
              <button
                type="button"
                onClick={() => togglePopover('time')}
                className={`h-7 px-2.5 rounded-md border text-xs font-mono tabular-nums inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  pulsingChips.time ? 'chip-detected-pulse ' : ''
                }${
                  activePopover === 'time'
                    ? 'bg-white/[0.13] border-white/[0.28] text-white'
                    : 'bg-white/[0.03] border-white/[0.09] hover:border-white/[0.20] text-neutral-200'
                }`}
                title={lt('시간 및 종일 여부 수정', 'Edit time & all-day', '時間・終日設定を編集')}
              >
                <Clock className="w-3 h-3 text-neutral-400 shrink-0" />
                <span>{isAllDay ? lt('종일', 'All Day', '終日') : `${startTime} – ${endTime}`}</span>
              </button>

              {/* Timezone Chip */}
              {!isAllDay && (
                <button
                  type="button"
                  onClick={() => togglePopover('timeZone')}
                  className={`h-7 px-2.5 rounded-md border text-xs font-mono inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    pulsingChips.timeZone ? 'chip-detected-pulse ' : ''
                  }${
                    activePopover === 'timeZone'
                      ? 'bg-white/[0.13] border-white/[0.28] text-white'
                      : timeZone !== safeViewerZone
                      ? 'bg-indigo-500/15 border-indigo-400/35 text-indigo-100 hover:border-indigo-300/50'
                      : 'bg-white/[0.025] border-white/[0.07] hover:border-white/[0.18] text-neutral-400 hover:text-neutral-200'
                  }`}
                  title={lt('기준 시간대 변경', 'Change time zone', '基準タイムゾーンを変更')}
                >
                  <Globe className="w-3 h-3 shrink-0 opacity-80" />
                  <span>
                    {activeTimeZoneMeta.shortCode}
                    {timeZone !== safeViewerZone
                      ? ` · ${getLocalizedTimeZoneCity(activeTimeZoneMeta, lang)}`
                      : ''}
                  </span>
                </button>
              )}

              {/* Category Badge */}
              <button
                type="button"
                onClick={() => togglePopover('category')}
                className={`h-7 px-2.5 rounded-md border text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  pulsingChips.category ? 'chip-detected-pulse ' : ''
                }${
                  activePopover === 'category'
                    ? 'bg-white/[0.13] border-white/[0.28] text-white'
                    : 'bg-white/[0.03] border-white/[0.09] hover:border-white/[0.20] text-neutral-200'
                }`}
                title={lt('카테고리 변경', 'Change category', 'カテゴリーを変更')}
              >
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${activeCategoryStyle.dot}`} />
                <span>{getLocalizedCategory(category, t)}</span>
              </button>

              {/* Contextual Project Badge */}
              {projects.length > 0 && (
                <button
                  type="button"
                  onClick={() => togglePopover('project')}
                  className={`h-7 px-2.5 rounded-md border text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 max-w-[190px] ${
                    pulsingChips.project ? 'chip-detected-pulse ' : ''
                  }${
                    activePopover === 'project'
                      ? 'bg-white/[0.13] border-white/[0.28] text-white'
                      : selectedProject
                      ? `${selectedProjectTheme.chipSurfaceClass} hover:border-white/[0.25]`
                      : 'bg-white/[0.02] border-white/[0.07] hover:border-white/[0.18] text-neutral-400 hover:text-neutral-200'
                  }`}
                  title={lt('소속 프로젝트 지정', 'Assign project', 'プロジェクトを指定')}
                >
                  {selectedProject ? (
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${selectedProjectTheme.dotClass}`}
                    />
                  ) : (
                    <FolderKanban className="w-3 h-3 shrink-0 opacity-75" />
                  )}
                  <span className="truncate">
                    {selectedProject ? selectedProject.name : lt('프로젝트', 'Project', 'プロジェクト')}
                  </span>
                </button>
              )}

              {/* Location Chip (Single Source of Truth) */}
              <button
                type="button"
                onClick={() => togglePopover('location')}
                className={`h-7 px-2.5 rounded-md border text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 max-w-[230px] ${
                  pulsingChips.location ? 'chip-detected-pulse ' : ''
                }${
                  activePopover === 'location'
                    ? 'bg-white/[0.13] border-white/[0.28] text-white'
                    : locationQuery
                    ? 'bg-white/[0.03] border-white/[0.11] hover:border-white/[0.22] text-neutral-100'
                    : 'bg-white/[0.02] border-white/[0.07] hover:border-white/[0.18] text-neutral-400 hover:text-neutral-200'
                }`}
                title={locationQuery || lt('장소 또는 도로명 주소 입력', 'Enter venue or address', '場所または住所を入力')}
              >
                <MapPin className="w-3 h-3 text-neutral-400 shrink-0" />
                <span className="truncate">{locationQuery || lt('장소', 'Location', '場所')}</span>
              </button>

              {/* Repeat Chip (Always available as optional addable chip) */}
              <button
                type="button"
                onClick={() => togglePopover('recurrence')}
                className={`h-7 px-2.5 rounded-md border text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  pulsingChips.recurrence ? 'chip-detected-pulse ' : ''
                }${
                  activePopover === 'recurrence'
                    ? 'bg-white/[0.13] border-white/[0.28] text-white'
                    : recurrenceShort
                    ? 'bg-white/[0.03] border-white/[0.11] hover:border-white/[0.22] text-neutral-100'
                    : 'bg-white/[0.02] border-white/[0.07] hover:border-white/[0.18] text-neutral-400 hover:text-neutral-200'
                }`}
                title={lt('반복 주기 설정', 'Set repeat schedule', '繰り返し設定')}
              >
                <Repeat className="w-3 h-3 text-neutral-400 shrink-0" />
                <span>
                  {recurrenceShort
                    ? recurrenceUntil
                      ? `${recurrenceShort} (~${recurrenceUntil.slice(5)})`
                      : recurrenceShort
                    : lt('반복', 'Repeat', '繰り返し')}
                </span>
              </button>

              {/* Extracted Phone Chip */}
              {(combinedPhoneDisplay || activePopover === 'phone') && (
                <button
                  type="button"
                  onClick={() => togglePopover('phone')}
                  className={`h-7 px-2.5 rounded-md border text-xs font-mono tabular-nums inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    pulsingChips.phone ? 'chip-detected-pulse ' : ''
                  }${
                    activePopover === 'phone'
                      ? 'bg-white/[0.13] border-white/[0.28] text-white'
                      : 'bg-white/[0.03] border-white/[0.11] hover:border-white/[0.22] text-neutral-200'
                  }`}
                  title={lt('장소 및 담당자 연락처 편집', 'Edit venue & contact numbers', '場所・担当者の連絡先を編集')}
                >
                  {locationMobilePhone ? (
                    <Smartphone className="w-3 h-3 text-emerald-400 shrink-0" />
                  ) : (
                    <Phone className="w-3 h-3 text-sky-400 shrink-0" />
                  )}
                  <span>{combinedPhoneDisplay || lt('연락처', 'Contact', '連絡先')}</span>
                </button>
              )}

              {/* Extracted Checklist Count Chip */}
              {(totalChecklistCount > 0 || activePopover === 'checklist') && (
                <button
                  type="button"
                  onClick={() => togglePopover('checklist')}
                  className={`h-7 px-2.5 rounded-md border text-xs tabular-nums inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    pulsingChips.checklist ? 'chip-detected-pulse ' : ''
                  }${
                    activePopover === 'checklist'
                      ? 'bg-white/[0.13] border-white/[0.28] text-white'
                      : 'bg-white/[0.03] border-white/[0.11] hover:border-white/[0.22] text-neutral-200'
                  }`}
                  title={lt('사전 준비 체크리스트 편집', 'Edit checklist', 'チェックリストを編集')}
                >
                  <ListTodo className="w-3 h-3 text-neutral-400 shrink-0" />
                  <span>
                    {lt(
                      `체크리스트 ${totalChecklistCount}`,
                      `Checklist ${totalChecklistCount}`,
                      `チェックリスト ${totalChecklistCount}`
                    )}
                  </span>
                </button>
              )}
            </div>

            {/* Absolute Floating Override Popover (No In-Flow Layout Jitter) */}
            {activePopover && (
              <ComposerChipPopover
                activePopover={activePopover}
                lang={lang}
                t={t}
                lt={lt}
                date={date}
                endDate={endDate}
                showEndDateInput={showEndDateInput}
                todayIso={todayIso}
                tomorrowIso={tomorrowIso}
                dayAfterIso={dayAfterIso}
                isAllDay={isAllDay}
                startTime={startTime}
                endTime={endTime}
                durationMinutes={durationMinutes}
                timeZone={timeZone}
                timeZoneOptions={timeZoneOptions}
                category={category}
                projectId={projectId}
                projects={projects}
                locationQuery={locationQuery}
                locationInputRef={locationInputRef}
                locNotice={locNotice}
                isResolvingLoc={isResolvingLoc}
                phoneInputRef={phoneInputRef}
                locationPhone={locationPhone}
                locationMobilePhone={locationMobilePhone}
                checklistInputRef={checklistInputRef}
                newCheckText={newCheckText}
                checklist={checklist}
                recurrenceOptions={recurrenceOptions}
                recurrenceFreq={recurrenceFreq}
                recurrenceUntil={recurrenceUntil}
                onClose={() => setActivePopover(null)}
                markManualOverride={markManualOverride}
                triggerChipPulse={triggerChipPulse}
                setDate={setDate}
                setEndDate={setEndDate}
                setShowEndDateInput={setShowEndDateInput}
                setIsAllDay={setIsAllDay}
                handleStartTimeChange={handleStartTimeChange}
                setEndTime={setEndTime}
                setTimeZone={setTimeZone}
                setCategory={setCategory}
                setProjectId={setProjectId}
                handleLocationQueryChange={handleLocationQueryChange}
                setLocationQuery={setLocationQuery}
                handleAutoResolveLocation={handleAutoResolveLocation}
                onClearResolvedGeo={() => setResolvedGeo(null)}
                setLocNotice={setLocNotice}
                setLocationPhone={setLocationPhone}
                setLocationMobilePhone={setLocationMobilePhone}
                setNewCheckText={setNewCheckText}
                handleAddChecklistDraft={handleAddChecklistDraft}
                setChecklist={setChecklist}
                setRecurrenceFreq={setRecurrenceFreq}
                setRecurrenceUntil={setRecurrenceUntil}
              />
            )}
          </div>

          {/* 3. Real-Time Conflict Detection Banner */}
          {liveConflict && (
            <div className="pt-0.5 flex items-center justify-between gap-2 text-[11px] text-amber-300">
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                <span className="truncate" title={liveConflict.message}>
                  {liveConflict.message}
                </span>
              </span>
              {liveConflict.suggestedSlots[0] && (
                <button
                  type="button"
                  onClick={() => {
                    markManualOverride('time');
                    setStartTime(liveConflict.suggestedSlots[0].startTime);
                    setEndTime(liveConflict.suggestedSlots[0].endTime);
                    triggerChipPulse('time');
                  }}
                  className="h-7 px-2.5 rounded-md bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-xs font-mono tabular-nums text-amber-200 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {liveConflict.suggestedSlots[0].startTime}–
                  {liveConflict.suggestedSlots[0].endTime} {lt('적용', 'Apply', '適用')}
                </button>
              )}
            </div>
          )}

          {formError && <p className="text-xs text-rose-400 font-medium">{formError}</p>}

          {/* 4. Compact Single-Column Additional Details Drawer */}
          {isDetailedFormOpen && (
            <ComposerDetailsDrawer
              lang={lang}
              lt={lt}
              reminderOption={reminderOption}
              setReminderOption={setReminderOption}
              customReminderMins={customReminderMins}
              setCustomReminderMins={setCustomReminderMins}
              formError={formError}
              setFormError={setFormError}
              locationPhone={locationPhone}
              setLocationPhone={setLocationPhone}
              locationMobilePhone={locationMobilePhone}
              setLocationMobilePhone={setLocationMobilePhone}
              content={content}
              setContent={setContent}
              newCheckText={newCheckText}
              setNewCheckText={setNewCheckText}
              handleAddChecklistDraft={handleAddChecklistDraft}
              checklist={checklist}
              setChecklist={setChecklist}
              markManualOverride={markManualOverride}
            />
          )}
        </div>

        {/* 푸터: 좌측 추가 정보 토글 + 우측 취소/일정 등록 */}
        <div className="px-4 sm:px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-3 rounded-b-2xl border-t border-white/[0.06] bg-white/[0.015] flex items-center justify-between gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setIsDetailedFormOpen((v) => !v)}
            className="h-9 px-3 rounded-lg text-xs text-neutral-400 hover:text-neutral-100 hover:bg-white/[0.05] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {isDetailedFormOpen ? (
              <>
                <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                <span>{lt('메모 · 알림 · 연락처 접기', 'Hide Additional Details', '追加情報を閉じる')}</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>{lt('메모 · 알림 · 연락처', 'Additional Details', 'メモ · 通知 · 連絡先')}</span>
                {optionalSummaryCount > 0 && (
                  <span className="text-[11px] font-mono tabular-nums text-neutral-300">
                    ({optionalSummaryCount})
                  </span>
                )}
              </>
            )}
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              title={lt('취소 (Esc)', 'Cancel (Esc)', 'キャンセル (Esc)')}
              className="h-9 px-4 rounded-lg border border-white/[0.09] bg-white/[0.03] hover:bg-white/[0.08] text-xs font-medium text-neutral-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {lt('취소', 'Cancel', 'キャンセル')}
            </button>
            <button
              type="submit"
              title={lt('일정 등록 (Enter 또는 ⌘/Ctrl + Enter)', 'Create event (Enter or ⌘/Ctrl + Enter)', '予定を登録 (Enter または ⌘/Ctrl + Enter)')}
              className="h-9 px-4 rounded-lg bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 text-xs font-semibold inline-flex items-center gap-1.5 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>{lt('일정 등록', 'Create Event', '予定を登録')}</span>
              <CornerDownLeft className="w-3 h-3 opacity-70 shrink-0" />
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
