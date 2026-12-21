import React from 'react';
import { Bell, ChevronDown, FileText, ListTodo, Phone, Plus, Smartphone, X } from 'lucide-react';
import { ChecklistItem } from '../../types';
import { formatLeadMinutesLabel, MAX_CUSTOM_LEAD_MINUTES } from '../../shared/notificationSchema';
import type { SupportedLanguageCode } from '../../i18n';
import type { OverrideFieldKey } from './ComposerChipPopover';

export interface ComposerDetailsDrawerProps {
  lang: SupportedLanguageCode;
  lt: (ko: string, en: string, ja?: string) => string;
  reminderOption: string;
  setReminderOption: (val: string) => void;
  customReminderMins: string;
  setCustomReminderMins: (val: string) => void;
  formError: string | null;
  setFormError: (val: string | null) => void;
  locationPhone: string;
  setLocationPhone: (val: string) => void;
  locationMobilePhone: string;
  setLocationMobilePhone: (val: string) => void;
  content: string;
  setContent: (val: string) => void;
  newCheckText: string;
  setNewCheckText: (val: string) => void;
  handleAddChecklistDraft: () => void;
  checklist: ChecklistItem[];
  setChecklist: React.Dispatch<React.SetStateAction<ChecklistItem[]>>;
  markManualOverride: (field: OverrideFieldKey) => void;
}

export const ComposerDetailsDrawer: React.FC<ComposerDetailsDrawerProps> = ({
  lang,
  lt,
  reminderOption,
  setReminderOption,
  customReminderMins,
  setCustomReminderMins,
  formError,
  setFormError,
  locationPhone,
  setLocationPhone,
  locationMobilePhone,
  setLocationMobilePhone,
  content,
  setContent,
  newCheckText,
  setNewCheckText,
  handleAddChecklistDraft,
  checklist,
  setChecklist,
  markManualOverride,
}) => {
  return (
    <div className="pt-3.5 border-t border-white/[0.07] space-y-3 max-h-[38dvh] sm:max-h-[42dvh] overflow-y-auto pr-0.5">
      {/* Reminder lead-time selector */}
      <div className="space-y-1">
        <label className="text-xs text-neutral-400 flex items-center gap-1.5">
          <Bell className="w-3 h-3 text-neutral-400 shrink-0" />
          <span>{lt('알림 시간', 'Reminder', '通知')}</span>
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px] inline-flex items-center">
            <Bell className="pointer-events-none absolute left-2.5 w-3.5 h-3.5 text-neutral-400" />
            <select
              value={reminderOption}
              onChange={(e) => {
                setReminderOption(e.target.value);
                if (formError) setFormError(null);
              }}
              aria-label={lt('일정 알림 리드타임', 'Event reminder', '予定の通知設定')}
              className="w-full h-8 pl-8 pr-7 rounded-lg bg-white/[0.03] border border-white/[0.10] hover:border-white/[0.18] text-xs text-neutral-200 outline-none cursor-pointer appearance-none transition-colors tabular-nums"
            >
              <option value="default" className="bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                {lt('기본 알림 따름', 'Use default alert', 'デフォルト通知に従う')}
              </option>
              <option value="off" className="bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                {lt('이 일정 알림 끔', 'No alert', '通知オフ')}
              </option>
              <option value="0" className="bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                {formatLeadMinutesLabel(0, false, lang)}
              </option>
              <option value="5" className="bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                {formatLeadMinutesLabel(5, false, lang)}
              </option>
              <option value="10" className="bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                {formatLeadMinutesLabel(10, false, lang)}
              </option>
              <option value="15" className="bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                {formatLeadMinutesLabel(15, false, lang)}
              </option>
              <option value="30" className="bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                {formatLeadMinutesLabel(30, false, lang)}
              </option>
              <option value="60" className="bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                {formatLeadMinutesLabel(60, false, lang)}
              </option>
              <option value="10,60" className="bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                {lt('1시간 + 10분 전', '1h + 10m before', '1時間 + 10分前')}
              </option>
              <option value="1440" className="bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                {formatLeadMinutesLabel(1440, false, lang)}
              </option>
              <option value="custom" className="bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                {lt('분 직접 입력...', 'Custom minutes...', '分数を直接入力...')}
              </option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 w-3.5 h-3.5 text-neutral-500" />
          </div>

          {reminderOption === 'custom' && (
            <div className="inline-flex items-center gap-1.5 shrink-0">
              <input
                type="number"
                min={0}
                max={MAX_CUSTOM_LEAD_MINUTES}
                value={customReminderMins}
                onChange={(e) => {
                  setCustomReminderMins(e.target.value);
                  if (formError) setFormError(null);
                }}
                aria-label={lt('커스텀 알림 분 입력', 'Custom reminder minutes', 'カスタム通知分数')}
                className="h-8 w-20 px-2.5 rounded-lg bg-white/[0.03] border border-white/[0.10] text-xs font-mono tabular-nums text-neutral-100 outline-none"
              />
              <span className="text-[11px] text-neutral-400 whitespace-nowrap">
                {lt('분 전', 'm before', '分前')}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Landline & On-site mobile inputs (side-by-side) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label className="text-xs text-neutral-400 mb-1 flex items-center gap-1.5">
            <Phone className="w-3 h-3 text-sky-400 shrink-0" />
            <span>{lt('장소 대표 유선 전화', 'Venue Landline', '代表電話番号')}</span>
          </label>
          <input
            type="tel"
            value={locationPhone}
            onChange={(e) => {
              markManualOverride('phone');
              setLocationPhone(e.target.value);
            }}
            placeholder={lt('예: 02-588-4100', 'e.g., +82-2-588-4100', '例：03-1234-5678')}
            className="w-full h-8 px-2.5 rounded-lg bg-white/[0.03] border border-white/[0.10] text-xs font-mono tabular-nums text-neutral-100 placeholder:text-neutral-500 outline-none"
          />
        </div>
        <div>
          <label className="text-xs text-neutral-400 mb-1 flex items-center gap-1.5">
            <Smartphone className="w-3 h-3 text-emerald-400 shrink-0" />
            <span>{lt('현장 담당자 모바일', 'On-site Mobile', '現場担当者携帯')}</span>
          </label>
          <input
            type="tel"
            value={locationMobilePhone}
            onChange={(e) => {
              markManualOverride('phone');
              setLocationMobilePhone(e.target.value);
            }}
            placeholder={lt('예: 010-8492-3104', 'e.g., +82-10-8492-3104', '例：090-1234-5678')}
            className="w-full h-8 px-2.5 rounded-lg bg-white/[0.03] border border-white/[0.10] text-xs font-mono tabular-nums text-neutral-100 placeholder:text-neutral-500 outline-none"
          />
        </div>
      </div>

      {/* Notes textarea (rows=2) */}
      <div>
        <label className="text-xs text-neutral-400 mb-1 flex items-center gap-1.5">
          <FileText className="w-3 h-3 text-neutral-400 shrink-0" />
          <span>{lt('메모', 'Notes', 'メモ')}</span>
        </label>
        <textarea
          rows={2}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={lt('담당자 안내, 반입 동선, 특이사항 기록...', 'Contact instructions, access notes, remarks...', '担当者案内、搬入動線、特記事項を記録...')}
          className="w-full px-3 py-2 rounded-lg bg-white/[0.03] border border-white/[0.10] text-xs text-neutral-100 placeholder:text-neutral-500 outline-none resize-none leading-relaxed"
        />
      </div>

      {/* Checklist quick-add list */}
      <div className="space-y-1.5">
        <label className="text-xs text-neutral-400 flex items-center gap-1.5">
          <ListTodo className="w-3 h-3 text-neutral-400 shrink-0" />
          <span>{lt('체크리스트', 'Checklist', 'チェックリスト')}</span>
        </label>
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1 min-w-0 flex items-center">
            <ListTodo className="pointer-events-none absolute left-2.5 w-3.5 h-3.5 text-neutral-500 shrink-0" />
            <input
              type="text"
              value={newCheckText}
              onChange={(e) => setNewCheckText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) {
                  e.preventDefault();
                  handleAddChecklistDraft();
                }
              }}
              placeholder={lt('사전 준비 항목 입력 후 Enter', 'Enter preparation item & press Enter', '事前準備項目を入力してEnter')}
              className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-white/[0.03] border border-white/[0.10] text-xs text-neutral-100 placeholder:text-neutral-500 outline-none"
            />
          </div>
          <button
            type="button"
            onClick={handleAddChecklistDraft}
            className="h-8 px-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.11] border border-white/[0.08] text-xs text-neutral-200 inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title={lt('체크리스트 항목 추가', 'Add checklist item', 'チェックリスト項目を追加')}
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>{lt('추가', 'Add', '追加')}</span>
          </button>
        </div>

        {checklist.length > 0 && (
          <ul className="max-h-24 overflow-y-auto divide-y divide-white/5">
            {checklist.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-2 py-1 px-1 text-xs text-neutral-200"
              >
                <span className="truncate">{item.text}</span>
                <button
                  type="button"
                  onClick={() => {
                    markManualOverride('checklist');
                    setChecklist((prev) => prev.filter((c) => c.id !== item.id));
                  }}
                  className="min-h-8 min-w-8 sm:min-h-0 sm:min-w-0 p-2 sm:p-0.5 inline-flex items-center justify-center text-neutral-500 hover:text-rose-300 transition-colors cursor-pointer shrink-0"
                  title={lt('항목 삭제', 'Remove item', '項目を削除')}
                  aria-label={lt('항목 삭제', 'Remove item', '項目を削除')}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
