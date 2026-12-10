import React, { useState, useEffect, useRef } from 'react';
import { Calendar, Building2, Check, Hash, FileText, Send, ClipboardPaste, X } from 'lucide-react';
import { ProjectItem, ProjectStatus } from '../types';
import {
  LUXURY_PROJECT_COLORS,
  PROJECT_STATUS_MAP,
  getLocalizedProjectColorName,
  getLocalizedProjectStatusLabel,
} from '../constants/projects';
import { parseProjectPrompt, generateProjectCode } from '../utils/projectAiParser';
import { getTodayDateString, parseLocalDate, formatDateString } from '../shared/dateUtils';
import { HelpTooltip } from './common/HelpTooltip';
import { useLocaleText } from '../i18n/useLocaleText';

interface ProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (projectData: Omit<ProjectItem, 'id' | 'createdAt'>) => void;
  initialProject?: ProjectItem | null;
}

export const ProjectModal: React.FC<ProjectModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  initialProject,
}) => {
  const { lt, lang } = useLocaleText();
  const [aiPrompt, setAiPrompt] = useState('');
  const [isAiApplied, setIsAiApplied] = useState(false);
  const [pasteHint, setPasteHint] = useState<string | null>(null);
  const aiInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [isCodeManuallySet, setIsCodeManuallySet] = useState(false);
  const [description, setDescription] = useState('');
  const [color, setColor] = useState(LUXURY_PROJECT_COLORS[0].hex);
  const [status, setStatus] = useState<ProjectStatus>('active');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [clientOrOrg, setClientOrOrg] = useState('');

  useEffect(() => {
    if (initialProject) {
      setName(initialProject.name || '');
      setCode(initialProject.code || '');
      setIsCodeManuallySet(true);
      setDescription(initialProject.description || '');
      setColor(initialProject.color || LUXURY_PROJECT_COLORS[0].hex);
      setStatus(initialProject.status || 'active');
      setStartDate(initialProject.startDate || '');
      setEndDate(initialProject.endDate || '');
      setClientOrOrg(initialProject.clientOrOrg || '');
    } else {
      setName('');
      setCode('');
      setIsCodeManuallySet(false);
      setDescription('');
      setColor(LUXURY_PROJECT_COLORS[0].hex);
      setStatus('active');
      setStartDate(getTodayDateString());
      setEndDate('');
      setClientOrOrg('');
    }
    setAiPrompt('');
    setIsAiApplied(false);
  }, [initialProject, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // AI 자연어 한 줄 분석 실행
  const handleRunAiParse = (textToParse?: string) => {
    const query = textToParse || aiPrompt;
    if (!query.trim()) return;

    const parsed = parseProjectPrompt(query);
    if (parsed.name) setName(parsed.name);
    if (parsed.code) {
      setCode(parsed.code);
      setIsCodeManuallySet(true);
    }
    if (parsed.clientOrOrg) setClientOrOrg(parsed.clientOrOrg);
    if (parsed.startDate) setStartDate(parsed.startDate);
    if (parsed.endDate) setEndDate(parsed.endDate);
    if (parsed.status) setStatus(parsed.status);

    setIsAiApplied(true);
    setTimeout(() => setIsAiApplied(false), 2000);
  };

  // 프로젝트명 입력 시 식별 코드 자동 추천
  const handleNameChange = (val: string) => {
    setName(val);
    if (!isCodeManuallySet) {
      const suggested = generateProjectCode(val);
      setCode(suggested);
    }
  };

  // 빠른 마감일 프리셋 핸들러 (로컬 타임존 안전 계산)
  const handleApplyPreset = (monthsToAdd: number | 'year-end') => {
    const base = startDate ? parseLocalDate(startDate) : new Date();
    if (monthsToAdd === 'year-end') {
      const year = base.getFullYear();
      setEndDate(`${year}-12-31`);
    } else {
      const target = new Date(base);
      target.setMonth(target.getMonth() + monthsToAdd);
      setEndDate(formatDateString(target));
    }
  };

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    onSubmit({
      name: name.trim(),
      code: code.trim().toUpperCase() || undefined,
      description: description.trim() || undefined,
      color,
      status,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      clientOrOrg: clientOrOrg.trim() || undefined,
    });
    onClose();
  };

  const currentColorObj = LUXURY_PROJECT_COLORS.find((c) => c.hex === color) || LUXURY_PROJECT_COLORS[0];

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs select-none animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="luxury-glass-border luxury-popover-surface relative w-full max-w-lg backdrop-blur-xl border border-[var(--border-subtle)] rounded-2xl shadow-[0_28px_72px_-16px_rgba(0,0,0,0.85)] text-[var(--text-primary)] overflow-hidden flex flex-col max-h-[90dvh] animate-in zoom-in-95 duration-150"
      >
        {/* 1. 모달 상단 헤더 */}
        <div className="h-14 px-6 border-b border-white/[0.06] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <h3 className="text-sm font-semibold text-white tracking-tight">
              {initialProject
                ? lt('프로젝트 정보 수정', 'Edit Project', 'プロジェクト情報の編集')
                : lt('새 프로젝트 등록', 'New Project', '新規プロジェクト登録')}
            </h3>
            <HelpTooltip
              title={
                initialProject
                  ? lt('프로젝트 정보 수정', 'Edit Project', 'プロジェクト情報の編集')
                  : lt('새 프로젝트 등록', 'New Project', '新規プロジェクト登録')
              }
              content={lt(
                '프로젝트의 카테고리 색상, 목표 기간 및 상세 설명을 설정합니다. AI 자연어 입력을 통한 스마트 추출도 지원합니다.',
                'Set the project color theme, target dates, and details. Smart extraction from natural language is also supported.',
                'プロジェクトのテーマカラー、目標期間、詳細を設定します。AIによる自然言語入力からのスマート抽出にも対応しています。'
              )}
              align="left"
              placement="bottom"
            />
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lt('닫기', 'Close', '閉じる')}
            className="h-8 w-8 rounded-lg flex items-center justify-center text-neutral-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 2. 입력 폼 본문 */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 text-xs">
          {/* AI 자연어 한 줄 스마트 등록 (클린 단일 필드 & 와이드 인풋) */}
          {!initialProject && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-medium text-neutral-300">
                  <span>{lt('AI 한 줄 자연어 · 클립보드 등록', 'AI Quick Fill · Clipboard Parse', 'AI自然言語ワンライン・クリップボード入力')}</span>
                </label>
                {isAiApplied ? (
                  <span className="text-[10px] text-emerald-400 font-mono flex items-center gap-1">
                    <Check className="w-3 h-3" />
                    {lt('자동 추출 완료', 'Extracted', '自動抽出完了')}
                  </span>
                ) : pasteHint ? (
                  <span className="text-[10px] text-neutral-400">{pasteHint}</span>
                ) : null}
              </div>

              <div className="flex items-center gap-1.5">
                <input
                  ref={aiInputRef}
                  type="text"
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  onPaste={(e) => {
                    const pasted = e.clipboardData?.getData('text/plain');
                    if (pasted && pasted.trim()) {
                      e.preventDefault();
                      const normalized = pasted.replace(/\s+/g, ' ').trim();
                      setAiPrompt(normalized);
                      handleRunAiParse(normalized);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleRunAiParse();
                    }
                  }}
                  placeholder={lt(
                    '예: 2026 하반기 차세대 R&D 협약 10/1~11/30 (파트너: 루미에르 미래기술원)',
                    'e.g. 2026 H2 Next-Gen R&D MOU 10/1~11/30 (Partner: Lumiere Labs)',
                    '例: 2026年下半期 次世代R&D協約 10/1~11/30 (パートナー: ルミエール技術院)'
                  )}
                  className="flex-1 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl px-3.5 py-2.5 text-[var(--text-primary)] placeholder-neutral-500 text-xs outline-none"
                />
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const clipText = await navigator.clipboard.readText();
                      if (clipText.trim()) {
                        const normalized = clipText.replace(/\s+/g, ' ').trim();
                        setAiPrompt(normalized);
                        handleRunAiParse(normalized);
                      } else {
                        aiInputRef.current?.focus();
                        setPasteHint(lt('클립보드가 비어 있습니다', 'Clipboard is empty', 'クリップボードが空です'));
                        setTimeout(() => setPasteHint(null), 2200);
                      }
                    } catch {
                      aiInputRef.current?.focus();
                      setPasteHint(lt('입력창에 Ctrl+V(⌘V)로 붙여넣으세요', 'Press Ctrl+V (⌘V) to paste', '入力欄にCtrl+V (⌘V) で貼り付けてください'));
                      setTimeout(() => setPasteHint(null), 2500);
                    }
                  }}
                  className="p-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] text-neutral-300 hover:text-white border border-white/[0.08] transition-all cursor-pointer flex items-center justify-center shrink-0"
                  title={lt('클립보드 텍스트 붙여넣기 및 즉시 추출', 'Paste clipboard & extract', 'クリップボードを貼り付けて抽出')}
                >
                  <ClipboardPaste className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleRunAiParse()}
                  disabled={!aiPrompt.trim()}
                  className="p-2.5 rounded-xl bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 transition-all disabled:opacity-30 cursor-pointer flex items-center justify-center shrink-0"
                  title={lt('자연어 일정 정보 자동 추출', 'Extract project details', '自然言語からプロジェクト情報を抽出')}
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* 프로젝트명 (필수) */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-neutral-300 flex items-center justify-between">
              <span>{lt('프로젝트명', 'Project Name', 'プロジェクト名')}</span>
              <span className="text-[10px] text-neutral-500 font-mono">REQUIRED</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder={lt(
                '예: 2026 하반기 글로벌 파트너스 살롱',
                'e.g. 2026 H2 Global Partners Salon',
                '例: 2026年下半期 グローバルパートナーズサロン'
              )}
              className={`w-full bg-[var(--bg-elevated)] border rounded-xl px-3.5 py-2.5 text-[var(--text-primary)] placeholder-neutral-500 text-xs outline-none font-medium ${
                isAiApplied ? 'border-[var(--border-strong)]' : 'border-[var(--border-subtle)]'
              }`}
            />
          </div>

          {/* 식별 코드 & 상태 (2열 그리드) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-medium text-neutral-300 flex items-center gap-1.5">
                  <Hash className="w-3 h-3 text-neutral-400" />
                  <span>{lt('식별 코드 (단축명)', 'Code (Short Key)', '識別コード（略称）')}</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const c = generateProjectCode(name);
                    if (c) {
                      setCode(c);
                      setIsCodeManuallySet(true);
                    }
                  }}
                  className="text-[10px] text-indigo-400 hover:text-indigo-300 font-mono cursor-pointer"
                >
                  {lt('자동 제안', 'Suggest', '自動提案')}
                </button>
              </div>
              <input
                type="text"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  setIsCodeManuallySet(true);
                }}
                maxLength={8}
                placeholder={lt('예: VIP-NET, Q4-DEV', 'e.g. VIP-NET, Q4-DEV', '例: VIP-NET, Q4-DEV')}
                className="w-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl px-3.5 py-2.5 text-[var(--text-primary)] placeholder-neutral-500 font-mono uppercase text-xs outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-neutral-300">
                {lt('진행 상태', 'Status', 'ステータス')}
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                className="w-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl px-3.5 py-2.5 text-[var(--text-primary)] text-xs outline-none cursor-pointer"
              >
                {Object.keys(PROJECT_STATUS_MAP).map((key) => (
                  <option key={key} value={key} className="bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                    {getLocalizedProjectStatusLabel(key as ProjectStatus, lang)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 파트너사 / 조직 */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-neutral-300 flex items-center gap-1.5">
              <Building2 className="w-3 h-3 text-neutral-400" />
              <span>{lt('파트너사 / 조직 / 고객사', 'Partner / Organization / Client', 'パートナー・組織・クライアント')}</span>
            </label>
            <input
              type="text"
              value={clientOrOrg}
              onChange={(e) => setClientOrOrg(e.target.value)}
              placeholder={lt('예: 산학협력단, 프라이빗 파트너십', 'e.g. Acme Corp, Private Partnership', '例: 産学連携機構、プライベートパートナーシップ')}
              className="w-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl px-3.5 py-2.5 text-[var(--text-primary)] placeholder-neutral-500 text-xs outline-none"
            />
          </div>

          {/* 일정 기간 (시작일 ~ 종료일) & 퀵 프리셋 */}
          <div className="space-y-1.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-neutral-300 flex items-center gap-1.5">
                  <Calendar className="w-3 h-3 text-neutral-400" />
                  <span>{lt('시작일', 'Start Date', '開始日')}</span>
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl px-3.5 py-2 text-[var(--text-primary)] text-xs font-mono outline-none cursor-pointer"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-neutral-300 flex items-center gap-1.5">
                  <Calendar className="w-3 h-3 text-neutral-400" />
                  <span>{lt('목표 마감일', 'Target End Date', '目標期日')}</span>
                </label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl px-3.5 py-2 text-[var(--text-primary)] text-xs font-mono outline-none cursor-pointer"
                />
              </div>
            </div>

            {/* 마감일 퀵 프리셋 버튼 */}
            <div className="flex items-center gap-1.5 pt-1">
              <span className="text-[10px] text-neutral-500 mr-1">{lt('마감 프리셋:', 'Presets:', '期間プリセット:')}</span>
              <button
                type="button"
                onClick={() => handleApplyPreset(1)}
                className="px-2 py-0.5 rounded-md bg-white/[0.04] hover:bg-white/[0.08] text-[10px] text-neutral-300 border border-white/[0.06] transition-colors cursor-pointer font-mono"
              >
                {lt('+1개월', '+1M', '+1ヶ月')}
              </button>
              <button
                type="button"
                onClick={() => handleApplyPreset(3)}
                className="px-2 py-0.5 rounded-md bg-white/[0.04] hover:bg-white/[0.08] text-[10px] text-neutral-300 border border-white/[0.06] transition-colors cursor-pointer font-mono"
              >
                {lt('+3개월', '+3M', '+3ヶ月')}
              </button>
              <button
                type="button"
                onClick={() => handleApplyPreset('year-end')}
                className="px-2 py-0.5 rounded-md bg-white/[0.04] hover:bg-white/[0.08] text-[10px] text-neutral-300 border border-white/[0.06] transition-colors cursor-pointer font-mono"
              >
                {lt('올해 말 마감', 'Year-end', '年末まで')}
              </button>
            </div>
          </div>

          {/* 3. 시그니처 럭셔리 컬러 테마 */}
          <div className="space-y-2 pt-1">
            <label className="text-[11px] font-medium text-neutral-300 flex items-center justify-between">
              <span>{lt('시그니처 컬러 테마', 'Signature Color Theme', 'シグネチャーカラー')}</span>
              <span className="text-[10px] text-neutral-400 font-mono tracking-tight">
                {getLocalizedProjectColorName(currentColorObj.id, lang)}
              </span>
            </label>
            <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
              {LUXURY_PROJECT_COLORS.map((col) => {
                const isSelected = color === col.hex;
                const colName = getLocalizedProjectColorName(col.id, lang);
                return (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => setColor(col.hex)}
                    className={`h-7 rounded-lg flex items-center justify-center transition-all cursor-pointer relative ${
                      isSelected
                        ? 'ring-2 ring-[var(--text-primary)] ring-offset-2 ring-offset-[var(--bg-surface)] scale-105'
                        : 'opacity-70 hover:opacity-100 hover:scale-102'
                    }`}
                    style={{ backgroundColor: col.hex }}
                    title={colName}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5 text-black drop-shadow-xs" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. 프로젝트 개요 & 메모 */}
          <div className="space-y-1.5 pt-1">
            <label className="text-[11px] font-medium text-neutral-300 flex items-center gap-1.5">
              <FileText className="w-3 h-3 text-neutral-400" />
              <span>{lt('프로젝트 개요 및 주요 목표', 'Overview & Key Objectives', 'プロジェクト概要・主な目標')}</span>
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={lt(
                '프로젝트의 주요 목표, 산출물 또는 협력 사항을 메모하세요...',
                'Jot down key goals, deliverables, or collaboration notes...',
                '主な目標、成果物、連携事項などをメモしてください...'
              )}
              className="w-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl p-3 text-[var(--text-primary)] placeholder-neutral-500 text-xs resize-none outline-none leading-relaxed"
            />
          </div>

          {/* 5. 하단 버튼 바 */}
          <div className="pt-3.5 pb-[env(safe-area-inset-bottom)] sm:pb-0 border-t border-[var(--border-subtle)] flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] text-xs font-medium transition-colors cursor-pointer"
            >
              {lt('닫기', 'Close', '閉じる')}
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="px-4 py-1.5 rounded-lg bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
            >
              <span>
                {initialProject
                  ? lt('수정 사항 저장', 'Save Changes', '変更を保存')
                  : lt('프로젝트 등록', 'Create Project', 'プロジェクト登録')}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
