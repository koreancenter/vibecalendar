import React, {
  useRef,
  useEffect,
  useState,
  useImperativeHandle,
  forwardRef,
  useCallback,
} from 'react';
import {
  Plus,
  Paperclip,
  ClipboardPaste,
  Camera,
  Mic,
  Globe,
  ArrowUp,
  Loader2,
  X,
  ArrowDownToLine,
} from 'lucide-react';
import { AiModelSelection, PromptAttachmentItem } from '../types';
import {
  UNIVERSAL_FILE_ACCEPT,
  MAX_ATTACHMENTS,
  processFilesForAttachment,
  classifySmartPastedText,
  readSystemClipboard,
} from '../utils/attachmentProcessor';
import { DEFAULT_AI_MODEL_SELECTION } from '../services/agentApi';
import { WebLlmLoadProgress } from '../services/webllmProvider';
import { AttachmentKindIcon } from './chat/AttachmentPreviewModal';
import { ModelSelectorPopover } from './chat/ModelSelectorPopover';
import { useLocaleText } from '../i18n/useLocaleText';

export interface PromptMarkdownInputRef {
  focus: () => void;
  clear: () => void;
  setText: (text: string) => void;
  getText: () => string;
  openFilePicker: () => void;
}

interface PromptMarkdownInputProps {
  placeholder?: string;
  disabled?: boolean;
  loading?: boolean;
  onSend: (text: string) => void;
  onTextChange?: (text: string) => void;
  externalText?: string;
  attachments?: PromptAttachmentItem[];
  onAddAttachments?: (items: PromptAttachmentItem[]) => void;
  onRemoveAttachment?: (id: string) => void;
  onClearAttachments?: () => void;
  onPreviewAttachment?: (item: PromptAttachmentItem) => void;
  onExpandAttachmentToText?: (item: PromptAttachmentItem) => void;
  onOpenCamera?: () => void;
  onOpenSnippetModal?: () => void;
  onOpenDateDiscovery?: () => void;
  isListening?: boolean;
  onToggleVoice?: () => void;
  modelSelection?: AiModelSelection;
  onChangeModelSelection?: (next: AiModelSelection) => void;
  webllmProgress?: WebLlmLoadProgress | null;
  onWebLlmProgress?: (progress: WebLlmLoadProgress | null) => void;
  showToast?: (msg: string) => void;
}

export const PromptMarkdownInput = forwardRef<PromptMarkdownInputRef, PromptMarkdownInputProps>(
  (
    {
      placeholder,
      disabled = false,
      loading = false,
      onSend,
      onTextChange,
      externalText = '',
      attachments = [],
      onAddAttachments,
      onRemoveAttachment,
      onPreviewAttachment,
      onExpandAttachmentToText,
      onOpenCamera,
      onOpenSnippetModal,
      onOpenDateDiscovery,
      isListening = false,
      onToggleVoice,
      modelSelection = DEFAULT_AI_MODEL_SELECTION,
      onChangeModelSelection,
      webllmProgress = null,
      onWebLlmProgress,
      showToast,
    },
    ref
  ) => {
    const { lt } = useLocaleText();
    const resolvedPlaceholder =
      placeholder ||
      lt(
        '일정을 등록하거나 장소를 추천받아 보세요...',
        'Schedule events or ask for venue recommendations...',
        '予定の登録や会場の提案を依頼してみてください...'
      );
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const universalInputRef = useRef<HTMLInputElement>(null);
    const menuContainerRef = useRef<HTMLDivElement>(null);
    const isComposingRef = useRef(false);

    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [isProcessingFiles, setIsProcessingFiles] = useState(false);

    const adjustHeight = useCallback(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.style.height = 'auto';
      const nextHeight = Math.min(168, Math.max(42, el.scrollHeight));
      el.style.height = `${nextHeight}px`;
    }, []);

    useEffect(() => {
      adjustHeight();
    }, [externalText, adjustHeight]);

    useEffect(() => {
      if (!isMenuOpen) return;
      const handleOutsideClick = (e: MouseEvent) => {
        if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
          setIsMenuOpen(false);
        }
      };
      const handleEsc = (e: KeyboardEvent) => {
        if (e.key === 'Escape') setIsMenuOpen(false);
      };
      document.addEventListener('mousedown', handleOutsideClick);
      window.addEventListener('keydown', handleEsc);
      return () => {
        document.removeEventListener('mousedown', handleOutsideClick);
        window.removeEventListener('keydown', handleEsc);
      };
    }, [isMenuOpen]);

    useImperativeHandle(ref, () => ({
      focus: () => {
        const el = textareaRef.current;
        if (!el) return;
        el.focus();
        const len = el.value.length;
        el.setSelectionRange(len, len);
      },
      clear: () => {
        onTextChange?.('');
        if (textareaRef.current) {
          textareaRef.current.value = '';
          textareaRef.current.style.height = '42px';
        }
      },
      setText: (text: string) => {
        onTextChange?.(text);
        requestAnimationFrame(adjustHeight);
      },
      getText: () => {
        return textareaRef.current?.value ?? externalText;
      },
      openFilePicker: () => {
        universalInputRef.current?.click();
      },
    }));

    const handleFilesSelected = async (
      files: FileList | File[],
      source: PromptAttachmentItem['source']
    ) => {
      if (!onAddAttachments) return;
      setIsProcessingFiles(true);
      try {
        const { added, errors } = await processFilesForAttachment(
          files,
          attachments.length,
          source
        );
        if (added.length > 0) {
          onAddAttachments(added);
          const summary =
            added.length === 1
              ? lt(
                  `'${added[0].name}' 파일이 첨부되었습니다.`,
                  `Attached '${added[0].name}'.`,
                  `「${added[0].name}」を添付しました。`
                )
              : lt(
                  `${added.length}개 파일이 첨부되었습니다.`,
                  `Attached ${added.length} files.`,
                  `${added.length}件のファイルを添付しました。`
                );
          showToast?.(summary);
          requestAnimationFrame(() => textareaRef.current?.focus());
        }
        if (errors.length > 0) {
          showToast?.(errors[0]);
        }
      } finally {
        setIsProcessingFiles(false);
      }
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        if (isComposingRef.current || e.nativeEvent.isComposing) {
          return;
        }
        e.preventDefault();
        const trimmed = (textareaRef.current?.value ?? externalText).trim();
        if ((trimmed || attachments.length > 0) && !disabled && !loading) {
          onSend(trimmed);
        }
      }
    };

    const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
      if (disabled || loading || !onAddAttachments) return;

      const clipboard = e.clipboardData;
      if (!clipboard) return;

      const plainText = clipboard.getData('text/plain') || '';

      // 1. 엑셀 / 스프레드시트 탭 구분 표 데이터가 있는 경우 구조화된 표 데이터로 우선 첨부
      if (plainText.trim()) {
        const smartCandidate = classifySmartPastedText(plainText);
        if (smartCandidate && smartCandidate.kind === 'spreadsheet') {
          if (attachments.length < MAX_ATTACHMENTS) {
            e.preventDefault();
            onAddAttachments([smartCandidate]);
            showToast?.(
              lt(
                '클립보드 표 데이터가 첨부되었습니다.',
                'Attached spreadsheet data from clipboard.',
                'クリップボードの表データを添付しました。'
              )
            );
            return;
          }
        }
      }

      // 2. 클립보드 파일 또는 캡처 이미지 확인
      let pastedFiles: File[] = [];
      if (clipboard.files && clipboard.files.length > 0) {
        pastedFiles = Array.from(clipboard.files);
      } else if (clipboard.items && clipboard.items.length > 0) {
        for (let i = 0; i < clipboard.items.length; i++) {
          const item = clipboard.items[i];
          if (item.kind === 'file') {
            const f = item.getAsFile();
            if (f) pastedFiles.push(f);
          }
        }
      }

      if (pastedFiles.length > 0) {
        e.preventDefault();
        await handleFilesSelected(pastedFiles, 'paste');
        return;
      }

      // 3. 장문 문서 / 회의록 / ICS 캘린더 텍스트 자동 첨부 전환
      if (plainText.trim()) {
        const smartTextAttachment = classifySmartPastedText(plainText);
        if (smartTextAttachment && attachments.length < MAX_ATTACHMENTS) {
          e.preventDefault();
          onAddAttachments([smartTextAttachment]);
          showToast?.(
            smartTextAttachment.kind === 'calendar'
              ? lt(
                  '클립보드 ICS 일정 데이터가 첨부되었습니다.',
                  'Attached ICS calendar data from clipboard.',
                  'クリップボードのICS予定データを添付しました。'
                )
              : lt(
                  '클립보드 텍스트가 문서 컨텍스트로 첨부되었습니다.',
                  'Attached clipboard text as document context.',
                  'クリップボードのテキストを文書コンテキストとして添付しました。'
                )
          );
        }
      }
    };

    const handleClipboardMenuAction = async () => {
      if (disabled || loading) return;
      setIsMenuOpen(false);

      const res = await readSystemClipboard(attachments.length);
      if (res.type === 'attachments') {
        if (res.items.length > 0 && onAddAttachments) {
          onAddAttachments(res.items);
          showToast?.(
            res.items[0].kind === 'image'
              ? lt(
                  '클립보드 이미지가 첨부되었습니다.',
                  'Attached image from clipboard.',
                  'クリップボードの画像を添付しました。'
                )
              : lt(
                  `'${res.items[0].name}' 데이터가 첨부되었습니다.`,
                  `Attached '${res.items[0].name}'.`,
                  `「${res.items[0].name}」データを添付しました。`
                )
          );
          textareaRef.current?.focus();
        }
        if (res.errors.length > 0) {
          showToast?.(res.errors[0]);
        }
        return;
      }

      if (res.type === 'inline-text') {
        const nextText = externalText
          ? `${externalText}${externalText.endsWith('\n') || externalText.endsWith(' ') ? '' : ' '}${res.text}`
          : res.text;
        onTextChange?.(nextText);
        showToast?.(
          lt(
            '클립보드 텍스트를 붙여넣었습니다.',
            'Pasted text from clipboard.',
            'クリップボードのテキストを貼り付けました。'
          )
        );
        requestAnimationFrame(() => {
          adjustHeight();
          textareaRef.current?.focus();
        });
        return;
      }

      if (res.type === 'empty') {
        showToast?.(
          lt(
            '클립보드가 비어 있습니다.',
            'Clipboard is empty.',
            'クリップボードが空です。'
          )
        );
        textareaRef.current?.focus();
        return;
      }

      if (onOpenSnippetModal) {
        onOpenSnippetModal();
      } else {
        textareaRef.current?.focus();
        showToast?.(
          lt(
            '입력창에서 Ctrl+V (Mac: ⌘V)를 눌러 붙여넣으세요.',
            'Press Ctrl+V (⌘V on Mac) in the input field to paste.',
            '入力欄でCtrl+V（Macは⌘V）を押して貼り付けてください。'
          )
        );
      }
    };

    const canSend =
      !disabled && !loading && (externalText.trim().length > 0 || attachments.length > 0);

    return (
      <div className="w-full rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] focus-within:border-[var(--border-strong)] focus-within:bg-[var(--bg-elevated)] transition-colors duration-150 p-2.5 flex flex-col">
        {/* 1. 첨부 파일 트레이 */}
        {attachments.length > 0 && (
          <div className="pb-2 mb-1.5 border-b border-white/[0.06] flex items-center gap-2 overflow-x-auto no-scrollbar">
            {attachments.map((item) => (
              <div
                key={item.id}
                onClick={() => onPreviewAttachment?.(item)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onPreviewAttachment?.(item);
                  }
                }}
                title={lt('클릭하여 미리보기', 'Click to preview', 'クリックしてプレビュー')}
                className="group relative flex items-center gap-2 p-1.5 pr-2 rounded-xl bg-white/[0.035] hover:bg-white/[0.07] border border-white/[0.07] transition-colors cursor-pointer shrink-0 max-w-[220px]"
              >
                {item.kind === 'image' && item.previewUrl ? (
                  <img
                    src={item.previewUrl}
                    alt={item.name}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-lg object-cover border border-white/10 shrink-0"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-lg bg-white/[0.05] border border-white/[0.06] flex items-center justify-center text-neutral-300 shrink-0">
                    <AttachmentKindIcon kind={item.kind} className="w-3.5 h-3.5" />
                  </div>
                )}

                <div className="min-w-0 flex-1 text-left">
                  <div className="text-[11px] font-medium text-neutral-100 truncate">
                    {item.name}
                  </div>
                  <div className="text-[10px] text-neutral-400 truncate tabular-nums">
                    {item.metaLabel || item.mimeType}
                  </div>
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  {item.textContent && onExpandAttachmentToText && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onExpandAttachmentToText(item);
                      }}
                      className="min-h-8 min-w-8 sm:min-h-0 sm:min-w-0 p-2 sm:p-1 rounded-md inline-flex items-center justify-center text-neutral-500 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                      title={lt(
                        '입력창 본문으로 펼치기',
                        'Expand into prompt input',
                        '入力欄に展開'
                      )}
                    >
                      <ArrowDownToLine className="w-3 h-3" />
                    </button>
                  )}

                  {onRemoveAttachment && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveAttachment(item.id);
                      }}
                      className="min-h-8 min-w-8 sm:min-h-0 sm:min-w-0 p-2 sm:p-1 rounded-md inline-flex items-center justify-center text-neutral-500 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                      title={lt('첨부 제거', 'Remove attachment', '添付を削除')}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 2. 프롬프트 텍스트 영역 */}
        <textarea
          ref={textareaRef}
          rows={1}
          value={externalText}
          disabled={disabled}
          placeholder={resolvedPlaceholder}
          onChange={(e) => {
            onTextChange?.(e.target.value);
            adjustHeight();
          }}
          onKeyDown={handleKeyDown}
          onPaste={(e) => void handlePaste(e)}
          onCompositionStart={() => {
            isComposingRef.current = true;
          }}
          onCompositionEnd={() => {
            isComposingRef.current = false;
          }}
          aria-label={resolvedPlaceholder}
          className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder-neutral-400 border-0 no-focus-outline px-1 pt-0.5 pb-1.5 resize-none leading-relaxed min-h-10 max-h-[168px] overflow-y-auto whitespace-pre-wrap break-words disabled:opacity-50"
        />

        {/* 숨김 통합 파일 인풋 */}
        <input
          ref={universalInputRef}
          type="file"
          multiple
          accept={UNIVERSAL_FILE_ACCEPT}
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              void handleFilesSelected(e.target.files, 'file');
            }
            e.target.value = '';
          }}
        />

        {/* 3. 미니멀 하단 액션 바 (무테 Ghost + 메뉴 · AI 모델 선택기 · 전송 버튼) */}
        <div className="max-md:relative flex items-center justify-between pt-1 gap-2">
          <div className="flex items-center gap-1 min-w-0 flex-1">
            <div className="relative" ref={menuContainerRef}>
              <button
                type="button"
                disabled={disabled || isProcessingFiles}
                onClick={() => setIsMenuOpen((prev) => !prev)}
                className={`h-8 w-8 sm:w-7 sm:h-7 rounded-lg flex items-center justify-center transition-colors duration-150 cursor-pointer shrink-0 ${
                  isMenuOpen
                    ? 'bg-white/[0.09] text-white'
                    : isListening
                    ? 'bg-rose-500/15 text-rose-300'
                    : 'text-neutral-300 hover:text-white hover:bg-white/[0.05]'
                }`}
                title={lt('입력 및 첨부 메뉴', 'Input & Attachment Menu', '入力・添付メニュー')}
              >
                {isProcessingFiles ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-neutral-300" />
                ) : (
                  <Plus
                    className={`w-4 h-4 transition-transform duration-150 ${
                      isMenuOpen ? 'rotate-45' : ''
                    }`}
                  />
                )}
              </button>

              {/* + 통합 메뉴 (모델 선택 모달과 동일한 프로스티드 글래스모피즘 & 투명 그라데이션 경계선) */}
              {isMenuOpen && (
                <div className="luxury-glass-border luxury-popover-surface absolute bottom-full left-0 mb-2.5 w-48 rounded-xl backdrop-blur-xl backdrop-saturate-150 shadow-[0_24px_56px_-12px_rgba(0,0,0,0.78),0_8px_20px_-4px_rgba(0,0,0,0.5),inset_0_1px_0_0_rgba(255,255,255,0.05)] p-1.5 z-30 space-y-0.5 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      universalInputRef.current?.click();
                    }}
                    className="group w-full h-8 px-2.5 rounded-[7px] hover:bg-white/[0.06] text-left flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Paperclip className="w-3.5 h-3.5 text-neutral-400/90 group-hover:text-white transition-colors shrink-0" />
                    <span className="text-xs font-medium text-neutral-200/95 group-hover:text-white transition-colors">
                      {lt('파일 첨부', 'Attach File', 'ファイルを添付')}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleClipboardMenuAction()}
                    className="group w-full h-8 px-2.5 rounded-[7px] hover:bg-white/[0.06] text-left flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5 text-neutral-400/90 group-hover:text-white transition-colors shrink-0" />
                    <span className="text-xs font-medium text-neutral-200/95 group-hover:text-white transition-colors">
                      {lt('클립보드 붙여넣기', 'Paste Clipboard', 'クリップボードから貼付')}
                    </span>
                  </button>

                  {onOpenCamera && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsMenuOpen(false);
                        onOpenCamera();
                      }}
                      className="group w-full h-8 px-2.5 rounded-[7px] hover:bg-white/[0.06] text-left flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Camera className="w-3.5 h-3.5 text-neutral-400/90 group-hover:text-white transition-colors shrink-0" />
                      <span className="text-xs font-medium text-neutral-200/95 group-hover:text-white transition-colors">
                        {lt('카메라 스캔', 'Camera Scan', 'カメラスキャン')}
                      </span>
                    </button>
                  )}

                  {onToggleVoice && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsMenuOpen(false);
                        onToggleVoice();
                      }}
                      className={`group w-full h-8 px-2.5 rounded-[7px] hover:bg-white/[0.06] text-left flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap ${
                        isListening ? 'bg-rose-500/12' : ''
                      }`}
                    >
                      <Mic
                        className={`w-3.5 h-3.5 transition-colors shrink-0 ${
                          isListening
                            ? 'text-rose-400'
                            : 'text-neutral-400/90 group-hover:text-white'
                        }`}
                      />
                      <span
                        className={`text-xs font-medium transition-colors ${
                          isListening
                            ? 'text-rose-300'
                            : 'text-neutral-200/95 group-hover:text-white'
                        }`}
                      >
                        {isListening
                          ? lt('음성 입력 중지', 'Stop Voice Input', '音声入力を停止')
                          : lt('음성 입력', 'Voice Input', '音声入力')}
                      </span>
                    </button>
                  )}

                  {onOpenDateDiscovery && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsMenuOpen(false);
                        onOpenDateDiscovery();
                      }}
                      className="group w-full h-8 px-2.5 rounded-[7px] hover:bg-white/[0.06] text-left flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Globe className="w-3.5 h-3.5 text-neutral-400/90 group-hover:text-white transition-colors shrink-0" />
                      <span className="text-xs font-medium text-neutral-200/95 group-hover:text-white transition-colors">
                        {lt(
                          '공휴일·업계 일정 탐색',
                          'Explore Holidays & Events',
                          '祝日・業界予定を検索'
                        )}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* + 기호 우측 미니멀 AI 모델 선택기 */}
            {onChangeModelSelection && onWebLlmProgress && (
              <ModelSelectorPopover
                selection={modelSelection}
                onChangeSelection={onChangeModelSelection}
                disabled={disabled}
                webllmProgress={webllmProgress}
                onWebLlmProgress={onWebLlmProgress}
                showToast={showToast}
              />
            )}
          </div>

          <button
            type="button"
            onClick={() => onSend((textareaRef.current?.value ?? externalText).trim())}
            disabled={!canSend}
            className={`h-8 w-8 sm:w-7 sm:h-7 rounded-lg flex items-center justify-center transition-all duration-150 cursor-pointer shrink-0 ${
              canSend
                ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 shadow-xs'
                : 'bg-[var(--bg-hover)] text-neutral-400 cursor-not-allowed'
            }`}
            title={lt('전송 (Enter)', 'Send (Enter)', '送信 (Enter)')}
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-neutral-300" />
            ) : (
              <ArrowUp className="w-4 h-4 stroke-[2.25]" />
            )}
          </button>
        </div>
      </div>
    );
  }
);

PromptMarkdownInput.displayName = 'PromptMarkdownInput';
