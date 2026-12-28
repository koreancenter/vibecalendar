import React, { useEffect, useState } from 'react';
import { FileText, Pencil, Plus } from 'lucide-react';
import { CalendarEventItem } from '../../types';
import { useLocaleText } from '../../i18n/useLocaleText';

interface EventDetailNotesSectionProps {
  eventId: string;
  content?: string;
  onUpdateEventFields?: (
    eventId: string,
    updates: Partial<Omit<CalendarEventItem, 'id'>>,
    toastMessage?: string
  ) => void;
}

export const EventDetailNotesSection: React.FC<EventDetailNotesSectionProps> = ({
  eventId,
  content,
  onUpdateEventFields,
}) => {
  const { lt } = useLocaleText();
  const [isEditingContent, setIsEditingContent] = useState(false);
  const [contentDraft, setContentDraft] = useState(content || '');

  useEffect(() => {
    setIsEditingContent(false);
    setContentDraft(content || '');
  }, [eventId, content]);

  if (!isEditingContent && !content && !onUpdateEventFields) {
    return null;
  }

  const handleSaveContent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateEventFields) return;
    onUpdateEventFields(
      eventId,
      { content: contentDraft.trim() || undefined },
      contentDraft.trim()
        ? lt('일정 상세 메모가 저장되었습니다.', 'Event notes saved.', '予定の詳細メモを保存しました。')
        : lt('일정 상세 메모가 비워졌습니다.', 'Event notes cleared.', '予定の詳細メモを消去しました。')
    );
    setIsEditingContent(false);
  };

  return (
    <div className="border-t border-white/[0.06] pt-4 mt-4">
      {isEditingContent ? (
        <form
          onSubmit={handleSaveContent}
          className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2.5"
        >
          <span className="text-xs font-medium text-neutral-200 flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
            <span>
              {lt(
                '상세 메모 및 파트너 정보 편집',
                'Edit Notes & Partner Info',
                '詳細メモ・パートナー情報を編集'
              )}
            </span>
          </span>
          <textarea
            rows={4}
            value={contentDraft}
            onChange={(e) => setContentDraft(e.target.value)}
            autoFocus
            placeholder={lt(
              '담당자 연락처, 견적·세팅 지침, 반입 동선 기록...',
              'Contact notes, setup instructions, logistics details...',
              '担当者連絡先、設営指示、搬入動線などを記録...'
            )}
            className="w-full p-3 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-neutral-500 outline-none resize-y leading-relaxed"
          />
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => {
                setContentDraft(content || '');
                setIsEditingContent(false);
              }}
              className="h-8 px-3 rounded-lg border border-white/[0.08] bg-white/[0.02] hover:bg-white/[0.06] text-xs text-neutral-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              {lt('취소', 'Cancel', 'キャンセル')}
            </button>
            <button
              type="submit"
              className="h-8 px-3.5 rounded-lg bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 text-xs font-semibold transition-opacity cursor-pointer whitespace-nowrap"
            >
              {lt('저장', 'Save', '保存')}
            </button>
          </div>
        </form>
      ) : content ? (
        <div className="space-y-2 group/memo">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-neutral-300 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
              <span>
                {lt('상세 메모 및 파트너 정보', 'Notes & Partner Info', '詳細メモ・パートナー情報')}
              </span>
            </span>
            {onUpdateEventFields && (
              <button
                type="button"
                onClick={() => setIsEditingContent(true)}
                className="h-7 px-2 rounded-md text-[11px] text-neutral-300 hover:text-white hover:bg-white/[0.06] inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Pencil className="w-3 h-3 shrink-0" />
                <span>{lt('편집', 'Edit', '編集')}</span>
              </button>
            )}
          </div>
          <div className="text-sm text-[var(--text-primary)] whitespace-pre-wrap leading-[1.68]">
            {content}
          </div>
        </div>
      ) : onUpdateEventFields ? (
        <button
          type="button"
          onClick={() => setIsEditingContent(true)}
          className="w-full py-1.5 text-xs text-neutral-300 hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer select-none"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span>
            {lt(
              '상세 메모 · 파트너 정보 추가',
              'Add Notes & Partner Info',
              '詳細メモ・パートナー情報を追加'
            )}
          </span>
        </button>
      ) : null}
    </div>
  );
};
