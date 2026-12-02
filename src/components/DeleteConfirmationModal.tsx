import React, { useEffect } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import { useLocaleText } from '../i18n/useLocaleText';

interface DeleteConfirmationModalProps {
  isOpen: boolean;
  title: string;
  itemName: string;
  itemType?: '일정' | '프로젝트';
  isRecurringSeries?: boolean;
  occurrenceDateLabel?: string;
  onConfirmSingleOccurrence?: () => void;
  onConfirm: () => void;
  onClose: () => void;
}

export const DeleteConfirmationModal: React.FC<DeleteConfirmationModalProps> = ({
  isOpen,
  title,
  itemName,
  itemType = '일정',
  isRecurringSeries = false,
  occurrenceDateLabel,
  onConfirmSingleOccurrence,
  onConfirm,
  onClose,
}) => {
  const { lt } = useLocaleText();

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const localizedItemType =
    itemType === '프로젝트'
      ? lt('프로젝트', 'project', 'プロジェクト')
      : lt('일정', 'event', '予定');

  const resolvedTitle =
    title ||
    (itemType === '프로젝트'
      ? lt('프로젝트 삭제 확인', 'Confirm Project Deletion', 'プロジェクト削除の確認')
      : lt('일정 삭제 확인', 'Confirm Event Deletion', '予定削除の確認'));

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs select-none"
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="luxury-glass-border relative w-full max-w-md bg-gradient-to-b from-[#181c27]/96 via-[#11141d]/96 to-[#0c0e15]/98 backdrop-blur-xl border border-white/[0.08] rounded-2xl p-5 shadow-[0_28px_72px_-16px_rgba(0,0,0,0.85)] text-neutral-200 space-y-4"
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
          <div className="flex items-center gap-2 text-rose-400 font-semibold text-sm">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{resolvedTitle}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lt('닫기', 'Close', '閉じる')}
            className="h-7 w-7 rounded-lg flex items-center justify-center text-neutral-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="space-y-2.5 text-sm text-neutral-300">
          <p>
            {lt(
              ``,
              `Delete `,
              ``
            )}
            <span className="font-semibold text-white">&apos;{itemName}&apos;</span>{' '}
            {lt(
              `${localizedItemType}을(를) 삭제하시겠습니까?`,
              `${localizedItemType}?`,
              `${localizedItemType}を削除しますか？`
            )}
          </p>
          <p className="text-xs text-neutral-400 leading-relaxed">
            {itemType === '프로젝트'
              ? lt(
                  '프로젝트에 연결된 일정은 삭제되지 않으며 일반 일정으로 전환됩니다.',
                  'Events linked to this project will not be deleted and will become standalone events.',
                  'プロジェクトに紐づく予定は削除されず、通常の予定へ移行されます。'
                )
              : isRecurringSeries && onConfirmSingleOccurrence
              ? lt(
                  `${occurrenceDateLabel ? `${occurrenceDateLabel} 회차만` : '선택한 회차만'} 제외하거나 전체 반복 시리즈를 일괄 삭제할 수 있습니다. 하단 알림에서 즉시 실행 취소 가능합니다.`,
                  `You can remove only ${occurrenceDateLabel || 'this occurrence'} or delete the entire recurring series. You can immediately undo from the bottom toast.`,
                  `${occurrenceDateLabel ? `${occurrenceDateLabel} の回のみ` : '選択した回のみ'}除外するか、繰り返しシリーズ全体を削除できます。下部の通知からすぐ元に戻せます。`
                )
              : lt(
                  '삭제 후 하단 알림에서 즉시 실행 취소할 수 있습니다.',
                  'You can immediately undo this deletion from the bottom notification.',
                  '削除後、下部の通知からすぐ元に戻すことができます。'
                )}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-white/[0.08]">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-neutral-300 hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {lt('취소', 'Cancel', 'キャンセル')}
          </button>
          {isRecurringSeries && onConfirmSingleOccurrence && (
            <button
              type="button"
              onClick={() => {
                onConfirmSingleOccurrence();
                onClose();
              }}
              className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-white/[0.09] hover:bg-white/[0.15] border border-white/[0.12] text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {lt('이 회차만 삭제', 'Only This Event', 'この回のみ削除')}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>
              {isRecurringSeries && onConfirmSingleOccurrence
                ? lt('전체 반복 삭제', 'Delete All Series', 'すべて削除')
                : lt('삭제 확인', 'Delete', '削除する')}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
