import React, { useState } from 'react';
import { Trash2, UserPlus, X } from 'lucide-react';
import { useLocaleText } from '../../i18n/useLocaleText';

interface GuestExitModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDiscardAndExit: () => void;
  onCreateAccountFromGuest: (migrateGuestData: boolean) => void;
}

export const GuestExitModal: React.FC<GuestExitModalProps> = ({
  isOpen,
  onClose,
  onDiscardAndExit,
  onCreateAccountFromGuest,
}) => {
  const { lt } = useLocaleText();
  const [migrateGuestData, setMigrateGuestData] = useState(false);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guest-exit-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-strong)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
          <h2 id="guest-exit-modal-title" className="text-sm font-semibold text-[var(--text-primary)]">
            {lt('게스트 모드 종료', 'Exit Guest Mode', 'ゲストモードを終了')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={lt('닫기', 'Close', '閉じる')}
            className="min-h-8 min-w-8 sm:h-7 sm:w-7 rounded-lg inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4">
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            {lt(
              '게스트 모드의 샘플 및 테스트 데이터는 현재 탭 세션에만 임시 저장됩니다. 나가기 전에 로컬 계정을 만들거나 데이터를 폐기할지 선택해 주세요.',
              'Guest mode sample and test data are stored temporarily in this tab session only. Choose whether to create a local account or discard guest data before exiting.',
              'ゲストモードのサンプル・テストデータはこのタブのセッションにのみ一時保存されます。終了前にローカルアカウントを作成するかデータを破棄するか選択してください。'
            )}
          </p>

          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={migrateGuestData}
              onChange={(e) => setMigrateGuestData(e.target.checked)}
              className="mt-0.5 rounded border-[var(--border-strong)] bg-[var(--bg-canvas)] accent-[var(--text-primary)] cursor-pointer"
            />
            <div className="space-y-0.5">
              <span className="block text-xs font-medium text-[var(--text-primary)]">
                {lt(
                  '현재 게스트 일정·프로젝트를 새 계정으로 가져오기',
                  'Bring my current guest items into the new account',
                  '現在のゲスト予定・プロジェクトを新アカウントへ引き継ぐ'
                )}
              </span>
              <span className="block text-[11px] text-[var(--text-muted)]">
                {lt(
                  '체크하지 않으면 샘플 없는 깨끗한 빈 워크스페이스로 시작합니다.',
                  'Leave unchecked to start with a clean empty workspace.',
                  'チェックを外すと、サンプルのない空のワークスペースで開始します。'
                )}
              </span>
            </div>
          </label>
        </div>

        <div className="px-5 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:pb-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2">
          <button
            type="button"
            onClick={onDiscardAndExit}
            className="h-9 px-3.5 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-xs font-medium text-rose-300 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" />
            <span>{lt('데이터 폐기 후 나가기', 'Discard & Exit', 'データを破棄して終了')}</span>
          </button>

          <div className="flex items-center gap-2 justify-end">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-hover)] hover:bg-[var(--bg-active)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
            >
              {lt('계속 둘러보기', 'Stay', '続ける')}
            </button>
            <button
              type="button"
              onClick={() => onCreateAccountFromGuest(migrateGuestData)}
              className="h-9 px-4 rounded-lg bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-opacity cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5 shrink-0" />
              <span>{lt('로컬 계정 만들기', 'Create Account', 'アカウント作成')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
