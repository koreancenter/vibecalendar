import {
  AgentActionType,
  AgentCommandResponse,
  CalendarCategory,
  CalendarEventItem,
  EventUpdatePatch,
  RecommendedVenue,
} from '../types';
import { AgentAttachmentPayload, AgentContext } from './agentApi';
import { getDayDistance, parseNaturalDateFromText } from '../shared/dateUtils';
import { normalizePlaceAndAddress } from '../shared/locationUtils';
import {
  inferRecurrenceRuleFromPrompt,
  normalizeRecurrenceRule,
} from '../shared/recurrenceUtils';
import { calculateFreeTimeSlots } from '../shared/scheduleUtils';
import {
  detectBrowserTimeZone,
  inferTimeZoneFromLocation,
  isValidTimeZone,
  mapEventsToViewerZone,
  parseExplicitTimeZoneFromText,
  projectEventToViewerTimeZone,
} from '../shared/timeZoneUtils';
import { pickLocaleText } from '../i18n/useLocaleText';

const VALID_ACTIONS = new Set<AgentActionType>([
  'QUERY_EVENTS',
  'CREATE_EVENT',
  'RECOMMEND_VENUE',
  'UPDATE_EVENT',
  'DELETE_EVENT',
  'GENERAL_CHAT',
]);

const VALID_CATEGORIES = new Set<CalendarCategory>([
  '업무',
  '방문·출장',
  '식사·모임',
  '개인',
  '행사·세미나',
  '기타',
]);

export function buildLocalSystemPrompt(viewerLocale?: string): string {
  const locale = (viewerLocale || 'ko').toLowerCase();
  const isEn = locale.startsWith('en');
  const isJa = locale.startsWith('ja');

  const roleLine = isEn
    ? 'You are a multilingual private calendar concierge. Output ONLY one raw JSON object without markdown code fences. Write ALL natural-language fields (replyText, diffSummary, recommendedVenues reason/capacityInfo/priceRange/category) strictly in English.'
    : isJa
    ? 'あなたは多言語対応のプライベートカレンダーコンシェルジュです。マークダウンコードブロックなしで純粋なJSONオブジェクトのみを出力してください。すべての自然言語フィールド（replyText、diffSummary、recommendedVenues の各説明）は必ず自然な日本語で記述してください。'
    : '당신은 한국어·영어·일본어를 지원하는 프라이빗 일정 관리 컨시어지입니다. 반드시 순수 JSON 객체 하나만 출력하세요. 마크다운 코드블록 없이 JSON만 반환하세요. replyText 등 모든 자연어 필드는 한국어로 작성하세요.';

  const replyHint = isEn
    ? 'English response message'
    : isJa
    ? '日本語の案内メッセージ'
    : '한국어 안내 메시지';

  return `${roleLine}

JSON Schema:
{
  "actionType": "QUERY_EVENTS" | "CREATE_EVENT" | "UPDATE_EVENT" | "DELETE_EVENT" | "RECOMMEND_VENUE" | "GENERAL_CHAT",
  "targetDate": "YYYY-MM-DD",
  "replyText": "${replyHint}",
  "createdEvents": [
    {
      "title": "event title",
      "date": "YYYY-MM-DD",
      "endDate": "YYYY-MM-DD",
      "startTime": "HH:mm",
      "endTime": "HH:mm",
      "timeZone": "Asia/Seoul",
      "isAllDay": false,
      "category": "업무" | "방문·출장" | "식사·모임" | "개인" | "행사·세미나" | "기타",
      "location": "official venue/building/room name",
      "locationAddress": "full street address",
      "content": "detailed notes",
      "recurrence": { "frequency": "daily" | "weekly" | "biweekly" | "monthly" | "yearly", "until": "YYYY-MM-DD" }
    }
  ],
  "updatedEvent": {
    "id": "target event id",
    "targetTitle": "target event title",
    "diffSummary": "change summary in active language",
    "updates": { "date": "YYYY-MM-DD", "endDate": "YYYY-MM-DD", "startTime": "HH:mm", "endTime": "HH:mm", "timeZone": "Asia/Seoul", "title": "title", "location": "official venue name", "locationAddress": "full street address" }
  },
  "updatedEvents": [],
  "deletedEventId": null,
  "deletedEventIds": [],
  "recommendedVenues": [
    {
      "name": "official venue name",
      "category": "venue category",
      "address": "full street address",
      "capacityInfo": "capacity info",
      "priceRange": "price range",
      "reason": "recommendation reason in active language",
      "targetDate": "YYYY-MM-DD"
    }
  ]
}

Rules:
1. For schedule lookup questions, set actionType="QUERY_EVENTS" and createdEvents=[].
2. For creating events, milestones, or extracting from attachments, set actionType="CREATE_EVENT" and populate createdEvents. Default time is 10:00~11:00 (lunch: 12:00~13:30). Keep recurrence and IANA timeZone when specified.
3. For updating 1 or more events, set actionType="UPDATE_EVENT" with updatedEvent/updatedEvents containing exact target IDs.
4. For deleting 1 or more events, set actionType="DELETE_EVENT" with deletedEventId/deletedEventIds.
5. For venue recommendations, set actionType="RECOMMEND_VENUE" with 2-3 recommendedVenues.
6. Never use vague location modifiers like "near" / "인근" / "付近". Separate exact official venue name and full street address.
7. Keep category enum values exactly one of: "업무", "방문·출장", "식사·모임", "개인", "행사·세미나", "기타".`;
}

export const COMPACT_LOCAL_SYSTEM_PROMPT = buildLocalSystemPrompt('ko');

export function prepareLocalPromptPayload(
  prompt: string,
  context: AgentContext,
  attachments: AgentAttachmentPayload[] = [],
  allowVisionImages = false
): {
  userContent: string;
  inlineImagesBase64: string[];
} {
  const inlineImagesBase64: string[] = [];
  const textBlocks: string[] = [];

  for (const att of attachments) {
    if (att.transferMode === 'text' && att.textContent) {
      textBlocks.push(`[첨부 문서: ${att.name}]\n${att.textContent.slice(0, 12_000)}`);
    } else if (att.transferMode === 'inline') {
      if (att.mimeType.startsWith('image/') && allowVisionImages && att.base64Data) {
        inlineImagesBase64.push(att.base64Data);
        textBlocks.push(`[첨부 이미지: ${att.name}]`);
      } else {
        throw new Error(
          pickLocaleText(
            `'${att.name}' (${att.kind.toUpperCase()}) 직접 판독은 Cloud 모델에서 지원됩니다. 모델 선택기에서 Cloud 탭 모델을 선택해 주세요.`,
            `Direct reading of '${att.name}' (${att.kind.toUpperCase()}) requires a Cloud model. Please switch to a Cloud model in the selector.`,
            `'${att.name}' (${att.kind.toUpperCase()}) の直接解析は Cloud モデルでサポートされています。モデル選択から Cloud モデルを選択してください。`
          )
        );
      }
    }
  }

  const targetAnchor =
    parseNaturalDateFromText(prompt, context.currentYear) || context.selectedDate;
  const sortedByProximity = [...context.existingEvents]
    .sort((a, b) => getDayDistance(a.date, targetAnchor) - getDayDistance(b.date, targetAnchor))
    .slice(0, 30)
    .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));

  const compactEvents = sortedByProximity.map((e) => ({
    id: e.id,
    title: e.title,
    date: e.date,
    endDate: e.endDate,
    startTime: e.startTime,
    endTime: e.endTime,
    timeZone: e.timeZone,
    category: e.category,
    location: e.location,
    locationAddress: e.locationAddress,
  }));

  const viewerLocale = (context.viewerLocale || 'ko').toLowerCase();
  const isEn = viewerLocale.startsWith('en');
  const isJa = viewerLocale.startsWith('ja');

  const compactContext = {
    currentYear: context.currentYear,
    selectedDate: context.selectedDate,
    viewerTimeZone: context.viewerTimeZone || detectBrowserTimeZone(),
    viewerLocale: context.viewerLocale || 'ko',
    lastReferencedEvent: context.lastReferencedEvent
      ? {
          id: context.lastReferencedEvent.id,
          title: context.lastReferencedEvent.title,
          date: context.lastReferencedEvent.date,
          startTime: context.lastReferencedEvent.startTime,
          endTime: context.lastReferencedEvent.endTime,
          timeZone: context.lastReferencedEvent.timeZone,
        }
      : null,
    existingEvents: compactEvents,
  };

  const effectivePrompt =
    prompt.trim() ||
    (isEn
      ? 'Extract schedules, dates/times, venues, and preparation notes from the attached data, register them as calendar events, and summarize.'
      : isJa
      ? '添付データから予定・日時・場所・準備事項を抽出し、カレンダー予定として登録して要約してください。'
      : '첨부된 데이터에서 일정, 일시, 장소, 준비 사항을 추출하여 캘린더 일정으로 등록하고 요약해 주세요.');

  const localeDirective = isEn
    ? '[Language Directive: Output replyText, diffSummary, and all natural-language explanations strictly in English.]'
    : isJa
    ? '[Language Directive: Output replyText, diffSummary, and all natural-language explanations strictly in polite Japanese (日本語).]'
    : '[Language Directive: replyText와 모든 자연어 설명을 한국어로 작성하세요.]';

  const userContent = [
    `[Context]\n${JSON.stringify(compactContext)}`,
    ...textBlocks,
    localeDirective,
    `[User Request]\n${effectivePrompt}`,
  ].join('\n\n');

  return { userContent, inlineImagesBase64 };
}

function normalizeCategory(raw: unknown): CalendarCategory {
  if (typeof raw === 'string' && VALID_CATEGORIES.has(raw as CalendarCategory)) {
    return raw as CalendarCategory;
  }
  return '업무';
}

function normalizeTime(raw: unknown, fallback: string): string {
  if (typeof raw === 'string' && /^\d{2}:\d{2}$/.test(raw.trim())) {
    return raw.trim();
  }
  return fallback;
}

function extractFirstJsonObject(raw: string): Record<string, unknown> | null {
  const withoutThink = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const strippedFence = withoutThink
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  try {
    const direct = JSON.parse(strippedFence);
    if (direct && typeof direct === 'object' && !Array.isArray(direct)) {
      return direct as Record<string, unknown>;
    }
  } catch {
    // 부분 문자열 탐색으로 폴백
  }

  const start = withoutThink.indexOf('{');
  const end = withoutThink.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      const sub = JSON.parse(withoutThink.slice(start, end + 1));
      if (sub && typeof sub === 'object' && !Array.isArray(sub)) {
        return sub as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  }
  return null;
}

export function normalizeLocalModelOutput(
  rawText: string,
  prompt: string,
  context: AgentContext
): AgentCommandResponse {
  const cleanedText = rawText.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const parsed = extractFirstJsonObject(cleanedText);

  const fallbackDate =
    parseNaturalDateFromText(prompt, context.currentYear) || context.selectedDate;
  const defaultProjectId =
    context.selectedProjectId && context.selectedProjectId !== 'all'
      ? context.selectedProjectId
      : undefined;

  if (!parsed) {
    return {
      success: true,
      actionType: 'GENERAL_CHAT',
      replyText: cleanedText,
      targetDate: fallbackDate,
      queriedEvents: [],
      freeTimeSlots: [],
      createdEvents: [],
      recommendedVenues: [],
      updatedEvent: null,
      deletedEventId: null,
    };
  }

  const rawAction = String(parsed.actionType || '');
  const actionType: AgentActionType = VALID_ACTIONS.has(rawAction as AgentActionType)
    ? (rawAction as AgentActionType)
    : 'GENERAL_CHAT';

  const targetDate =
    typeof parsed.targetDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.targetDate)
      ? parsed.targetDate
      : fallbackDate;

  const isQuery = actionType === 'QUERY_EVENTS';
  const now = Date.now();

  const safeViewerTz =
    context.viewerTimeZone && isValidTimeZone(context.viewerTimeZone)
      ? context.viewerTimeZone
      : detectBrowserTimeZone();
  const explicitPromptTz = parseExplicitTimeZoneFromText(prompt);

  const rawCreatedArr =
    !isQuery && Array.isArray(parsed.createdEvents)
      ? parsed.createdEvents.filter((item): item is Record<string, unknown> =>
          Boolean(item && typeof item === 'object')
        )
      : [];
  const promptRecurrenceFallback =
    rawCreatedArr.length === 1 ? inferRecurrenceRuleFromPrompt(prompt) : undefined;

  const createdEvents: CalendarEventItem[] = rawCreatedArr
    .slice(0, 20)
    .map((ev, idx) => {
      const title = typeof ev.title === 'string' && ev.title.trim() ? ev.title.trim() : '';
    const { location, locationAddress } = normalizePlaceAndAddress(
      ev.location,
      ev.locationAddress
    );
    const modelTz =
      typeof ev.timeZone === 'string' && isValidTimeZone(ev.timeZone.trim())
        ? ev.timeZone.trim()
        : undefined;
    const inferredTz =
      explicitPromptTz ||
      parseExplicitTimeZoneFromText(title) ||
      parseExplicitTimeZoneFromText(location) ||
      parseExplicitTimeZoneFromText(locationAddress) ||
      inferTimeZoneFromLocation(location) ||
      inferTimeZoneFromLocation(locationAddress) ||
      inferTimeZoneFromLocation(title) ||
      undefined;

    const resolvedDate =
      typeof ev.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(ev.date)
        ? ev.date
        : targetDate;
    const resolvedEndDate =
      typeof ev.endDate === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(ev.endDate) &&
      ev.endDate > resolvedDate
        ? ev.endDate
        : undefined;

    const checklist = Array.isArray(ev.checklist)
      ? ev.checklist
          .filter(
            (c): c is Record<string, unknown> =>
              Boolean(c && typeof c === 'object' && typeof c.text === 'string' && c.text.trim())
          )
          .slice(0, 8)
          .map((c, cIdx) => ({
            id: `lchk-${now}-${idx}-${cIdx}`,
            text: String(c.text).trim(),
            done: Boolean(c.done),
          }))
      : undefined;

    return {
      id: typeof ev.id === 'string' && ev.id ? ev.id : `local-evt-${now}-${idx}`,
      title,
      date: resolvedDate,
      endDate: resolvedEndDate,
      startTime: normalizeTime(ev.startTime, '10:00'),
      endTime: normalizeTime(ev.endTime, '11:00'),
      timeZone: Boolean(ev.isAllDay) ? undefined : modelTz || inferredTz,
      isAllDay: Boolean(ev.isAllDay),
      category: normalizeCategory(ev.category),
      projectId: defaultProjectId,
      location,
      locationAddress,
      content:
        typeof ev.content === 'string' && ev.content.trim()
          ? ev.content.trim()
          : undefined,
      isCompleted: false,
      checklist,
      recurrence: normalizeRecurrenceRule(ev.recurrence) || promptRecurrenceFallback,
    };
  })
  .filter((ev) => Boolean(ev.title));

  const queriedEvents = isQuery
    ? context.existingEvents
        .filter((e) => projectEventToViewerTimeZone(e, safeViewerTz).localDate === targetDate)
        .sort((a, b) => {
          if (a.isAllDay && !b.isAllDay) return -1;
          if (!a.isAllDay && b.isAllDay) return 1;
          const aLocal = projectEventToViewerTimeZone(a, safeViewerTz).localStartTime;
          const bLocal = projectEventToViewerTimeZone(b, safeViewerTz).localStartTime;
          return aLocal.localeCompare(bLocal);
        })
    : [];

  const freeTimeSlots = isQuery
    ? calculateFreeTimeSlots(mapEventsToViewerZone(queriedEvents, safeViewerTz))
    : [];

  const normalizeSinglePatch = (rawObj: unknown): EventUpdatePatch | null => {
    if (!rawObj || typeof rawObj !== 'object') return null;
    const u = rawObj as Record<string, unknown>;
    if (typeof u.id !== 'string' || !u.id.trim()) return null;

    const rawUpdates =
      u.updates && typeof u.updates === 'object' ? (u.updates as Record<string, unknown>) : {};
    const updates: Partial<CalendarEventItem> = {};

    if (typeof rawUpdates.title === 'string' && rawUpdates.title.trim()) {
      updates.title = rawUpdates.title.trim();
    }
    if (typeof rawUpdates.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawUpdates.date)) {
      updates.date = rawUpdates.date;
    }
    if (typeof rawUpdates.endDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawUpdates.endDate)) {
      updates.endDate = rawUpdates.endDate;
    }
    if (typeof rawUpdates.startTime === 'string' && /^\d{2}:\d{2}$/.test(rawUpdates.startTime)) {
      updates.startTime = rawUpdates.startTime;
    }
    if (typeof rawUpdates.endTime === 'string' && /^\d{2}:\d{2}$/.test(rawUpdates.endTime)) {
      updates.endTime = rawUpdates.endTime;
    }
    if (
      typeof rawUpdates.timeZone === 'string' &&
      isValidTimeZone(rawUpdates.timeZone.trim())
    ) {
      updates.timeZone = rawUpdates.timeZone.trim();
    } else if (explicitPromptTz) {
      updates.timeZone = explicitPromptTz;
    }
    if (typeof rawUpdates.location === 'string' || typeof rawUpdates.locationAddress === 'string') {
      const { location, locationAddress } = normalizePlaceAndAddress(
        rawUpdates.location,
        rawUpdates.locationAddress
      );
      if (typeof rawUpdates.location === 'string') {
        updates.location = location;
      }
      if (typeof rawUpdates.locationAddress === 'string' || locationAddress) {
        updates.locationAddress = locationAddress;
      }
    }
    if (typeof rawUpdates.content === 'string') {
      updates.content = rawUpdates.content.trim();
    }
    if ('recurrence' in rawUpdates) {
      updates.recurrence = normalizeRecurrenceRule(rawUpdates.recurrence);
    }

    return {
      id: u.id.trim(),
      targetTitle: typeof u.targetTitle === 'string' ? u.targetTitle.trim() : '',
      diffSummary: typeof u.diffSummary === 'string' ? u.diffSummary.trim() : '',
      updates,
    };
  };

  const patchMap = new Map<string, EventUpdatePatch>();
  const firstPatch = normalizeSinglePatch(parsed.updatedEvent);
  if (firstPatch) {
    patchMap.set(firstPatch.id, firstPatch);
  }
  if (Array.isArray(parsed.updatedEvents)) {
    for (const item of parsed.updatedEvents.slice(0, 20)) {
      const p = normalizeSinglePatch(item);
      if (p) patchMap.set(p.id, p);
    }
  }
  const updatedEvents = Array.from(patchMap.values());
  const updatedEvent = updatedEvents[0] || null;

  const delSet = new Set<string>();
  if (actionType === 'DELETE_EVENT') {
    if (typeof parsed.deletedEventId === 'string' && parsed.deletedEventId.trim()) {
      delSet.add(parsed.deletedEventId.trim());
    }
    if (Array.isArray(parsed.deletedEventIds)) {
      for (const idItem of parsed.deletedEventIds.slice(0, 20)) {
        if (typeof idItem === 'string' && idItem.trim()) {
          delSet.add(idItem.trim());
        }
      }
    }
  }
  const deletedEventIds = Array.from(delSet);
  const deletedEventId = deletedEventIds[0] || null;

  const recommendedVenues: RecommendedVenue[] = Array.isArray(parsed.recommendedVenues)
    ? parsed.recommendedVenues
        .filter((v): v is Record<string, unknown> => Boolean(v && typeof v === 'object' && typeof v.name === 'string'))
        .slice(0, 5)
        .map((v, idx) => {
          const { location: cleanName, locationAddress: cleanAddr } = normalizePlaceAndAddress(
            v.name,
            v.address
          );
          return {
            id: `local-venue-${now}-${idx}`,
            name: cleanName || String(v.name).trim(),
            category: typeof v.category === 'string' ? v.category.trim() : '',
            address: cleanAddr || '',
            capacityInfo: typeof v.capacityInfo === 'string' ? v.capacityInfo.trim() : '',
            priceRange: typeof v.priceRange === 'string' ? v.priceRange.trim() : undefined,
            reason: typeof v.reason === 'string' ? v.reason.trim() : '',
            targetDate,
          };
        })
    : [];

  return {
    success: true,
    actionType,
    replyText:
      typeof parsed.replyText === 'string' && parsed.replyText.trim()
        ? parsed.replyText.trim()
        : '',
    targetDate,
    queriedEvents,
    freeTimeSlots,
    createdEvents,
    recommendedVenues,
    updatedEvent,
    updatedEvents: updatedEvents.length > 0 ? updatedEvents : undefined,
    deletedEventId,
    deletedEventIds: deletedEventIds.length > 0 ? deletedEventIds : undefined,
  };
}
