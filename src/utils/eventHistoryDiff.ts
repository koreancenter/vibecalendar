import { CalendarEventItem } from '../types';
import { pickLocaleText } from '../i18n/useLocaleText';
import { formatLocalizedEventCategory } from './eventLocalization';

export type EventHistoryActionKind =
  | 'create'
  | 'update'
  | 'move'
  | 'complete'
  | 'checklist'
  | 'delete'
  | 'ai'
  | 'rebalance'
  | 'import'
  | 'restore';

export interface EventHistoryEntry {
  id: string;
  timestamp: string;
  kind: EventHistoryActionKind;
  label: string;
  detail?: string;
  targetEventId?: string;
  targetEventTitle?: string;
  focusDate?: string;
  beforeEvents: CalendarEventItem[];
  afterEvents: CalendarEventItem[];
}

export function cloneEventItem(ev: CalendarEventItem): CalendarEventItem {
  return {
    ...ev,
    checklist: ev.checklist ? ev.checklist.map((item) => ({ ...item })) : undefined,
    recurrence: ev.recurrence ? { ...ev.recurrence } : undefined,
    excludedDates: ev.excludedDates ? [...ev.excludedDates] : undefined,
    completedDates: ev.completedDates ? [...ev.completedDates] : undefined,
    reminderMinutes: ev.reminderMinutes ? [...ev.reminderMinutes] : undefined,
    externalSync: ev.externalSync ? { ...ev.externalSync } : undefined,
  };
}

export function cloneEventsList(list: CalendarEventItem[]): CalendarEventItem[] {
  return list.map(cloneEventItem);
}

function areStringArraysEqual(a?: string[], b?: string[]): boolean {
  const lenA = a?.length ?? 0;
  const lenB = b?.length ?? 0;
  if (lenA !== lenB) return false;
  if (!a || !b) return true;
  for (let i = 0; i < lenA; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function areReminderArraysEqual(a?: number[], b?: number[]): boolean {
  if (a === undefined && b === undefined) return true;
  if (a === undefined || b === undefined) return false;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function areChecklistsEqual(
  a?: CalendarEventItem['checklist'],
  b?: CalendarEventItem['checklist']
): boolean {
  const lenA = a?.length ?? 0;
  const lenB = b?.length ?? 0;
  if (lenA !== lenB) return false;
  if (!a || !b) return true;
  for (let i = 0; i < lenA; i += 1) {
    if (a[i].id !== b[i].id || a[i].text !== b[i].text || a[i].done !== b[i].done) {
      return false;
    }
  }
  return true;
}

function areExternalSyncEqual(
  a?: CalendarEventItem['externalSync'],
  b?: CalendarEventItem['externalSync']
): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return (
    a.accountId === b.accountId &&
    a.calendarId === b.calendarId &&
    a.provider === b.provider &&
    a.remoteUid === b.remoteUid &&
    a.remoteIcalUid === b.remoteIcalUid &&
    a.remoteEtag === b.remoteEtag &&
    a.remoteHref === b.remoteHref &&
    a.syncMode === b.syncMode &&
    Boolean(a.readOnly) === Boolean(b.readOnly) &&
    Boolean(a.isMasked) === Boolean(b.isMasked) &&
    a.baseSnapshotHash === b.baseSnapshotHash
  );
}

export function areSingleEventsEqual(a: CalendarEventItem, b: CalendarEventItem): boolean {
  return (
    a.id === b.id &&
    a.title === b.title &&
    a.date === b.date &&
    a.endDate === b.endDate &&
    a.startTime === b.startTime &&
    a.endTime === b.endTime &&
    a.timeZone === b.timeZone &&
    a.isAllDay === b.isAllDay &&
    a.category === b.category &&
    a.projectId === b.projectId &&
    a.location === b.location &&
    a.locationAddress === b.locationAddress &&
    a.locationLat === b.locationLat &&
    a.locationLng === b.locationLng &&
    a.locationPhone === b.locationPhone &&
    a.locationMobilePhone === b.locationMobilePhone &&
    a.content === b.content &&
    Boolean(a.isCompleted) === Boolean(b.isCompleted) &&
    a.recurrence?.frequency === b.recurrence?.frequency &&
    a.recurrence?.until === b.recurrence?.until &&
    a.recurrence?.count === b.recurrence?.count &&
    areStringArraysEqual(a.excludedDates, b.excludedDates) &&
    areStringArraysEqual(a.completedDates, b.completedDates) &&
    areReminderArraysEqual(a.reminderMinutes, b.reminderMinutes) &&
    areChecklistsEqual(a.checklist, b.checklist) &&
    areExternalSyncEqual(a.externalSync, b.externalSync)
  );
}

export function areEventsSnapshotsEqual(
  a: CalendarEventItem[],
  b: CalendarEventItem[]
): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (!areSingleEventsEqual(a[i], b[i])) return false;
  }
  return true;
}

function formatSlotShort(ev: CalendarEventItem, locale?: string): string {
  const shortDate = ev.date.length >= 10 ? ev.date.slice(5) : ev.date;
  const endSuffix =
    ev.endDate && ev.endDate > ev.date ? `~${ev.endDate.slice(5)}` : '';
  if (ev.isAllDay) {
    return `${shortDate}${endSuffix} ${pickLocaleText('종일', 'All Day', '終日', locale)}`;
  }
  return `${shortDate}${endSuffix} ${ev.startTime}~${ev.endTime}`;
}

export function describeEventFieldChanges(
  before: CalendarEventItem,
  after: CalendarEventItem,
  locale?: string
): string {
  const p = (ko: string, en: string, ja: string) => pickLocaleText(ko, en, ja, locale);
  const diffs: string[] = [];

  if (before.title !== after.title) {
    diffs.push(
      p(
        `제목 '${before.title}' → '${after.title}'`,
        `Title '${before.title}' → '${after.title}'`,
        `タイトル '${before.title}' → '${after.title}'`
      )
    );
  }

  if (
    before.date !== after.date ||
    before.endDate !== after.endDate ||
    before.startTime !== after.startTime ||
    before.endTime !== after.endTime ||
    before.isAllDay !== after.isAllDay
  ) {
    diffs.push(`${formatSlotShort(before, locale)} → ${formatSlotShort(after, locale)}`);
  }

  if (before.category !== after.category) {
    const bCat = formatLocalizedEventCategory(before.category, locale);
    const aCat = formatLocalizedEventCategory(after.category, locale);
    diffs.push(
      p(`분류 ${bCat} → ${aCat}`, `Category ${bCat} → ${aCat}`, `カテゴリー ${bCat} → ${aCat}`)
    );
  }

  if (before.projectId !== after.projectId) {
    diffs.push(
      after.projectId
        ? p('소속 프로젝트 변경', 'Project changed', 'プロジェクト変更')
        : p('프로젝트 연결 해제', 'Project unlinked', 'プロジェクト解除')
    );
  }

  if (before.timeZone !== after.timeZone) {
    const defLabel = p('기본', 'Default', 'デフォルト');
    diffs.push(
      p(
        `시간대 ${before.timeZone || defLabel} → ${after.timeZone || defLabel}`,
        `Zone ${before.timeZone || defLabel} → ${after.timeZone || defLabel}`,
        `時間帯 ${before.timeZone || defLabel} → ${after.timeZone || defLabel}`
      )
    );
  }

  if (
    before.location !== after.location ||
    before.locationAddress !== after.locationAddress ||
    before.locationLat !== after.locationLat ||
    before.locationLng !== after.locationLng
  ) {
    diffs.push(
      after.location
        ? p(`장소 '${after.location}'`, `Location '${after.location}'`, `場所 '${after.location}'`)
        : after.locationAddress
        ? p('상세 주소 수정', 'Address updated', '住所を更新')
        : p('장소 정보 비움', 'Location cleared', '場所を削除')
    );
  }

  if (
    before.locationPhone !== after.locationPhone ||
    before.locationMobilePhone !== after.locationMobilePhone
  ) {
    diffs.push(p('장소 전화번호 수정', 'Venue phone updated', '連絡先を更新'));
  }

  if (before.content !== after.content) {
    diffs.push(
      after.content
        ? p('상세 메모 수정', 'Notes updated', 'メモを更新')
        : p('상세 메모 비움', 'Notes cleared', 'メモを削除')
    );
  }

  if (
    before.recurrence?.frequency !== after.recurrence?.frequency ||
    before.recurrence?.until !== after.recurrence?.until ||
    before.recurrence?.count !== after.recurrence?.count
  ) {
    diffs.push(
      after.recurrence
        ? p('반복 주기 설정', 'Recurrence updated', '繰り返し設定')
        : p('반복 해제', 'Recurrence removed', '繰り返し解除')
    );
  }

  if (
    Boolean(before.isCompleted) !== Boolean(after.isCompleted) ||
    !areStringArraysEqual(before.completedDates, after.completedDates)
  ) {
    diffs.push(
      after.isCompleted
        ? p('완료 처리', 'Marked completed', '完了処理')
        : p('완료 상태 변경', 'Completion toggled', '完了状態変更')
    );
  }

  if (!areChecklistsEqual(before.checklist, after.checklist)) {
    const beforeDone = (before.checklist || []).filter((c) => c.done).length;
    const afterDone = (after.checklist || []).filter((c) => c.done).length;
    const beforeTotal = (before.checklist || []).length;
    const afterTotal = (after.checklist || []).length;
    diffs.push(
      p(
        `체크리스트 ${beforeDone}/${beforeTotal} → ${afterDone}/${afterTotal}`,
        `Checklist ${beforeDone}/${beforeTotal} → ${afterDone}/${afterTotal}`,
        `チェックリスト ${beforeDone}/${beforeTotal} → ${afterDone}/${afterTotal}`
      )
    );
  }

  if (!areReminderArraysEqual(before.reminderMinutes, after.reminderMinutes)) {
    if (after.reminderMinutes === undefined) {
      diffs.push(p('알림 기본 설정 복원', 'Default alerts restored', 'デフォルト通知に復元'));
    } else if (after.reminderMinutes.length === 0) {
      diffs.push(p('개별 알림 해제', 'Custom alerts off', '個別通知オフ'));
    } else {
      const listStr = after.reminderMinutes
        .map((m) =>
          m === 0
            ? p('정각', 'On time', '定刻')
            : p(`${m}분 전`, `${m}m before`, `${m}分前`)
        )
        .join('·');
      diffs.push(
        p(`개별 알림 ${listStr}`, `Custom alerts ${listStr}`, `個別通知 ${listStr}`)
      );
    }
  }

  return diffs.slice(0, 2).join(' · ') || p('세부 항목 변경', 'Details updated', '詳細を更新');
}

export function formatHistoryTimestamp(isoString: string, locale?: string): string {
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return '';
  if (locale) {
    const tag = locale.startsWith('en') ? 'en-US' : locale.startsWith('ja') ? 'ja-JP' : 'ko-KR';
    return new Intl.DateTimeFormat(tag, {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(dt);
  }
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  const ss = String(dt.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}
