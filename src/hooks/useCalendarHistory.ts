import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import { CalendarEventItem } from '../types';
import {
  areEventsSnapshotsEqual,
  areSingleEventsEqual,
  cloneEventItem,
  cloneEventsList,
  describeEventFieldChanges,
  EventHistoryEntry,
} from '../utils/eventHistoryDiff';
import {
  EventHistoryContextValue,
  MAX_EVENT_HISTORY_STACK,
  RecordEventHistoryMeta,
} from './useEventHistory';

interface UseCalendarHistoryOptions {
  eventsRef: MutableRefObject<CalendarEventItem[]>;
  setEvents: Dispatch<SetStateAction<CalendarEventItem[]>>;
  syncSelectedEventFromList: (nextEvents: CalendarEventItem[]) => void;
  jumpToDate: (dateStr: string) => void;
  showToast: (msg: string, onUndo?: () => void) => void;
  lang: 'ko' | 'en' | 'ja';
  lt: (ko: string, en: string, ja: string) => string;
}

export function useCalendarHistory({
  eventsRef,
  setEvents,
  syncSelectedEventFromList,
  jumpToDate,
  showToast,
  lang,
  lt,
}: UseCalendarHistoryOptions) {
  const [historyStacks, setHistoryStacks] = useState<{
    past: EventHistoryEntry[];
    future: EventHistoryEntry[];
  }>({
    past: [],
    future: [],
  });
  const historyStacksRef = useRef(historyStacks);
  historyStacksRef.current = historyStacks;

  useEffect(() => {
    return () => {
      historyStacksRef.current = { past: [], future: [] };
    };
  }, []);

  const recordEventsTransition = useCallback(
    (
      meta: RecordEventHistoryMeta,
      beforeList: CalendarEventItem[],
      afterList: CalendarEventItem[]
    ): boolean => {
      if (areEventsSnapshotsEqual(beforeList, afterList)) return false;
      const entry: EventHistoryEntry = {
        id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        kind: meta.kind,
        label: meta.label,
        detail: meta.detail,
        targetEventId: meta.targetEventId,
        targetEventTitle: meta.targetEventTitle,
        focusDate: meta.focusDate,
        beforeEvents: cloneEventsList(beforeList),
        afterEvents: cloneEventsList(afterList),
      };
      const nextPast = [...historyStacksRef.current.past, entry].slice(-MAX_EVENT_HISTORY_STACK);
      const nextStacks = { past: nextPast, future: [] };
      historyStacksRef.current = nextStacks;
      setHistoryStacks(nextStacks);
      return true;
    },
    []
  );

  const undoStep = useCallback((): boolean => {
    const currentPast = historyStacksRef.current.past;
    if (currentPast.length === 0) return false;
    const entry = currentPast[currentPast.length - 1];
    const restoredEvents = cloneEventsList(entry.beforeEvents);
    const nextStacks = {
      past: currentPast.slice(0, -1),
      future: [...historyStacksRef.current.future, entry].slice(-MAX_EVENT_HISTORY_STACK),
    };
    historyStacksRef.current = nextStacks;
    setHistoryStacks(nextStacks);
    eventsRef.current = restoredEvents;
    setEvents(restoredEvents);
    syncSelectedEventFromList(restoredEvents);
    if (entry.focusDate) {
      jumpToDate(entry.focusDate);
    }
    showToast(lt(`되돌림 · ${entry.label}`, `Undid · ${entry.label}`, `元に戻しました · ${entry.label}`));
    return true;
  }, [eventsRef, jumpToDate, lt, setEvents, showToast, syncSelectedEventFromList]);

  const undoStepRef = useRef(undoStep);
  undoStepRef.current = undoStep;

  const redoStep = useCallback((): boolean => {
    const currentFuture = historyStacksRef.current.future;
    if (currentFuture.length === 0) return false;
    const entry = currentFuture[currentFuture.length - 1];
    const reappliedEvents = cloneEventsList(entry.afterEvents);
    const nextStacks = {
      past: [...historyStacksRef.current.past, entry].slice(-MAX_EVENT_HISTORY_STACK),
      future: currentFuture.slice(0, -1),
    };
    historyStacksRef.current = nextStacks;
    setHistoryStacks(nextStacks);
    eventsRef.current = reappliedEvents;
    setEvents(reappliedEvents);
    syncSelectedEventFromList(reappliedEvents);
    if (entry.focusDate) {
      jumpToDate(entry.focusDate);
    }
    showToast(lt(`다시 실행 · ${entry.label}`, `Redid · ${entry.label}`, `やり直しました · ${entry.label}`));
    return true;
  }, [eventsRef, jumpToDate, lt, setEvents, showToast, syncSelectedEventFromList]);

  const revertToEntry = useCallback(
    (entryId: string): boolean => {
      const currentPast = historyStacksRef.current.past;
      const targetIdx = currentPast.findIndex((e) => e.id === entryId);
      if (targetIdx === -1) return false;
      if (targetIdx === currentPast.length - 1) {
        return undoStep();
      }
      const targetEntry = currentPast[targetIdx];
      const rolledBackCount = currentPast.length - targetIdx;
      const rolledBackForFuture = currentPast.slice(targetIdx).reverse();
      const restoredEvents = cloneEventsList(targetEntry.beforeEvents);
      const nextStacks = {
        past: currentPast.slice(0, targetIdx),
        future: [...historyStacksRef.current.future, ...rolledBackForFuture].slice(
          -MAX_EVENT_HISTORY_STACK
        ),
      };
      historyStacksRef.current = nextStacks;
      setHistoryStacks(nextStacks);
      eventsRef.current = restoredEvents;
      setEvents(restoredEvents);
      syncSelectedEventFromList(restoredEvents);
      if (targetEntry.focusDate) {
        jumpToDate(targetEntry.focusDate);
      }
      showToast(
        lt(
          `${rolledBackCount}단계 이전 상태로 복원했습니다 · ${targetEntry.label}`,
          `Reverted ${rolledBackCount} steps · ${targetEntry.label}`,
          `${rolledBackCount}ステップ前の状態に復元しました · ${targetEntry.label}`
        )
      );
      return true;
    },
    [eventsRef, jumpToDate, lt, setEvents, showToast, syncSelectedEventFromList, undoStep]
  );

  const restoreEventSnapshot = useCallback(
    (entryId: string, targetMasterId: string): boolean => {
      const entry = historyStacksRef.current.past.find((e) => e.id === entryId);
      if (!entry) return false;
      const beforeTarget = entry.beforeEvents.find((e) => e.id === targetMasterId);
      if (!beforeTarget) return false;

      const prevSnapshot = eventsRef.current;
      const currentTarget = prevSnapshot.find((e) => e.id === targetMasterId);
      if (currentTarget && areSingleEventsEqual(currentTarget, beforeTarget)) {
        showToast(
          lt(
            '이미 선택한 시점과 동일한 상태입니다.',
            'Already matches the selected snapshot.',
            'すでに選択した時点と同じ状態です。'
          )
        );
        return false;
      }

      const restoredClone = cloneEventItem(beforeTarget);
      const nextEvents = currentTarget
        ? prevSnapshot.map((e) => (e.id === targetMasterId ? restoredClone : e))
        : [restoredClone, ...prevSnapshot];
      const diffSummary = currentTarget
        ? describeEventFieldChanges(currentTarget, restoredClone, lang)
        : lt('삭제된 일정 복원', 'Restored deleted event', '削除された予定を復元');

      eventsRef.current = nextEvents;
      setEvents(nextEvents);
      syncSelectedEventFromList(nextEvents);
      recordEventsTransition(
        {
          kind: 'restore',
          label: lt(
            `'${restoredClone.title}' 이전 상태 복원`,
            `Restore '${restoredClone.title}'`,
            `'${restoredClone.title}' の以前の状態を復元`
          ),
          detail: diffSummary,
          targetEventId: targetMasterId,
          targetEventTitle: restoredClone.title,
          focusDate: restoredClone.date,
        },
        prevSnapshot,
        nextEvents
      );
      showToast(
        lt(
          `'${restoredClone.title}' 일정을 선택한 이전 상태로 복원했습니다.`,
          `Restored '${restoredClone.title}' to the selected snapshot.`,
          `'${restoredClone.title}' を選択した以前の状態に復元しました。`
        ),
        () => {
          undoStepRef.current();
        }
      );
      return true;
    },
    [eventsRef, lang, lt, recordEventsTransition, setEvents, showToast, syncSelectedEventFromList]
  );

  const getEntriesForEvent = useCallback(
    (targetMasterId: string): EventHistoryEntry[] => {
      if (!targetMasterId) return [];
      return historyStacks.past
        .filter((entry) => {
          if (entry.targetEventId === targetMasterId) return true;
          const b = entry.beforeEvents.find((e) => e.id === targetMasterId);
          const a = entry.afterEvents.find((e) => e.id === targetMasterId);
          if (!b && !a) return false;
          if (!b || !a) return true;
          return !areSingleEventsEqual(b, a);
        })
        .reverse();
    },
    [historyStacks.past]
  );

  const clearHistory = useCallback(() => {
    const emptyStacks = { past: [], future: [] };
    historyStacksRef.current = emptyStacks;
    setHistoryStacks(emptyStacks);
    showToast(
      lt(
        '일정 수정 히스토리를 비웠습니다.',
        'Cleared event edit history.',
        '予定の編集履歴を消去しました。'
      )
    );
  }, [lt, showToast]);

  const applyEventsWithHistory = useCallback(
    (
      computeNext:
        | CalendarEventItem[]
        | ((prev: CalendarEventItem[]) => CalendarEventItem[]),
      meta: RecordEventHistoryMeta
    ): boolean => {
      const prevSnapshot = eventsRef.current;
      const nextEvents =
        typeof computeNext === 'function' ? computeNext(prevSnapshot) : computeNext;
      if (areEventsSnapshotsEqual(prevSnapshot, nextEvents)) return false;
      eventsRef.current = nextEvents;
      setEvents(nextEvents);
      syncSelectedEventFromList(nextEvents);
      recordEventsTransition(meta, prevSnapshot, nextEvents);
      return true;
    },
    [eventsRef, recordEventsTransition, setEvents, syncSelectedEventFromList]
  );

  const eventHistory = useMemo<EventHistoryContextValue>(
    () => ({
      past: historyStacks.past,
      future: historyStacks.future,
      canUndo: historyStacks.past.length > 0,
      canRedo: historyStacks.future.length > 0,
      undoStep,
      redoStep,
      revertToEntry,
      restoreEventSnapshot,
      getEntriesForEvent,
      clearHistory,
    }),
    [
      clearHistory,
      getEntriesForEvent,
      historyStacks.future,
      historyStacks.past,
      redoStep,
      restoreEventSnapshot,
      revertToEntry,
      undoStep,
    ]
  );

  const patchLatestHistoryAfterEvents = useCallback(
    (updater: (ev: CalendarEventItem) => CalendarEventItem) => {
      const currentPast = historyStacksRef.current.past;
      if (currentPast.length === 0) return;
      const top = currentPast[currentPast.length - 1];
      const updatedTop: EventHistoryEntry = {
        ...top,
        afterEvents: top.afterEvents.map(updater),
      };
      const nextStacks = {
        ...historyStacksRef.current,
        past: [...currentPast.slice(0, -1), updatedTop],
      };
      historyStacksRef.current = nextStacks;
      setHistoryStacks(nextStacks);
    },
    []
  );

  return {
    recordEventsTransition,
    applyEventsWithHistory,
    patchLatestHistoryAfterEvents,
    eventHistory,
    undoStepRef,
  };
}
