import { useCallback } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import { CalendarEventItem, ChecklistItem } from '../types';
import {
  parseOccurrenceIdentity,
  resolveMasterEventId,
} from '../shared/recurrenceUtils';
import { areEventsSnapshotsEqual } from '../utils/eventHistoryDiff';
import { RecordEventHistoryMeta } from './useEventHistory';

interface UseCalendarChecklistActionsOptions {
  eventsRef: MutableRefObject<CalendarEventItem[]>;
  setEvents: Dispatch<SetStateAction<CalendarEventItem[]>>;
  selectedEvent: CalendarEventItem | null;
  setSelectedEvent: Dispatch<SetStateAction<CalendarEventItem | null>>;
  recordEventsTransition: (
    meta: RecordEventHistoryMeta,
    beforeList: CalendarEventItem[],
    afterList: CalendarEventItem[]
  ) => boolean;
  lt: (ko: string, en: string, ja: string) => string;
}

export function useCalendarChecklistActions({
  eventsRef,
  setEvents,
  selectedEvent,
  setSelectedEvent,
  recordEventsTransition,
  lt,
}: UseCalendarChecklistActionsOptions) {
  const applyChecklistMutation = useCallback(
    (
      eventId: string,
      masterId: string,
      prevSnapshot: CalendarEventItem[],
      nextEvents: CalendarEventItem[],
      updater: (ev: CalendarEventItem) => CalendarEventItem,
      meta: RecordEventHistoryMeta
    ) => {
      eventsRef.current = nextEvents;
      setEvents(nextEvents);
      setSelectedEvent((prev) =>
        prev && (prev.id === eventId || resolveMasterEventId(prev.id) === masterId)
          ? updater(prev)
          : prev
      );
      recordEventsTransition(meta, prevSnapshot, nextEvents);
    },
    [eventsRef, recordEventsTransition, setEvents, setSelectedEvent]
  );

  const handleToggleComplete = useCallback(
    (eventId: string) => {
      const prevSnapshot = eventsRef.current;
      const { masterId, occurrenceDate } = parseOccurrenceIdentity(eventId);
      const master = prevSnapshot.find((e) => e.id === masterId);
      if (!master) return;

      if (master.recurrence) {
        const occDate =
          occurrenceDate ||
          (selectedEvent && resolveMasterEventId(selectedEvent.id) === masterId
            ? selectedEvent.occurrenceDate || selectedEvent.date
            : null) ||
          master.date;

        const completedSet = new Set(
          master.completedDates || (master.isCompleted ? [master.date] : [])
        );
        const nextCompleted = !completedSet.has(occDate);
        if (nextCompleted) {
          completedSet.add(occDate);
        } else {
          completedSet.delete(occDate);
        }
        const nextCompletedDates = Array.from(completedSet);

        const nextEvents = prevSnapshot.map((e) =>
          e.id === masterId
            ? {
                ...e,
                isCompleted: occDate === e.date ? nextCompleted : e.isCompleted,
                completedDates: nextCompletedDates.length > 0 ? nextCompletedDates : undefined,
              }
            : e
        );
        eventsRef.current = nextEvents;
        setEvents(nextEvents);
        setSelectedEvent((prev) => {
          if (!prev) return prev;
          const prevMasterId = resolveMasterEventId(prev.id);
          const prevOccDate = prev.occurrenceDate || prev.date;
          if (prev.id === eventId || (prevMasterId === masterId && prevOccDate === occDate)) {
            return {
              ...prev,
              isCompleted: nextCompleted,
              completedDates: nextCompletedDates.length > 0 ? nextCompletedDates : undefined,
            };
          }
          return prev;
        });

        recordEventsTransition(
          {
            kind: 'complete',
            label: lt(
              `'${master.title}' 완료 상태 변경`,
              `Updated completion of '${master.title}'`,
              `'${master.title}' の完了状態を変更`
            ),
            detail: `${occDate.slice(5)} ${
              nextCompleted ? lt('완료 처리', 'Completed', '完了') : lt('미완료 전환', 'Reopened', '未完了')
            }`,
            targetEventId: masterId,
            targetEventTitle: master.title,
            focusDate: occDate,
          },
          prevSnapshot,
          nextEvents
        );
        return;
      }

      const nextDone = !master.isCompleted;
      const nextEvents = prevSnapshot.map((e) =>
        e.id === masterId ? { ...e, isCompleted: nextDone } : e
      );
      eventsRef.current = nextEvents;
      setEvents(nextEvents);
      setSelectedEvent((prev) =>
        prev && resolveMasterEventId(prev.id) === masterId
          ? { ...prev, isCompleted: nextDone }
          : prev
      );

      recordEventsTransition(
        {
          kind: 'complete',
          label: lt(
            `'${master.title}' 완료 상태 변경`,
            `Updated completion of '${master.title}'`,
            `'${master.title}' の完了状態を変更`
          ),
          detail: nextDone
            ? lt('완료 처리', 'Marked completed', '完了処理')
            : lt('미완료로 전환', 'Marked incomplete', '未完了に変更'),
          targetEventId: masterId,
          targetEventTitle: master.title,
          focusDate: master.date,
        },
        prevSnapshot,
        nextEvents
      );
    },
    [eventsRef, lt, recordEventsTransition, selectedEvent, setEvents, setSelectedEvent]
  );

  const handleToggleChecklistItem = useCallback(
    (eventId: string, itemId: string) => {
      const prevSnapshot = eventsRef.current;
      const masterId = resolveMasterEventId(eventId);
      const target = prevSnapshot.find((e) => e.id === masterId);
      if (!target) return;

      const toggledItem = (target.checklist || []).find((chk) => chk.id === itemId);
      if (!toggledItem) return;

      const updateChecklist = (e: CalendarEventItem): CalendarEventItem => ({
        ...e,
        checklist: (e.checklist || []).map((chk) =>
          chk.id === itemId ? { ...chk, done: !chk.done } : chk
        ),
      });

      const nextEvents = prevSnapshot.map((e) => (e.id === masterId ? updateChecklist(e) : e));
      applyChecklistMutation(eventId, masterId, prevSnapshot, nextEvents, updateChecklist, {
        kind: 'checklist',
        label: lt(
          `'${target.title}' 체크리스트 변경`,
          `Updated checklist on '${target.title}'`,
          `'${target.title}' のチェックリストを変更`
        ),
        detail: `'${toggledItem.text}' ${
          !toggledItem.done ? lt('완료', 'Done', '完了') : lt('미완료', 'Pending', '未完了')
        }`,
        targetEventId: masterId,
        targetEventTitle: target.title,
        focusDate: target.date,
      });
    },
    [applyChecklistMutation, eventsRef, lt]
  );

  const handleAddChecklistItem = useCallback(
    (eventId: string, text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const prevSnapshot = eventsRef.current;
      const masterId = resolveMasterEventId(eventId);
      const target = prevSnapshot.find((e) => e.id === masterId);
      if (!target) return;

      const newItem: ChecklistItem = {
        id: `chk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        text: trimmed,
        done: false,
      };
      const appendChecklist = (e: CalendarEventItem): CalendarEventItem => ({
        ...e,
        checklist: [...(e.checklist || []), newItem],
      });

      const nextEvents = prevSnapshot.map((e) => (e.id === masterId ? appendChecklist(e) : e));
      applyChecklistMutation(eventId, masterId, prevSnapshot, nextEvents, appendChecklist, {
        kind: 'checklist',
        label: lt(
          `'${target.title}' 체크리스트 추가`,
          `Added checklist item on '${target.title}'`,
          `'${target.title}' にチェックリストを追加`
        ),
        detail: lt(`항목 '${trimmed}'`, `Item '${trimmed}'`, `項目 '${trimmed}'`),
        targetEventId: masterId,
        targetEventTitle: target.title,
        focusDate: target.date,
      });
    },
    [applyChecklistMutation, eventsRef, lt]
  );

  const handleUpdateChecklistItemText = useCallback(
    (eventId: string, itemId: string, text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const prevSnapshot = eventsRef.current;
      const masterId = resolveMasterEventId(eventId);
      const target = prevSnapshot.find((e) => e.id === masterId);
      if (!target) return;

      const editChecklist = (e: CalendarEventItem): CalendarEventItem => ({
        ...e,
        checklist: (e.checklist || []).map((chk) =>
          chk.id === itemId ? { ...chk, text: trimmed } : chk
        ),
      });

      const nextEvents = prevSnapshot.map((e) => (e.id === masterId ? editChecklist(e) : e));
      if (areEventsSnapshotsEqual(prevSnapshot, nextEvents)) return;
      applyChecklistMutation(eventId, masterId, prevSnapshot, nextEvents, editChecklist, {
        kind: 'checklist',
        label: lt(
          `'${target.title}' 체크리스트 수정`,
          `Edited checklist item on '${target.title}'`,
          `'${target.title}' のチェックリストを編集`
        ),
        detail: lt(`항목 '${trimmed}'`, `Item '${trimmed}'`, `項目 '${trimmed}'`),
        targetEventId: masterId,
        targetEventTitle: target.title,
        focusDate: target.date,
      });
    },
    [applyChecklistMutation, eventsRef, lt]
  );

  const handleDeleteChecklistItem = useCallback(
    (eventId: string, itemId: string) => {
      const prevSnapshot = eventsRef.current;
      const masterId = resolveMasterEventId(eventId);
      const target = prevSnapshot.find((e) => e.id === masterId);
      if (!target) return;
      const removedItem = (target.checklist || []).find((chk) => chk.id === itemId);
      if (!removedItem) return;

      const removeChecklist = (e: CalendarEventItem): CalendarEventItem => {
        const next = (e.checklist || []).filter((chk) => chk.id !== itemId);
        return { ...e, checklist: next.length > 0 ? next : undefined };
      };

      const nextEvents = prevSnapshot.map((e) => (e.id === masterId ? removeChecklist(e) : e));
      applyChecklistMutation(eventId, masterId, prevSnapshot, nextEvents, removeChecklist, {
        kind: 'checklist',
        label: lt(
          `'${target.title}' 체크리스트 삭제`,
          `Removed checklist item on '${target.title}'`,
          `'${target.title}' のチェックリストを削除`
        ),
        detail: lt(
          `항목 '${removedItem.text}' 제거`,
          `Removed '${removedItem.text}'`,
          `項目 '${removedItem.text}' を削除`
        ),
        targetEventId: masterId,
        targetEventTitle: target.title,
        focusDate: target.date,
      });
    },
    [applyChecklistMutation, eventsRef, lt]
  );

  return {
    handleToggleComplete,
    handleToggleChecklistItem,
    handleAddChecklistItem,
    handleUpdateChecklistItemText,
    handleDeleteChecklistItem,
  };
}
