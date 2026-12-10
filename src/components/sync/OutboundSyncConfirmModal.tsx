import React from 'react';
import { AlertTriangle, ArrowUpRight, Loader2, Trash2, X } from 'lucide-react';
import { OutboundMutationPlanItem } from '../../services/sync/syncEngine';
import { HelpTooltip } from '../common/HelpTooltip';
import { useLocaleText } from '../../i18n/useLocaleText';

interface OutboundSyncConfirmModalProps {
  plan: OutboundMutationPlanItem[] | null;
  isExecuting: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

const PROVIDER_LABELS: Record<OutboundMutationPlanItem['provider'], string> = {
  google: 'Google Calendar',
  microsoft: 'Microsoft Outlook',
  caldav: 'CalDAV',
};

export const OutboundSyncConfirmModal: React.FC<OutboundSyncConfirmModalProps> = ({
  plan,
  isExecuting,
  onConfirm,
  onCancel,
}) => {
  const { lt } = useLocaleText();

  if (!plan || plan.length === 0) return null;

  const creates = plan.filter((i) => i.op === 'create');
  const updates = plan.filter((i) => i.op === 'update');
  const deletes = plan.filter((i) => i.op === 'delete');

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center bg-black/75 backdrop-blur-xs px-4"
      role="dialog"
      aria-modal="true"
      aria-label={lt('외부 클라우드 캘린더 변경 반영 확인', 'Confirm External Calendar Changes', '外部クラウドカレンダー変更の反映確認')}
      onClick={() => {
        if (!isExecuting) onCancel();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="luxury-glass-border luxury-popover-surface w-full max-w-lg rounded-xl backdrop-blur-xl shadow-[0_24px_64px_-12px_rgba(0,0,0,0.45)] border border-[var(--border-subtle)] overflow-hidden text-[var(--text-primary)] select-none"
      >
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
            <h3 className="text-sm font-semibold text-[var(--text-primary)] tracking-tight truncate">
              {lt('외부 클라우드 캘린더 변경 반영 확인', 'Confirm External Calendar Changes', '外部カレンダー変更の反映確認')}
            </h3>
            <HelpTooltip
              title={lt('아웃바운드 동기화 승인', 'Outbound Sync Approval', 'アウトバウンド同期の承認')}
              content={lt(
                '양방향 하이브리드 동기화 정책에 따라 로컬 볼트에서 변경된 일정을 Google, Microsoft, CalDAV 등 원격 클라우드로 안전하게 전송합니다.',
                'Safely pushes local vault changes to Google, Microsoft, or CalDAV according to your two-way hybrid sync policy.',
                '双方向ハイブリッド同期ポリシーに従い、ローカルボルトの変更をGoogle・Microsoft・CalDAVへ安全に送信します。'
              )}
              align="left"
              placement="bottom"
            />
          </div>
          <button
            type="button"
            disabled={isExecuting}
            onClick={onCancel}
            aria-label={lt('닫기', 'Close', '閉じる')}
            className="h-8 w-8 sm:h-7 sm:w-7 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            {lt(
              '양방향 하이브리드 동기화가 활성화된 외부 캘린더에 아래 로컬 볼트 변경사항을 반영합니다. 승인하기 전까지 원격 계정의 데이터는 변경되지 않습니다.',
              'The local vault changes below will be pushed to external calendars with two-way hybrid sync enabled. Remote account data remains unchanged until approved.',
              '双方向ハイブリッド同期が有効な外部カレンダーへ以下のローカル変更を反映します。承認するまでリモートデータは変更されません。'
            )}
          </p>

          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] tabular-nums">
            <span>{lt(`총 ${plan.length}건`, `Total ${plan.length}`, `合計 ${plan.length}件`)}</span>
            <span aria-hidden="true">·</span>
            <span>{lt(`신규 등록 ${creates.length}건`, `Create ${creates.length}`, `新規 ${creates.length}件`)}</span>
            <span aria-hidden="true">·</span>
            <span>{lt(`수정 ${updates.length}건`, `Update ${updates.length}`, `更新 ${updates.length}件`)}</span>
            <span aria-hidden="true">·</span>
            <span className={deletes.length > 0 ? 'text-rose-500' : ''}>
              {lt(`원격 삭제 ${deletes.length}건`, `Delete ${deletes.length}`, `リモート削除 ${deletes.length}件`)}
            </span>
          </div>

          <div className="max-h-60 overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] divide-y divide-[var(--border-subtle)]">
            {plan.map((item) => (
              <div
                key={item.id}
                className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] truncate">
                    <span>{PROVIDER_LABELS[item.provider]}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{item.calendarName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{item.eventDate}</span>
                  </div>
                  <div className="mt-0.5 text-[var(--text-primary)] font-medium truncate">
                    {item.eventTitle}
                  </div>
                </div>

                <span
                  className={`text-[11px] font-medium shrink-0 whitespace-nowrap flex items-center gap-1 ${
                    item.op === 'delete'
                      ? 'text-rose-500'
                      : item.op === 'create'
                      ? 'text-emerald-500'
                      : 'text-sky-500'
                  }`}
                >
                  {item.op === 'delete' ? (
                    <>
                      <Trash2 className="w-3 h-3" />
                      <span>{lt('원격 삭제', 'Delete Remote', 'リモート削除')}</span>
                    </>
                  ) : item.op === 'create' ? (
                    <>
                      <ArrowUpRight className="w-3 h-3" />
                      <span>{lt('신규 생성', 'Create New', '新規作成')}</span>
                    </>
                  ) : (
                    <span>{lt('일정 수정', 'Update Event', '予定更新')}</span>
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={isExecuting}
            onClick={onCancel}
            className="h-9 px-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            {lt('취소 (로컬만 유지)', 'Cancel (Keep Local)', 'キャンセル (ローカル維持)')}
          </button>
          <button
            type="button"
            disabled={isExecuting}
            onClick={onConfirm}
            className="h-9 px-4 rounded-lg bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            {isExecuting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>{lt('원격 반영 중...', 'Syncing to Remote...', 'リモートへ反映中...')}</span>
              </>
            ) : (
              <span>
                {lt(`승인 및 원격 반영 (${plan.length}건)`, `Approve & Sync (${plan.length})`, `承認して反映 (${plan.length}件)`)}
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
