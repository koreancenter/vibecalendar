import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckSquare,
  ListTodo,
  Pencil,
  Plus,
  Square,
  X,
} from 'lucide-react';
import { ChecklistItem } from '../../types';
import { useLocaleText } from '../../i18n/useLocaleText';

interface EventDetailChecklistSectionProps {
  eventId: string;
  checklist?: ChecklistItem[];
  onToggleChecklistItem: (eventId: string, itemId: string) => void;
  onAddChecklistItem?: (eventId: string, text: string) => void;
  onUpdateChecklistItemText?: (eventId: string, itemId: string, text: string) => void;
  onDeleteChecklistItem?: (eventId: string, itemId: string) => void;
}

export const EventDetailChecklistSection: React.FC<EventDetailChecklistSectionProps> = ({
  eventId,
  checklist,
  onToggleChecklistItem,
  onAddChecklistItem,
  onUpdateChecklistItemText,
  onDeleteChecklistItem,
}) => {
  const { lt } = useLocaleText();
  const [newCheckItemText, setNewCheckItemText] = useState('');
  const [editingCheckId, setEditingCheckId] = useState<string | null>(null);
  const [editingCheckText, setEditingCheckText] = useState('');

  useEffect(() => {
    setNewCheckItemText('');
    setEditingCheckId(null);
    setEditingCheckText('');
  }, [eventId]);

  if ((!checklist || checklist.length === 0) && !onAddChecklistItem) {
    return null;
  }

  const handleSubmitNewChecklistItem = () => {
    if (!onAddChecklistItem) return;
    const trimmed = newCheckItemText.trim();
    if (!trimmed) return;
    onAddChecklistItem(eventId, trimmed);
    setNewCheckItemText('');
  };

  const handleCommitCheckEdit = (itemId: string) => {
    const trimmed = editingCheckText.trim();
    if (trimmed && onUpdateChecklistItemText) {
      onUpdateChecklistItemText(eventId, itemId, trimmed);
    }
    setEditingCheckId(null);
    setEditingCheckText('');
  };

  return (
    <div className="border-t border-white/[0.06] pt-4 mt-1 space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-neutral-300 flex items-center gap-1.5">
          <ListTodo className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
          <span>{lt('체크리스트', 'Checklist', 'チェックリスト')}</span>
        </span>
        {checklist && checklist.length > 0 && (
          <span className="text-[11px] font-mono text-neutral-300 tabular-nums">
            {checklist.filter((c) => c.done).length} / {checklist.length}
          </span>
        )}
      </div>

      <div className="space-y-0.5">
        {checklist?.map((item) => {
          const isEditingItem = editingCheckId === item.id;
          return (
            <div
              key={item.id}
              className="flex items-center gap-2.5 py-1.5 px-1.5 -mx-1.5 rounded-md hover:bg-white/[0.03] transition-colors group select-none"
            >
              {isEditingItem ? (
                <div className="flex-1 flex items-center gap-1.5">
                  <input
                    type="text"
                    value={editingCheckText}
                    onChange={(e) => setEditingCheckText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleCommitCheckEdit(item.id);
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        setEditingCheckId(null);
                        setEditingCheckText('');
                      }
                    }}
                    autoFocus
                    className="flex-1 h-7 px-2 rounded bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-xs text-[var(--text-primary)] outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={() => handleCommitCheckEdit(item.id)}
                    className="min-h-8 min-w-8 sm:min-h-0 sm:min-w-0 p-2 sm:p-1 rounded inline-flex items-center justify-center text-emerald-400 hover:bg-white/[0.07] cursor-pointer shrink-0"
                    title={lt('저장', 'Save', '保存')}
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onToggleChecklistItem(eventId, item.id)}
                    className="flex items-start gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
                  >
                    {item.done ? (
                      <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <Square className="w-4 h-4 text-neutral-400 group-hover:text-neutral-200 shrink-0 mt-0.5" />
                    )}
                    <span
                      className={`text-sm leading-snug break-keep ${
                        item.done ? 'line-through text-neutral-400' : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {item.text}
                    </span>
                  </button>

                  {(onUpdateChecklistItemText || onDeleteChecklistItem) && (
                    <div className="flex items-center gap-0.5 opacity-75 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity shrink-0">
                      {onUpdateChecklistItemText && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCheckId(item.id);
                            setEditingCheckText(item.text);
                          }}
                          className="min-h-8 min-w-8 sm:min-h-0 sm:min-w-0 p-2 sm:p-1 rounded inline-flex items-center justify-center text-neutral-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                          title={lt('항목 수정', 'Edit item', '項目を編集')}
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                      )}
                      {onDeleteChecklistItem && (
                        <button
                          type="button"
                          onClick={() => onDeleteChecklistItem(eventId, item.id)}
                          className="min-h-8 min-w-8 sm:min-h-0 sm:min-w-0 p-2 sm:p-1 rounded inline-flex items-center justify-center text-neutral-400 hover:text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                          title={lt('항목 삭제', 'Delete item', '項目を削除')}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          );
        })}

        {onAddChecklistItem && (
          <div className="flex items-center gap-2 pt-2 mt-1 border-t border-white/[0.04]">
            <Plus className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
            <input
              type="text"
              value={newCheckItemText}
              onChange={(e) => setNewCheckItemText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSubmitNewChecklistItem();
                }
              }}
              placeholder={lt(
                '새 준비 항목 입력 후 Enter...',
                'Add checklist item & press Enter...',
                '新しい項目を入力してEnter...'
              )}
              className="flex-1 h-7 bg-transparent text-xs text-neutral-100 placeholder:text-neutral-400 outline-hidden"
            />
            {newCheckItemText.trim() && (
              <button
                type="button"
                onClick={handleSubmitNewChecklistItem}
                className="h-7 px-2 rounded-md bg-white/[0.08] hover:bg-white/[0.14] text-[11px] font-medium text-neutral-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title={lt('체크리스트 항목 추가', 'Add checklist item', 'チェックリスト項目を追加')}
              >
                {lt('추가', 'Add', '追加')}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
