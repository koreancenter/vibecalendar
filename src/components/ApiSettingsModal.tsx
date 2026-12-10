import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Eye, EyeOff, KeyRound, Loader2, Trash2, X } from 'lucide-react';
import { CloudModelOption, verifyCloudApiKey } from '../services/agentApi';
import {
  clearSavedCloudApiKey,
  ensureCloudKeyHydrated,
  getCachedCloudApiKey,
  saveVerifiedCloudApiKey,
} from '../utils/cloudApiKeyStorage';
import { HelpTooltip } from './common/HelpTooltip';
import { useLocaleText } from '../i18n/useLocaleText';

export type ApiConnectivityState = 'idle' | 'testing' | 'connected' | 'error';

interface ApiSettingsModalProps {
  isOpen: boolean;
  alertMessage?: string | null;
  onClose: () => void;
  showToast?: (msg: string) => void;
}

const CONNECTIVITY_CHIP_META: Record<
  ApiConnectivityState,
  {
    label: 'Idle' | 'Testing' | 'Connected' | 'Error';
    chipClass: string;
    dotClass: string;
  }
> = {
  idle: {
    label: 'Idle',
    chipClass: 'bg-white/[0.04] border-white/[0.09] text-neutral-300',
    dotClass: 'bg-neutral-500',
  },
  testing: {
    label: 'Testing',
    chipClass: 'bg-amber-500/[0.11] border-amber-400/25 text-amber-200',
    dotClass: 'bg-amber-400 animate-pulse',
  },
  connected: {
    label: 'Connected',
    chipClass: 'bg-emerald-500/[0.11] border-emerald-400/25 text-emerald-200',
    dotClass: 'bg-emerald-400',
  },
  error: {
    label: 'Error',
    chipClass: 'bg-rose-500/[0.11] border-rose-400/25 text-rose-200',
    dotClass: 'bg-rose-400',
  },
};

export const ApiSettingsModal: React.FC<ApiSettingsModalProps> = ({
  isOpen,
  alertMessage = null,
  onClose,
  showToast,
}) => {
  const { lt } = useLocaleText();
  const [keyInput, setKeyInput] = useState('');
  const [showPlainKey, setShowPlainKey] = useState(false);
  const [storedKey, setStoredKey] = useState('');
  const [testedKey, setTestedKey] = useState('');
  const [testedModels, setTestedModels] = useState<CloudModelOption[]>([]);
  const [isTesting, setIsTesting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [connectivityState, setConnectivityState] = useState<ApiConnectivityState>('idle');
  const [pingMs, setPingMs] = useState<number | null>(null);
  const [liveElapsedMs, setLiveElapsedMs] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    setShowPlainKey(false);
    setIsTesting(false);
    setIsSaving(false);
    setPingMs(null);
    setLiveElapsedMs(0);
    setErrorBanner(alertMessage || null);
    setConnectivityState(alertMessage ? 'error' : 'idle');

    let mounted = true;
    void ensureCloudKeyHydrated().then(({ apiKey, models }) => {
      if (!mounted) return;
      if (alertMessage) {
        // 401 만료·권한 오류로 열린 경우 즉시 새 키를 입력할 수 있도록 입력란 초기화
        setStoredKey('');
        setKeyInput('');
        setTestedKey('');
        setTestedModels([]);
        setConnectivityState('error');
      } else {
        setStoredKey(apiKey);
        setKeyInput(apiKey);
        setTestedKey(apiKey);
        setTestedModels(models);
        setConnectivityState(apiKey && models.length > 0 ? 'connected' : 'idle');
      }
      window.setTimeout(() => {
        inputRef.current?.focus();
      }, 40);
    });

    return () => {
      mounted = false;
    };
  }, [isOpen, alertMessage]);

  useEffect(() => {
    if (!isOpen || connectivityState !== 'testing') return;

    const startedAt = performance.now();
    setLiveElapsedMs(1);

    const timerId = window.setInterval(() => {
      setLiveElapsedMs(Math.max(1, Math.round(performance.now() - startedAt)));
    }, 35);

    return () => {
      window.clearInterval(timerId);
    };
  }, [isOpen, connectivityState]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const trimmedInput = keyInput.trim();
  const isVerifiedMatch =
    Boolean(trimmedInput) && trimmedInput === testedKey && testedModels.length > 0;
  const hasSavedStoredKey = Boolean(storedKey || getCachedCloudApiKey());

  const handleTestConnectivity = async () => {
    if (!trimmedInput || isTesting || isSaving) {
      if (!trimmedInput) {
        setConnectivityState('error');
        setPingMs(null);
        setErrorBanner(lt('Gemini API Key를 입력해 주세요.', 'Please enter your Gemini API Key.', 'Gemini API Keyを入力してください。'));
      }
      return;
    }

    setIsTesting(true);
    setConnectivityState('testing');
    setPingMs(null);
    setErrorBanner(null);

    try {
      const res = await verifyCloudApiKey(trimmedInput);
      const measuredMs = typeof res.latencyMs === 'number' ? res.latencyMs : null;

      if (!res.ok || res.models.length === 0) {
        setTestedKey('');
        setTestedModels([]);
        setConnectivityState('error');
        setPingMs(measuredMs);
        setErrorBanner(res.error || lt('유효하지 않은 API Key입니다.', 'Invalid API Key.', '無効なAPI Keyです。'));
        return;
      }

      setTestedKey(trimmedInput);
      setTestedModels(res.models);
      setConnectivityState('connected');
      setPingMs(measuredMs);
      setErrorBanner(null);
    } catch {
      setTestedKey('');
      setTestedModels([]);
      setConnectivityState('error');
      setPingMs(null);
      setErrorBanner(lt('API Key 연결 검증에 실패했습니다.', 'Failed to verify API Key connection.', 'API Key接続の検証に失敗しました。'));
    } finally {
      setIsTesting(false);
    }
  };

  const handleSaveVerifiedKey = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!trimmedInput || isTesting || isSaving) {
      if (!trimmedInput) {
        setConnectivityState('error');
        setPingMs(null);
        setErrorBanner(lt('Gemini API Key를 입력해 주세요.', 'Please enter your Gemini API Key.', 'Gemini API Keyを入力してください。'));
        inputRef.current?.focus();
      }
      return;
    }

    setIsSaving(true);
    setErrorBanner(null);

    try {
      let modelsToPersist = isVerifiedMatch ? testedModels : [];
      if (!isVerifiedMatch) {
        setConnectivityState('testing');
        setPingMs(null);

        const res = await verifyCloudApiKey(trimmedInput);
        const measuredMs = typeof res.latencyMs === 'number' ? res.latencyMs : null;

        if (!res.ok || res.models.length === 0) {
          setTestedKey('');
          setTestedModels([]);
          setConnectivityState('error');
          setPingMs(measuredMs);
          setErrorBanner(res.error || lt('유효하지 않은 API Key입니다.', 'Invalid API Key.', '無効なAPI Keyです。'));
          return;
        }
        modelsToPersist = res.models;
        setTestedKey(trimmedInput);
        setTestedModels(res.models);
        setConnectivityState('connected');
        setPingMs(measuredMs);
      }

      await saveVerifiedCloudApiKey(trimmedInput, modelsToPersist);
      setStoredKey(trimmedInput);
      showToast?.(lt('Gemini API Key 연결이 검증되어 안전하게 암호화 저장되었습니다.', 'Gemini API Key verified and securely encrypted locally.', 'Gemini API Keyが検証され、安全に暗号化保存されました。'));
      onClose();
    } catch {
      setConnectivityState('error');
      setErrorBanner(lt('API Key 저장 중 오류가 발생했습니다.', 'An error occurred while saving the API Key.', 'API Keyの保存中にエラーが発生しました。'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteSavedKey = async () => {
    await clearSavedCloudApiKey();
    setStoredKey('');
    setKeyInput('');
    setTestedKey('');
    setTestedModels([]);
    setConnectivityState('idle');
    setPingMs(null);
    setErrorBanner(null);
    showToast?.(lt('저장된 Cloud API Key가 삭제되었습니다.', 'Saved Cloud API Key deleted.', '保存されたCloud API Keyが削除されました。'));
    inputRef.current?.focus();
  };

  const chipMeta = CONNECTIVITY_CHIP_META[connectivityState];

  const statusDetailText = (() => {
    if (connectivityState === 'testing') {
      return lt('실시간 연결 확인 중...', 'Checking live connection...', '接続を確認中...');
    }
    if (connectivityState === 'connected') {
      return testedModels.length > 0
        ? lt(`사용 가능 모델 ${testedModels.length}개`, `${testedModels.length} models available`, `利用可能モデル ${testedModels.length}件`)
        : lt('연결 확인됨', 'Connected', '接続確認済み');
    }
    if (connectivityState === 'error') {
      return alertMessage && errorBanner === alertMessage
        ? lt('인증 만료 · 재입력 필요', 'Auth expired · Re-entry required', '認証期限切れ · 再入力が必要です')
        : lt('연결 확인 실패', 'Connection check failed', '接続確認失敗');
    }
    return trimmedInput
      ? lt('연결 검증 대기', 'Ready to verify', '検証待機')
      : lt('API Key 입력 대기', 'Waiting for API Key', 'API Key入力待機');
  })();

  const pingDisplayText = (() => {
    if (connectivityState === 'testing') {
      return `${liveElapsedMs} ms`;
    }
    if (pingMs !== null) {
      return `${pingMs} ms`;
    }
    return '-- ms';
  })();

  const pingToneClass = (() => {
    if (connectivityState === 'testing') {
      return 'text-amber-200';
    }
    if (connectivityState === 'connected' && pingMs !== null) {
      return pingMs < 800 ? 'text-emerald-300' : 'text-amber-200';
    }
    if (connectivityState === 'error' && pingMs !== null) {
      return 'text-rose-300';
    }
    return 'text-neutral-500';
  })();

  return (
    <div
      className="fixed inset-0 z-[75] bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-settings-modal-title"
    >
      <form
        onSubmit={(e) => void handleSaveVerifiedKey(e)}
        className="luxury-glass-border luxury-popover-surface w-full max-w-[400px] rounded-2xl backdrop-blur-xl backdrop-saturate-150 shadow-[0_24px_56px_-12px_rgba(0,0,0,0.78),0_8px_20px_-4px_rgba(0,0,0,0.5),inset_0_1px_0_0_rgba(255,255,255,0.05)] overflow-hidden select-none"
      >
        {/* 상단 헤더 */}
        <div className="px-5 pt-4 pb-3.5 border-b border-white/[0.06] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <KeyRound className="w-4 h-4 text-neutral-300 shrink-0" strokeWidth={1.75} />
            <h2
              id="api-settings-modal-title"
              className="text-sm font-semibold text-white tracking-tight truncate"
            >
              {lt('API 설정', 'API Settings', 'API設定')}
            </h2>
            <HelpTooltip
              title={lt('AI 모델 및 클라우드 연동 자격증명', 'AI Model & Cloud Credentials', 'AIモデル・クラウド連携認証')}
              content={lt(
                'Google Gemini API 키와 외부 연동 자격증명을 설정합니다. 민감한 키는 로컬 보안 저장소에만 안전하게 유지됩니다.',
                'Configure your Google Gemini API key and cloud credentials. Sensitive keys remain encrypted in local storage only.',
                'Google Gemini APIキーと外部連携認証を設定します。キーはローカルの暗号化ストレージにのみ安全に保持されます。'
              )}
              align="left"
              placement="bottom"
            />
          </div>

          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 sm:w-7 sm:h-7 rounded-lg flex items-center justify-center text-neutral-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
            aria-label={lt('닫기', 'Close', '閉じる')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 본문 */}
        <div className="p-5 space-y-3.5">
          {errorBanner && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-xl bg-rose-500/[0.09] border border-rose-500/25 flex items-start gap-2.5 text-xs text-rose-200 leading-relaxed select-text"
            >
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{errorBanner}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="cloud-gemini-api-key-input"
                className="text-xs font-medium text-neutral-300"
              >
                Gemini API Key
              </label>

              {hasSavedStoredKey && (
                <button
                  type="button"
                  onClick={() => void handleDeleteSavedKey()}
                  className="text-[11px] text-neutral-400 hover:text-rose-300 flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>{lt('저장된 키 삭제', 'Delete saved key', '保存済みキーを削除')}</span>
                </button>
              )}
            </div>

            <div className="h-10 px-3 rounded-xl bg-black/30 border border-white/[0.08] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] flex items-center gap-1.5">
              <input
                ref={inputRef}
                id="cloud-gemini-api-key-input"
                type={showPlainKey ? 'text' : 'password'}
                value={keyInput}
                onChange={(e) => {
                  const val = e.target.value;
                  const nextTrimmed = val.trim();
                  setKeyInput(val);

                  if (errorBanner && !alertMessage) {
                    setErrorBanner(null);
                  }
                  if (nextTrimmed && alertMessage && errorBanner === alertMessage) {
                    setErrorBanner(null);
                  }

                  if (Boolean(nextTrimmed) && nextTrimmed === testedKey && testedModels.length > 0) {
                    setConnectivityState('connected');
                  } else {
                    setConnectivityState('idle');
                    setPingMs(null);
                  }
                }}
                placeholder={lt('Gemini API Key 입력', 'Enter Gemini API Key', 'Gemini API Keyを入力')}
                autoComplete="off"
                spellCheck={false}
                className="flex-1 min-w-0 bg-transparent border-0 no-focus-outline text-xs font-mono text-neutral-100 placeholder-neutral-500"
              />

              {keyInput.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setKeyInput('');
                    setTestedKey('');
                    setTestedModels([]);
                    setConnectivityState('idle');
                    setPingMs(null);
                    setErrorBanner(null);
                    inputRef.current?.focus();
                  }}
                  className="min-h-8 min-w-8 sm:min-h-0 sm:min-w-0 p-2 sm:p-1 rounded-md inline-flex items-center justify-center text-neutral-500 hover:text-neutral-200 transition-colors cursor-pointer shrink-0"
                  title={lt('입력 지우기', 'Clear input', '入力をクリア')}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowPlainKey((prev) => !prev)}
                className="min-h-8 min-w-8 sm:min-h-0 sm:min-w-0 p-2 sm:p-1 -mr-1 rounded-md inline-flex items-center justify-center text-neutral-500 hover:text-neutral-200 transition-colors cursor-pointer shrink-0"
                title={showPlainKey ? lt('키 숨기기', 'Hide key', 'キーを隠す') : lt('키 표시', 'Show key', 'キーを表示')}
              >
                {showPlainKey ? (
                  <EyeOff className="w-3.5 h-3.5" />
                ) : (
                  <Eye className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* 실시간 연결 상태 및 Ping 지연시간 인디케이터 */}
          <div
            id="connectivity-status"
            data-testid="connectivity-status"
            data-status={connectivityState}
            role="status"
            aria-live="polite"
            className="pt-0.5 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] font-medium tracking-tight shrink-0 transition-colors ${chipMeta.chipClass}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${chipMeta.dotClass}`} />
                <span>{chipMeta.label}</span>
              </span>
              <span className="text-[11px] text-neutral-400 truncate">{statusDetailText}</span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums text-[11px]">
              <span className="text-neutral-500">ping</span>
              <span className={pingToneClass}>{pingDisplayText}</span>
            </div>
          </div>

          <div className="pt-2.5 border-t border-white/[0.05] flex items-center justify-between gap-2 text-[11px] text-neutral-400">
            <span className="truncate">
              {isVerifiedMatch && storedKey === trimmedInput
                ? lt('브라우저 로컬 스토리지에 암호화 저장됨', 'Encrypted in browser local storage', 'ブラウザのローカルストレージに暗号化保存済み')
                : lt('검증을 통과한 키만 기기에 암호화 저장됩니다', 'Only verified keys are encrypted & saved locally', '検証済みのキーのみ端末に暗号化保存されます')}
            </span>
            <span className="text-[11px] text-[var(--text-muted)] font-mono shrink-0">AES-256-GCM</span>
          </div>
        </div>

        {/* 하단 액션 바 */}
        <div className="px-5 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:pb-3.5 border-t border-white/[0.06] bg-black/20 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => void handleTestConnectivity()}
            disabled={!trimmedInput || isTesting || isSaving}
            className="h-8 px-3.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.13] disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium text-neutral-200 hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            {isTesting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-neutral-300" />
                <span>{lt('검증 중...', 'Testing...', '検証中...')}</span>
              </>
            ) : (
              <span>{lt('연결 검증', 'Test Connection', '接続テスト')}</span>
            )}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3.5 rounded-lg text-xs font-medium text-neutral-400 hover:text-neutral-200 hover:bg-white/[0.05] transition-colors cursor-pointer whitespace-nowrap"
            >
              {lt('취소', 'Cancel', 'キャンセル')}
            </button>

            <button
              type="submit"
              disabled={!trimmedInput || isTesting || isSaving}
              className="h-8 px-4 rounded-lg bg-white text-neutral-950 hover:bg-neutral-200 disabled:bg-white/[0.08] disabled:text-neutral-500 disabled:cursor-not-allowed text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-neutral-600" />
                  <span>{lt('저장 중...', 'Saving...', '保存中...')}</span>
                </>
              ) : (
                <span>{lt('저장', 'Save', '保存')}</span>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
