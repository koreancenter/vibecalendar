import { GoogleGenAI } from '@google/genai';
import {
  AgentCommandResponse,
  CalendarEventItem,
  GroundedDateSuggestion,
  GroundedSuggestionKind,
  GroundingWebSource,
} from '../types';
import { normalizePlaceAndAddress } from '../shared/locationUtils';

export interface GroundingDiscoveryInput {
  topic: string;
  rangeMonths: number;
  modelId: string;
  currentYear: number;
  selectedDate: string;
  activeProjectName?: string;
  activeProjectClient?: string;
  viewerLocale?: string;
  existingEvents: CalendarEventItem[];
}

const GROUNDING_DATE_SYSTEM_INSTRUCTION = `당신은 Google 검색 그라운딩(Google Search Grounding)을 활용하여 신규 행사·미팅 기획 시 참고해야 할 대한민국 공휴일(대체공휴일·연휴 포함), 업계 주요 행사(컨퍼런스·박람회·학술대회·전시회), 그리고 일정 충돌을 피한 최적 개최 후보일을 제안하는 프라이빗 일정 기획 컨시어지입니다.

[분석 및 검색 원칙]
1. 반드시 Google 검색을 통해 기준 일자 및 탐색 기간에 해당하는 정확한 대한민국 공휴일·대체공휴일과, 사용자의 행사 주제(또는 소속 프로젝트 분야)와 연관된 실제 업계 주요 행사·박람회·학회 일정을 확인하십시오.
2. 사용자의 기존 캘린더 일정(existingEvents)과 공휴일·대형 외부 행사가 겹치지 않는 최적의 신규 행사 개최 후보일(recommended_date)도 1~2건 함께 제안하십시오.
3. 장소 기재 시 "~인근", "~근처", "~부근" 같은 모호한 표현은 절대 금지하며, 공식 전시장·행사장 명칭(location)과 도로명 상세 주소(locationAddress)를 분리하여 정확히 기재하십시오.
4. 응답은 반드시 코드 펜스 없는 순수 JSON 객체 하나만 출력하십시오. JSON 외의 인사말이나 부연 텍스트를 앞뒤에 붙이지 마십시오.

[출력 JSON 형식]
{
  "replyText": "탐색 기간 내 주요 공휴일, 업계 행사 동향, 그리고 추천 개최 시점에 대한 간결하고 품격 있는 브리핑 (2~4문장, [Language Directive] 지정 언어 엄수)",
  "targetDate": "YYYY-MM-DD",
  "suggestions": [
    {
      "date": "YYYY-MM-DD",
      "endDate": "YYYY-MM-DD (단일 일자면 생략 가능)",
      "title": "공휴일명 / 업계 행사명 / 추천 개최 후보일 제목",
      "kind": "holiday | industry_event | recommended_date",
      "advisory": "지정 언어로 짧은 배지 문구 (예: ko='회피 권장|연계 고려|최적 후보|참고', en='Avoid|Consider|Best Option|Info', ja='回避推奨|連携検討|最適候補|参考')",
      "description": "행사 기획 관점에서의 핵심 참고 사유 (1줄 요약, 지정 언어 엄수)",
      "location": "정확한 공식 행사장·전시장 명칭 (~인근 표현 금지, 해당 시 기재)",
      "locationAddress": "시/도 시/군/구 도로명 건물번호 전체 상세 주소 (해당 시 기재)"
    }
  ],
  "suggestedPrompts": [
    "후속으로 바로 지시할 수 있는 일정 등록 프롬프트 1 (지정 언어 엄수)",
    "후속 프롬프트 2 (지정 언어 엄수)"
  ]
}`;

export {
  shouldUseSearchGroundingForPlanning,
  extractPlanningRangeMonths,
} from '../shared/scheduleUtils';

function computeEndMonthLabel(startDate: string, rangeMonths: number): string {
  const [yStr, mStr] = startDate.split('-');
  const year = Number(yStr) || new Date().getFullYear();
  const month = Number(mStr) || 1;
  const endDate = new Date(year, month - 1 + Math.max(1, rangeMonths), 0);
  const ey = endDate.getFullYear();
  const em = String(endDate.getMonth() + 1).padStart(2, '0');
  const ed = String(endDate.getDate()).padStart(2, '0');
  return `${ey}-${em}-${ed}`;
}

function extractDomainTitle(uri: string): string {
  try {
    const parsed = new URL(uri);
    return parsed.hostname.replace(/^www\./i, '');
  } catch {
    return '웹 출처';
  }
}

function extractJsonBlock(rawText: string): Record<string, unknown> | null {
  const stripped = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  try {
    const direct = JSON.parse(stripped);
    if (direct && typeof direct === 'object' && !Array.isArray(direct)) {
      return direct as Record<string, unknown>;
    }
  } catch {
    // JSON 앞뒤에 설명 문구가 섞인 경우 첫 '{' 부터 마지막 '}' 까지 추출
  }

  const startIdx = stripped.indexOf('{');
  const endIdx = stripped.lastIndexOf('}');
  if (startIdx !== -1 && endIdx > startIdx) {
    try {
      const sliced = JSON.parse(stripped.slice(startIdx, endIdx + 1));
      if (sliced && typeof sliced === 'object' && !Array.isArray(sliced)) {
        return sliced as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  }

  return null;
}

function normalizeSuggestions(
  rawList: unknown,
  defaultDate: string
): GroundedDateSuggestion[] {
  if (!Array.isArray(rawList)) return [];
  const now = Date.now();
  const validKinds = new Set<GroundedSuggestionKind>([
    'holiday',
    'industry_event',
    'recommended_date',
  ]);

  return rawList
    .filter(
      (item): item is Record<string, unknown> =>
        Boolean(item && typeof item === 'object' && typeof item.title === 'string')
    )
    .slice(0, 8)
    .map((item, idx) => {
      const date =
        typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date.trim())
          ? item.date.trim()
          : defaultDate;
      const endDate =
        typeof item.endDate === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(item.endDate.trim()) &&
        item.endDate.trim() !== date
          ? item.endDate.trim()
          : undefined;
      const rawKind = typeof item.kind === 'string' ? item.kind.trim() : '';
      const kind: GroundedSuggestionKind = validKinds.has(rawKind as GroundedSuggestionKind)
        ? (rawKind as GroundedSuggestionKind)
        : 'industry_event';

      const { location, locationAddress } = normalizePlaceAndAddress(
        item.location,
        item.locationAddress
      );

      return {
        id: `gnd-${now}-${idx}`,
        date,
        endDate,
        title: String(item.title).trim(),
        kind,
        advisory:
          typeof item.advisory === 'string' && item.advisory.trim()
            ? item.advisory.trim()
            : undefined,
        description:
          typeof item.description === 'string' && item.description.trim()
            ? item.description.trim()
            : '',
        location,
        locationAddress,
      };
    });
}

export async function executeGroundedDateDiscovery(
  ai: GoogleGenAI,
  input: GroundingDiscoveryInput
): Promise<AgentCommandResponse> {
  const endRangeDate = computeEndMonthLabel(input.selectedDate, input.rangeMonths);

  const locale = (input.viewerLocale || 'ko').toLowerCase();
  const isEn = locale.startsWith('en');
  const isJa = locale.startsWith('ja');

  const localeDirective = isEn
    ? '[Language Directive (STRICT): Write ALL natural-language JSON fields — replyText, suggestions[].title, suggestions[].advisory (Avoid / Consider / Best Option / Info), suggestions[].description, and suggestedPrompts — strictly in fluent, professional English. Never respond in Korean except for official proper nouns or street addresses.]'
    : isJa
    ? '[Language Directive (STRICT): Write ALL natural-language JSON fields — replyText, suggestions[].title, suggestions[].advisory (回避推奨 / 連携検討 / 最適候補 / 参考), suggestions[].description, and suggestedPrompts — strictly in natural, polite Japanese. Never respond in Korean except for official proper nouns or street addresses.]'
    : '[Language Directive (STRICT): 모든 자연어 JSON 필드(replyText, suggestions[].title, advisory, description, suggestedPrompts)를 간결하고 품격 있는 한국어로 작성하십시오.]';

  const effectiveTopic =
    input.topic.trim() ||
    (input.activeProjectName
      ? isEn
        ? `Major public holidays and relevant industry events for ${input.activeProjectName}${input.activeProjectClient ? ` (${input.activeProjectClient})` : ''}`
        : isJa
        ? `${input.activeProjectName}${input.activeProjectClient ? ` (${input.activeProjectClient})` : ''} に関連する主な祝日・業界イベント`
        : `${input.activeProjectName}${input.activeProjectClient ? ` (${input.activeProjectClient})` : ''} 관련 주요 행사 및 공휴일`
      : isEn
      ? 'South Korean public holidays and major industry conferences/exhibitions relevant to corporate event planning'
      : isJa
      ? '法人イベント・セミナー企画向けの韓国の祝日および主要業界カンファレンス・展示会'
      : '기업 비즈니스 행사·세미나 기획 시 참고할 대한민국 공휴일 및 주요 산업 박람회·컨퍼런스');

  const allDayLabel = isEn ? 'All day' : isJa ? '終日' : '종일';
  const existingSummary = input.existingEvents.slice(0, 25).map((e) => ({
    date: e.date,
    time: e.isAllDay ? allDayLabel : `${e.startTime}-${e.endTime}`,
    title: e.title,
  }));

  const userPrompt = [
    localeDirective,
    `[Search Range]: ${input.selectedDate} ~ ${endRangeDate} (Year: ${input.currentYear})`,
    input.activeProjectName
      ? `[Active Project]: ${input.activeProjectName}${input.activeProjectClient ? ` · Client/Partner: ${input.activeProjectClient}` : ''}`
      : '',
    `[Existing Calendar Events]: ${JSON.stringify(existingSummary)}`,
    `[Topic / User Request]: ${effectiveTopic}`,
    '',
    isEn
      ? 'Use Google Search to verify public holidays and relevant industry events within the range, propose conflict-free recommended dates, and return ONLY the specified JSON object in English.'
      : isJa
      ? 'Google検索で期間内の祝日と関連する業界主要イベントを確認し、既存予定や祝日と重ならない推奨開催候補日を含めて指定のJSONオブジェクトのみを日本語で返してください。'
      : '위 기간에 해당하는 대한민국 공휴일(대체공휴일 포함)과 주제 연관 업계 주요 행사(컨퍼런스·박람회·학술일정 등)를 Google 검색으로 확인하고, 기존 일정 및 공휴일과 겹치지 않는 추천 개최 후보일까지 포함하여 지정된 JSON 형식으로 응답해 주십시오.',
  ]
    .filter(Boolean)
    .join('\n');

  const response = await ai.models.generateContent({
    model: input.modelId || 'gemini-flash-latest',
    contents: userPrompt,
    config: {
      systemInstruction: GROUNDING_DATE_SYSTEM_INSTRUCTION,
      tools: [{ googleSearch: {} }],
    },
  });

  const rawText = response.text?.trim() || '';
  if (!rawText) {
    throw new Error('Google 검색 기반 일정 탐색 결과를 가져오지 못했습니다.');
  }

  // Google Search Grounding 출처 URL 추출
  const groundingMetadata = response.candidates?.[0]?.groundingMetadata;
  const rawChunks = groundingMetadata?.groundingChunks || [];
  const groundingSources: GroundingWebSource[] = [];
  const seenUris = new Set<string>();

  for (const chunk of rawChunks) {
    const uri = chunk.web?.uri?.trim();
    if (!uri || !/^https?:\/\//i.test(uri) || seenUris.has(uri)) continue;
    seenUris.add(uri);
    groundingSources.push({
      uri,
      title: chunk.web?.title?.trim() || extractDomainTitle(uri),
    });
    if (groundingSources.length >= 6) break;
  }

  const searchQueries = Array.isArray(groundingMetadata?.webSearchQueries)
    ? groundingMetadata.webSearchQueries
        .filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
        .slice(0, 4)
    : [];

  const parsed = extractJsonBlock(rawText);
  if (!parsed) {
    return {
      success: true,
      actionType: 'SUGGEST_DATES',
      replyText: rawText,
      targetDate: input.selectedDate,
      groundedSuggestions: [],
      groundingSources,
      searchQueries,
      suggestedPrompts: [],
    };
  }

  const groundedSuggestions = normalizeSuggestions(parsed.suggestions, input.selectedDate);
  const firstRecommended = groundedSuggestions.find((s) => s.kind === 'recommended_date');

  const targetDate =
    typeof parsed.targetDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.targetDate)
      ? parsed.targetDate
      : firstRecommended?.date || groundedSuggestions[0]?.date || input.selectedDate;

  const suggestedPrompts = Array.isArray(parsed.suggestedPrompts)
    ? parsed.suggestedPrompts
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .slice(0, 3)
    : [];

  return {
    success: true,
    actionType: 'SUGGEST_DATES',
    replyText:
      typeof parsed.replyText === 'string' && parsed.replyText.trim()
        ? parsed.replyText.trim()
        : '',
    targetDate,
    thoughtTrace: null,
    groundedSuggestions,
    groundingSources,
    searchQueries,
    suggestedPrompts,
  };
}
