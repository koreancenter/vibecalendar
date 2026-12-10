import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ChevronDown, Check, RefreshCw, Loader2, Copy, X } from 'lucide-react';
import { AiModelSelection, AiProviderType } from '../../types';
import { CloudModelOption, verifyCloudApiKey } from '../../services/agentApi';
import {
  CLOUD_KEY_EXPIRED_MESSAGE,
  clearSavedCloudApiKey,
  ensureCloudKeyHydrated,
  getCachedCloudApiKey,
  getCachedCloudModels,
  saveVerifiedCloudApiKey,
  subscribeCloudKeyChanges,
  subscribeCloudKeyUnauthorized,
} from '../../utils/cloudApiKeyStorage';
import {
  DEFAULT_OLLAMA_BASE_URL,
  fetchOllamaModels,
  normalizeOllamaBaseUrl,
  OllamaDiagnosticKind,
  OllamaModelInfo,
} from '../../services/ollamaProvider';
import {
  CURATED_WEBLLM_MODELS,
  ensureWebLlmEngine,
  getCachedWebLlmModelIds,
  getLoadedWebLlmModelId,
  isWebGpuAvailable,
  unloadWebLlmEngine,
  WebLlmLoadProgress,
} from '../../services/webllmProvider';
import { useLocalHardwareMetrics } from '../../hooks/useLocalHardwareMetrics';
import {
  LocalResourceInlineIndicator,
  LocalResourceTelemetryPanel,
} from './LocalResourceIndicator';
import { pickLocaleText, useLocaleText } from '../../i18n/useLocaleText';

interface ModelSelectorPopoverProps {
  selection: AiModelSelection;
  onChangeSelection: (next: AiModelSelection) => void;
  disabled?: boolean;
  webllmProgress: WebLlmLoadProgress | null;
  onWebLlmProgress: (progress: WebLlmLoadProgress | null) => void;
  showToast?: (msg: string) => void;
}

export const ModelSelectorPopover: React.FC<ModelSelectorPopoverProps> = ({
  selection,
  onChangeSelection,
  disabled = false,
  webllmProgress,
  onWebLlmProgress,
  showToast,
}) => {
  const { lt } = useLocaleText();
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<AiProviderType>(selection.provider);
  const [hoveredModelId, setHoveredModelId] = useState<string | null>(null);

  const [cloudKeyInput, setCloudKeyInput] = useState<string>(() => getCachedCloudApiKey());
  const [verifiedApiKey, setVerifiedApiKey] = useState<string>(() => getCachedCloudApiKey());
  const [cloudModels, setCloudModels] = useState<CloudModelOption[]>(() =>
    getCachedCloudModels()
  );
  const [isVerifyingCloudKey, setIsVerifyingCloudKey] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);

  const [ollamaUrlInput, setOllamaUrlInput] = useState(
    selection.ollamaBaseUrl || DEFAULT_OLLAMA_BASE_URL
  );
  const [ollamaModels, setOllamaModels] = useState<OllamaModelInfo[]>([]);
  const [isLoadingOllama, setIsLoadingOllama] = useState(false);
  const [ollamaError, setOllamaError] = useState<string | null>(null);
  const [ollamaDiagnostic, setOllamaDiagnostic] = useState<OllamaDiagnosticKind | null>(null);
  const [ollamaCorsCommand, setOllamaCorsCommand] = useState<string | null>(null);

  const [webGpuSupported] = useState<boolean>(() => isWebGpuAvailable());
  const [cachedWebLlmIds, setCachedWebLlmIds] = useState<Set<string>>(new Set());

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let mounted = true;
    void ensureCloudKeyHydrated().then(({ apiKey, models }) => {
      if (!mounted) return;
      setVerifiedApiKey(apiKey);
      setCloudModels(models);
      setCloudKeyInput((prev) => (prev ? prev : apiKey));
    });

    const unsubscribe = subscribeCloudKeyChanges(() => {
      const nextKey = getCachedCloudApiKey();
      const nextModels = getCachedCloudModels();
      setVerifiedApiKey(nextKey);
      setCloudModels(nextModels);
      if (!nextKey) {
        setCloudKeyInput('');
      }
    });

    const unsubscribeUnauthorized = subscribeCloudKeyUnauthorized((evt) => {
      setIsOpen(false);
      setCloudKeyInput('');
      setVerifiedApiKey('');
      setCloudModels([]);
      setCloudError(
        evt.message === CLOUD_KEY_EXPIRED_MESSAGE
          ? pickLocaleText(
              CLOUD_KEY_EXPIRED_MESSAGE,
              'Your API key has expired or lacks permission. Please enter a new key.',
              'APIキーの有効期限が切れているか権限がありません。再入力してください。'
            )
          : evt.message
      );
    });

    return () => {
      mounted = false;
      unsubscribe();
      unsubscribeUnauthorized();
    };
  }, []);

  useEffect(() => {
    setActiveTab(selection.provider);
  }, [selection.provider]);

  useEffect(() => {
    setHoveredModelId(null);
  }, [activeTab, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen]);

  const syncOllamaModels = useCallback(async (targetUrl: string) => {
    setIsLoadingOllama(true);
    setOllamaError(null);
    setOllamaCorsCommand(null);
    const clean = normalizeOllamaBaseUrl(targetUrl);
    setOllamaUrlInput(clean);

    try {
      const res = await fetchOllamaModels(clean);
      setOllamaDiagnostic(res.diagnosticKind ?? null);

      if (!res.ok) {
        setOllamaModels([]);
        setOllamaError(
          res.error ||
            lt(
              '로컬 서버가 연결되지 않았습니다',
              'Local server is not connected',
              'ローカルサーバーに接続されていません'
            )
        );
        setOllamaCorsCommand(res.corsCommand ?? null);
        return;
      }

      setOllamaModels(res.models);
      if (res.models.length === 0) {
        setOllamaError(
          lt(
            '설치된 로컬 모델이 없습니다 (ollama pull 필요)',
            'No local models installed (run ollama pull)',
            'ローカルモデルがありません（ollama pull が必要）'
          )
        );
      }
    } catch {
      setOllamaModels([]);
      setOllamaError(
        lt(
          '로컬 서버 상태를 확인하는 중 오류가 발생했습니다',
          'Error checking local server status',
          'ローカルサーバーの状態確認中にエラーが発生しました'
        )
      );
    } finally {
      setIsLoadingOllama(false);
    }
  }, [lt]);

  useEffect(() => {
    if (!isOpen) return;
    if (activeTab === 'ollama') {
      void syncOllamaModels(ollamaUrlInput);
    } else if (activeTab === 'webllm' && webGpuSupported) {
      void getCachedWebLlmModelIds().then(setCachedWebLlmIds);
    }
  }, [isOpen, activeTab]);

  const handleCopyCorsCommand = async () => {
    const cmd = ollamaCorsCommand || 'OLLAMA_ORIGINS="*" ollama serve';
    try {
      await navigator.clipboard.writeText(cmd);
      showToast?.(
        lt(
          'CORS 허용 실행 명령어가 클립보드에 복사되었습니다.',
          'Copied CORS launch command to clipboard.',
          'CORS許可コマンドをクリップボードにコピーしました。'
        )
      );
    } catch {
      showToast?.(
        lt(
          `터미널에서 ${cmd} 명령으로 실행해 주세요.`,
          `Run ${cmd} in your terminal.`,
          `ターミナルで ${cmd} を実行してください。`
        )
      );
    }
  };

  const handleVerifyCloudKey = async () => {
    const trimmed = cloudKeyInput.trim();
    if (!trimmed) {
      setCloudError('API Key 필요');
      return;
    }

    setIsVerifyingCloudKey(true);
    setCloudError(null);

    try {
      const res = await verifyCloudApiKey(trimmed);
      if (!res.ok || res.models.length === 0) {
        setCloudError(
          res.error ||
            lt('유효하지 않은 API Key입니다', 'Invalid API key', '無効なAPIキーです')
        );
        return;
      }

      await saveVerifiedCloudApiKey(trimmed, res.models);
      setVerifiedApiKey(trimmed);
      setCloudModels(res.models);
      setCloudKeyInput(trimmed);
      setCloudError(null);

      const matched =
        selection.provider === 'cloud'
          ? res.models.find((m) => m.id === selection.modelId)
          : undefined;
      const targetModel = matched || res.models[0];
      if (targetModel) {
        onChangeSelection({
          provider: 'cloud',
          modelId: targetModel.id,
          displayName: targetModel.label,
          ollamaBaseUrl: normalizeOllamaBaseUrl(ollamaUrlInput),
        });
      }

      showToast?.(
        lt(
          'Gemini API Key 연결이 검증되어 안전하게 암호화 저장되었습니다.',
          'Gemini API key verified and encrypted locally.',
          'Gemini APIキーが検証され、安全に暗号化保存されました。'
        )
      );
    } catch {
      setCloudError(
        lt(
          'API Key 연결 검증에 실패했습니다',
          'Failed to verify API key',
          'APIキーの検証に失敗しました'
        )
      );
    } finally {
      setIsVerifyingCloudKey(false);
    }
  };

  const handleClearCloudKey = async () => {
    setCloudKeyInput('');
    setCloudError(null);
    if (verifiedApiKey || cloudModels.length > 0) {
      await clearSavedCloudApiKey();
      setVerifiedApiKey('');
      setCloudModels([]);
      if (selection.provider === 'cloud') {
        onChangeSelection({
          provider: 'cloud',
          modelId: '',
          displayName: 'API Key 필요',
          ollamaBaseUrl: normalizeOllamaBaseUrl(ollamaUrlInput),
        });
      }
      showToast?.(
        lt(
          '저장된 Cloud API Key가 삭제되었습니다.',
          'Saved Cloud API key removed.',
          '保存されたCloud APIキーを削除しました。'
        )
      );
    }
  };

  const handleSelectCloudModel = (id: string, label: string) => {
    onChangeSelection({
      provider: 'cloud',
      modelId: id,
      displayName: label,
      ollamaBaseUrl: normalizeOllamaBaseUrl(ollamaUrlInput),
    });
    setIsOpen(false);
  };

  const handleSelectOllamaModel = (modelName: string) => {
    const cleanUrl = normalizeOllamaBaseUrl(ollamaUrlInput);
    onChangeSelection({
      provider: 'ollama',
      modelId: modelName,
      displayName: modelName,
      ollamaBaseUrl: cleanUrl,
    });
    setIsOpen(false);
  };

  const handleSelectWebLlmModel = async (id: string, label: string) => {
    const cleanUrl = normalizeOllamaBaseUrl(ollamaUrlInput);
    onChangeSelection({
      provider: 'webllm',
      modelId: id,
      displayName: label,
      ollamaBaseUrl: cleanUrl,
    });

    if (getLoadedWebLlmModelId() === id) {
      setIsOpen(false);
      return;
    }

    onWebLlmProgress({ modelId: id, percent: 0, stageText: 'Initializing' });
    try {
      await ensureWebLlmEngine(id, (prog) => {
        onWebLlmProgress(prog);
      });
      setCachedWebLlmIds((prev) => new Set([...prev, id]));
      onWebLlmProgress(null);
      showToast?.(
        lt(
          `'${label}' 모델 준비가 완료되었습니다.`,
          `Model '${label}' is ready.`,
          `モデル「${label}」の準備が完了しました。`
        )
      );
    } catch (err) {
      onWebLlmProgress(null);
      showToast?.(
        err instanceof Error
          ? err.message
          : lt(
              'WebLLM 모델 적재에 실패했습니다.',
              'Failed to load WebLLM model.',
              'WebLLMモデルの読み込みに失敗しました。'
            )
      );
    }
  };

  const handleUnloadWebLlm = async () => {
    await unloadWebLlmEngine();
    showToast?.(
      lt(
        'WebLLM 모델이 GPU 메모리에서 해제되었습니다.',
        'WebLLM model unloaded from GPU memory.',
        'WebLLMモデルをGPUメモリから解放しました。'
      )
    );
  };

  const isLocalSelected =
    selection.provider === 'ollama' || selection.provider === 'webllm';
  const isLocalActiveTab = activeTab === 'ollama' || activeTab === 'webllm';

  // 팝오버가 열려 있을 때는 현재 보고 있는 로컬 탭 기준, 닫혀 있을 때는 선택된 로컬 모델 기준으로 측정
  const effectiveTelemetryProvider: AiProviderType =
    isOpen && isLocalActiveTab ? activeTab : selection.provider;

  const effectiveTelemetryModelId =
    isOpen && isLocalActiveTab && activeTab !== selection.provider
      ? activeTab === 'webllm'
        ? getLoadedWebLlmModelId() || CURATED_WEBLLM_MODELS[0]?.id || ''
        : ollamaModels[0]?.name || ''
      : selection.modelId;

  const shouldEnableTelemetry = isLocalSelected || (isOpen && isLocalActiveTab);

  const telemetry = useLocalHardwareMetrics({
    provider: effectiveTelemetryProvider,
    modelId: effectiveTelemetryModelId,
    ollamaBaseUrl: normalizeOllamaBaseUrl(ollamaUrlInput),
    hoveredModelId,
    webllmProgress,
    enabled: shouldEnableTelemetry,
  });

  const isDownloadingCurrent =
    webllmProgress !== null && webllmProgress.percent < 100;

  const isCurrentInputVerified =
    Boolean(verifiedApiKey) &&
    cloudKeyInput.trim() === verifiedApiKey &&
    cloudModels.length > 0;

  const apiKeyRequiredLabel = lt('API Key 필요', 'API Key Required', 'APIキーが必要');
  const triggerDisplayLabel =
    selection.provider === 'cloud' &&
    (!verifiedApiKey || cloudModels.length === 0 || !selection.modelId)
      ? apiKeyRequiredLabel
      : selection.displayName === 'API Key 필요' || !selection.displayName
      ? apiKeyRequiredLabel
      : selection.displayName;

  return (
    <div className="md:relative flex items-center min-w-0" ref={containerRef}>
      {/* 평상시 무테(Borderless Ghost) 모델 선택 트리거 */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen((prev) => !prev)}
        className={`h-7 px-2 rounded-lg flex items-center gap-1.5 text-xs transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 ${
          isOpen
            ? 'bg-white/[0.08] text-white'
            : 'text-neutral-300 hover:text-white hover:bg-white/[0.05]'
        }`}
        title={lt('AI 모델 선택', 'Select AI Model', 'AIモデルを選択')}
      >
        {isDownloadingCurrent && (
          <Loader2 className="w-3 h-3 animate-spin text-neutral-200 shrink-0" />
        )}
        <span className="truncate max-w-[112px] sm:max-w-[126px] lg:max-w-[140px] tracking-tight">
          {triggerDisplayLabel}
        </span>
        {isDownloadingCurrent && (
          <span className="text-[11px] text-neutral-300 font-mono tabular-nums">
            {webllmProgress.percent}%
          </span>
        )}
        <ChevronDown
          className={`w-3 h-3 text-neutral-400 transition-transform duration-150 shrink-0 ${
            isOpen ? 'rotate-180 text-white' : ''
          }`}
        />
      </button>

      {/* Ollama · WebLLM 선택 시 모델 선택기 오른쪽 빈 공간에 나타나는 인라인 리소스 인디케이터 */}
      {isLocalSelected && (
        <LocalResourceInlineIndicator
          telemetry={telemetry}
          hidden={isOpen}
          onClick={() => {
            if (disabled) return;
            setActiveTab(selection.provider);
            setIsOpen((prev) => !prev);
          }}
        />
      )}

      {/* 프로스티드 블러 & 투명 그라데이션 경계선 기반 럭셔리 미니멀 팝오버 */}
      {isOpen && (
        <div
          className={`luxury-glass-border absolute bottom-full mb-2.5 max-md:left-0 max-md:right-0 md:-left-8 ${
            isLocalActiveTab
              ? 'md:w-[356px] lg:w-[392px]'
              : 'md:w-64'
          } luxury-popover-surface rounded-xl backdrop-blur-xl backdrop-saturate-150 shadow-[0_24px_56px_-12px_rgba(0,0,0,0.78),0_8px_20px_-4px_rgba(0,0,0,0.5),inset_0_1px_0_0_rgba(255,255,255,0.05)] overflow-hidden z-30`}
        >
          {/* 1. 헤어라인 에디토리얼 탭 바 */}
          <div className="relative px-3.5 pt-2.5 flex items-center justify-between gap-3 after:content-[''] after:absolute after:bottom-0 after:left-0 after:right-0 after:h-px after:bg-gradient-to-r after:from-white/[0.14] after:via-white/[0.07] after:to-white/[0.02]">
            <div className="flex items-center gap-4 sm:gap-5">
              {(['cloud', 'ollama', 'webllm'] as const).map((tab) => {
                const label =
                  tab === 'cloud' ? 'Cloud' : tab === 'ollama' ? 'Ollama' : 'WebLLM';
                const active = activeTab === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setActiveTab(tab)}
                    className={`relative z-10 pb-2 text-[11px] tracking-tight transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'text-white font-medium after:content-[""] after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[1.5px] after:bg-white/95 after:rounded-full'
                        : 'text-neutral-400/80 hover:text-neutral-200 font-normal'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {isLocalActiveTab && (
              <span className="pb-2 text-[10px] text-neutral-500 tracking-tight whitespace-nowrap select-none shrink-0">
                {lt('리소스 모니터', 'Resource Monitor', 'リソースモニター')}
              </span>
            )}
          </div>

          {/* 2. 본문 프레임 (모바일: 상하 스택 / 데스크톱 md+: 좌측 모델 선택 리스트 + 우측 VRAM·CPU 텔레메트리) */}
          <div className="p-1.5 flex flex-col md:flex-row md:h-[172px] md:items-stretch">
            <div
              className={`min-w-0 flex flex-col ${
                isLocalActiveTab
                  ? 'max-md:h-[132px] md:flex-1 md:min-h-0'
                  : 'max-md:h-[160px] md:flex-1 md:min-h-0'
              }`}
            >
              {/* Cloud 탭 */}
              {activeTab === 'cloud' && (
                <div className="flex-1 flex flex-col min-h-0 gap-1.5">
                  <div className="h-8 px-2.5 rounded-[7px] bg-black/25 focus-within:bg-black/40 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] flex items-center gap-1.5 transition-colors shrink-0">
                    <input
                      type="password"
                      value={cloudKeyInput}
                      onChange={(e) => {
                        setCloudKeyInput(e.target.value);
                        if (cloudError) setCloudError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleVerifyCloudKey();
                        }
                      }}
                      placeholder={lt('API Key 입력', 'Enter API Key', 'APIキーを入力')}
                      autoComplete="off"
                      spellCheck={false}
                      aria-label="Gemini API Key"
                      className="flex-1 min-w-0 bg-transparent border-0 no-focus-outline text-[11px] font-mono text-neutral-100 placeholder-neutral-500"
                    />
                    {cloudKeyInput.length > 0 && !isVerifyingCloudKey && (
                      <button
                        type="button"
                        onClick={() => void handleClearCloudKey()}
                        className="min-h-8 min-w-8 sm:min-h-0 sm:min-w-0 p-2 sm:p-0.5 rounded inline-flex items-center justify-center text-neutral-500 hover:text-neutral-200 transition-colors cursor-pointer shrink-0"
                        title={lt('API Key 지우기', 'Clear API Key', 'APIキーを消去')}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleVerifyCloudKey()}
                      disabled={isVerifyingCloudKey || !cloudKeyInput.trim()}
                      className={`h-[22px] px-2 -mr-1 rounded-[5px] text-[11px] font-medium flex items-center gap-1 transition-colors shrink-0 whitespace-nowrap ${
                        isVerifyingCloudKey || !cloudKeyInput.trim()
                          ? 'bg-white/[0.04] text-neutral-500 cursor-not-allowed'
                          : isCurrentInputVerified
                          ? 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 cursor-pointer'
                          : 'bg-white/[0.1] text-neutral-100 hover:bg-white/[0.18] hover:text-white cursor-pointer'
                      }`}
                      title={lt(
                        'API Key 연결 검증 및 암호화 저장',
                        'Verify & encrypt API key locally',
                        'APIキーを検証して暗号化保存'
                      )}
                    >
                      {isVerifyingCloudKey ? (
                        <Loader2 className="w-2.5 h-2.5 animate-spin text-neutral-200 shrink-0" />
                      ) : isCurrentInputVerified ? (
                        <>
                          <Check className="w-2.5 h-2.5 text-emerald-300 shrink-0" />
                          <span>{lt('검증됨', 'Verified', '検証済み')}</span>
                        </>
                      ) : (
                        <span>{lt('검증', 'Verify', '検証')}</span>
                      )}
                    </button>
                  </div>

                  {!isVerifyingCloudKey && !cloudError && cloudModels.length > 0 ? (
                    <div className="flex-1 overflow-y-auto no-scrollbar space-y-0.5">
                      {cloudModels.map((item) => {
                        const isSelected =
                          selection.provider === 'cloud' && selection.modelId === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleSelectCloudModel(item.id, item.label)}
                            className={`w-full h-8 px-2.5 rounded-[7px] text-left flex items-center justify-between gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                              isSelected
                                ? 'bg-white/[0.09] text-white'
                                : 'text-neutral-300/85 hover:bg-white/[0.05] hover:text-white'
                            }`}
                          >
                            <span className="text-xs truncate">{item.label}</span>
                            {isSelected && (
                              <Check className="w-3.5 h-3.5 text-neutral-100 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex-1 flex flex-col items-center justify-center px-2">
                      <p
                        className={`text-[11px] text-center leading-relaxed ${
                          cloudError && cloudError !== 'API Key 필요'
                            ? 'text-rose-300/90'
                            : 'text-neutral-400/85'
                        }`}
                      >
                        {isVerifyingCloudKey
                          ? lt('API Key를 검증하고 있습니다...', 'Verifying API key...', 'APIキーを検証しています...')
                          : cloudError === 'API Key 필요' || !cloudError
                          ? apiKeyRequiredLabel
                          : cloudError}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Ollama 탭 */}
              {activeTab === 'ollama' && (
                <div className="flex-1 flex flex-col min-h-0 gap-1.5 md:pr-1">
                  <div className="h-8 px-2.5 rounded-[7px] bg-black/25 focus-within:bg-black/40 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] flex items-center gap-1.5 transition-colors shrink-0">
                    <input
                      type="text"
                      value={ollamaUrlInput}
                      onChange={(e) => setOllamaUrlInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void syncOllamaModels(ollamaUrlInput);
                        }
                      }}
                      placeholder="http://127.0.0.1:11434"
                      aria-label={lt('Ollama 서버 주소', 'Ollama server URL', 'OllamaサーバーURL')}
                      className="flex-1 min-w-0 bg-transparent border-0 no-focus-outline text-[11px] font-mono text-neutral-100 placeholder-neutral-500"
                    />
                    <button
                      type="button"
                      onClick={() => void syncOllamaModels(ollamaUrlInput)}
                      disabled={isLoadingOllama}
                      className="min-h-8 min-w-8 sm:min-h-0 sm:min-w-0 p-2 sm:p-1 -mr-1 rounded-md inline-flex items-center justify-center text-neutral-400 hover:text-white transition-colors cursor-pointer shrink-0"
                      title={lt(
                        '로컬 모델 새로고침 (5초 타임아웃 · CORS 차단 시 프록시 자동 우회)',
                        'Refresh local models (5s timeout · auto-proxy on CORS block)',
                        'ローカルモデルを更新（5秒タイムアウト・CORS時はプロキシ経由）'
                      )}
                    >
                      <RefreshCw
                        className={`w-3 h-3 ${isLoadingOllama ? 'animate-spin text-neutral-100' : ''}`}
                      />
                    </button>
                  </div>

                  {ollamaModels.length > 0 ? (
                    <div className="flex-1 overflow-y-auto no-scrollbar space-y-0.5">
                      {ollamaModels.map((m) => {
                        const isSelected =
                          selection.provider === 'ollama' && selection.modelId === m.name;
                        return (
                          <button
                            key={m.name}
                            type="button"
                            onMouseEnter={() => setHoveredModelId(m.name)}
                            onMouseLeave={() => setHoveredModelId(null)}
                            onClick={() => handleSelectOllamaModel(m.name)}
                            className={`w-full h-8 px-2.5 rounded-[7px] text-left flex items-center justify-between gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                              isSelected
                                ? 'bg-white/[0.09] text-white'
                                : 'text-neutral-300/85 hover:bg-white/[0.05] hover:text-white'
                            }`}
                          >
                            <span className="text-xs font-mono truncate">{m.name}</span>
                            {isSelected ? (
                              <Check className="w-3.5 h-3.5 text-neutral-100 shrink-0" />
                            ) : m.parameterSize ? (
                              <span className="text-[11px] text-neutral-400/80 font-mono tabular-nums shrink-0">
                                {m.parameterSize}
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex-1 flex flex-col items-center justify-center px-2 gap-2">
                      <p className="text-[11px] text-neutral-400/85 text-center leading-relaxed">
                        {isLoadingOllama
                          ? lt('로컬 모델을 확인하고 있습니다...', 'Checking local models...', 'ローカルモデルを確認中...')
                          : ollamaError ||
                            lt(
                              '로컬 서버가 연결되지 않았습니다',
                              'Local server is not connected',
                              'ローカルサーバーに接続されていません'
                            )}
                      </p>

                      {!isLoadingOllama &&
                        (ollamaDiagnostic === 'cors_blocked' || Boolean(ollamaCorsCommand)) && (
                          <button
                            type="button"
                            onClick={() => void handleCopyCorsCommand()}
                            className="h-6 px-2 rounded-md bg-white/[0.05] hover:bg-white/[0.1] text-[10px] font-mono text-neutral-300 hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                            title={lt(
                              '클릭하여 터미널 CORS 허용 실행 명령 복사',
                              'Click to copy terminal CORS command',
                              'クリックしてCORS許可コマンドをコピー'
                            )}
                          >
                            <span>OLLAMA_ORIGINS=&quot;*&quot;</span>
                            <Copy className="w-2.5 h-2.5 text-neutral-400 shrink-0" />
                          </button>
                        )}
                    </div>
                  )}
                </div>
              )}

              {/* WebLLM 탭 */}
              {activeTab === 'webllm' && (
                <div className="flex-1 overflow-y-auto no-scrollbar space-y-0.5 md:pr-1">
                  {!webGpuSupported ? (
                    <div className="h-full flex items-center justify-center px-2">
                      <p className="text-[11px] text-neutral-400/80 text-center">
                        {lt(
                          '현재 브라우저에서 WebGPU를 지원하지 않습니다',
                          'WebGPU is not supported in this browser',
                          '現在のブラウザはWebGPUに対応していません'
                        )}
                      </p>
                    </div>
                  ) : (
                    CURATED_WEBLLM_MODELS.map((m) => {
                      const isSelected =
                        selection.provider === 'webllm' && selection.modelId === m.id;
                      const isLoaded = getLoadedWebLlmModelId() === m.id;
                      const isCached = cachedWebLlmIds.has(m.id) || isLoaded;
                      const isThisLoading =
                        webllmProgress !== null && webllmProgress.modelId === m.id;

                      return (
                        <button
                          key={m.id}
                          type="button"
                          disabled={webllmProgress !== null && !isThisLoading}
                          onMouseEnter={() => setHoveredModelId(m.id)}
                          onMouseLeave={() => setHoveredModelId(null)}
                          onClick={() => void handleSelectWebLlmModel(m.id, m.label)}
                          className={`relative w-full h-8 px-2.5 rounded-[7px] text-left flex items-center justify-between gap-2 transition-colors cursor-pointer whitespace-nowrap overflow-hidden disabled:opacity-40 ${
                            isSelected
                              ? 'bg-white/[0.09] text-white'
                              : 'text-neutral-300/85 hover:bg-white/[0.05] hover:text-white'
                          }`}
                        >
                          <span className="text-xs truncate">{m.label}</span>

                          {isThisLoading ? (
                            <span className="text-[11px] font-mono tabular-nums text-neutral-100 shrink-0">
                              {webllmProgress.percent}%
                            </span>
                          ) : isSelected && isLoaded ? (
                            <Check className="w-3.5 h-3.5 text-neutral-100 shrink-0" />
                          ) : isCached ? (
                            <span className="text-[10px] text-neutral-300 shrink-0">
                              {lt('준비됨', 'Ready', '準備完了')}
                            </span>
                          ) : (
                            <span className="text-[11px] text-neutral-400/80 font-mono tabular-nums shrink-0">
                              {m.sizeLabel}
                            </span>
                          )}

                          {isThisLoading && (
                            <progress
                              value={Math.max(3, webllmProgress.percent)}
                              max={100}
                              className="absolute bottom-0 left-2 right-2 w-[calc(100%-1rem)] h-[1.5px] appearance-none bg-transparent overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:bg-white/85 [&::-moz-progress-bar]:bg-white/85"
                            />
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            {/* Ollama · WebLLM 선택 시 모델 리스트 우측 빈 공간에 렌더링되는 럭셔리 VRAM · CPU 인디케이터 */}
            {isLocalActiveTab && (
              <LocalResourceTelemetryPanel
                telemetry={telemetry}
                onUnloadWebLlm={() => void handleUnloadWebLlm()}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
};
