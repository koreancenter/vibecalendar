import React from 'react';
import { History, RotateCcw } from 'lucide-react';
import {
  describeEventFieldChanges,
  EventHistoryEntry,
  formatHistoryTimestamp,
} from '../../utils/eventHistoryDiff';
import { useLocaleText } from '../../i18n/useLocaleText';

interface EventDetailHistoryPanelProps {
  entries: EventHistoryEntry[];
  masterEventId: string;
  onRestoreSnapshot: (entryId: string, masterEventId: string) => void;
  onCollapse: () => void;
}

export const EventDetailHistoryPanel: React.FC<EventDetailHistoryPanelProps> = ({
  entries,
  masterEventId,
  onRestoreSnapshot,
  onCollapse,
}) => {
  const { lang, lt } = useLocaleText();

  return (
    <div className="mb-5 pb-4 border-b border-white/[0.07] select-none">
      <div className="pb-2 border-b border-white/[0.06] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs">
          <History className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
          <span className="font-medium text-neutral-100">
            {lt('수정 히스토리', 'Edit History', '編集履歴')}
          </span>
          {entries.length > 0 && (
            <>
              <span aria-hidden="true" className="text-neutral-600">
                ·
              </span>
              <span className="font-mono text-[11px] text-neutral-400 tabular-nums">
                {lt(`${entries.length}건`, `${entries.length}`, `${entries.length}件`)}
              </span>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={onCollapse}
          className="text-[11px] text-neutral-500 hover:text-neutral-200 transition-colors cursor-pointer"
        >
          {lt('접기', 'Collapse', '折りたたむ')}
        </button>
      </div>

      {entries.length === 0 ? (
        <div className="px-3.5 py-4 text-center text-xs text-neutral-500">
          {lt(
            '현재 세션에서 기록된 변경 내역이 없습니다',
            'No changes recorded in the current session',
            '現在のセッションで記録された変更はありません'
          )}
        </div>
      ) : (
        <div className="max-h-48 overflow-y-auto p-1.5 space-y-0.5">
          {entries.map((entry) => {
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
                    onClick={() => onRestoreSnapshot(entry.id, masterEventId)}
                    className="h-7 px-2 rounded-md bg-white/[0.05] hover:bg-white/[0.12] border border-white/[0.08] text-[11px] text-neutral-200 hover:text-white inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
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
  );
};
