import React, { useEffect, useRef, useState } from 'react';
import { Fingerprint, Loader2, Lock, LockOpen, Shield, X } from 'lucide-react';
import {
  AutoLockMinutesOption,
  PinLengthOption,
} from '../../utils/vaultCrypto';
import { BiometricUserCancelledError } from '../../utils/webauthnBiometrics';
import { TopBarTooltip } from '../common/TopBarTooltip';
import { useLocaleText } from '../../i18n/useLocaleText';

interface VaultControlMenuProps {
  isVaultEncrypted: boolean;
  isBiometricEnabled: boolean;
  isBiometricHardwareAvailable: boolean;
  autoLockMinutes: AutoLockMinutesOption;
  onChangeAutoLockMinutes: (minutes: AutoLockMinutesOption) => void;
  onToggleBiometrics: (enable: boolean) => Promise<void>;
  onLockNow: () => void;
  onReturnToIntroGate: () => void;
  onSetupOrChangePin: (
    newPin: string,
    pinLength: PinLengthOption,
    enableBiometricsAfterSetup?: boolean
  ) => Promise<void>;
  onDisableVaultEncryption: () => void;
  hasSampleData?: boolean;
  onLoadSampleData?: () => void;
  onClearSampleData?: () => void;
}

export const VaultControlMenu: React.FC<VaultControlMenuProps> = ({
  isVaultEncrypted,
  isBiometricEnabled,
  isBiometricHardwareAvailable,
  autoLockMinutes,
  onChangeAutoLockMinutes,
  onToggleBiometrics,
  onLockNow,
  onReturnToIntroGate,
  onSetupOrChangePin,
  onDisableVaultEncryption,
  hasSampleData = false,
  onLoadSampleData,
  onClearSampleData,
}) => {
  const { lt } = useLocaleText();
  const [isOpen, setIsOpen] = useState(false);
  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  const [pinLength, setPinLength] = useState<PinLengthOption>(4);
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [enrollBioAfterPin, setEnrollBioAfterPin] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [isSavingPin, setIsSavingPin] = useState(false);

  const [isTogglingBio, setIsTogglingBio] = useState(false);
  const [bioFeedbackError, setBioFeedbackError] = useState<string | null>(null);

  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) {
      setBioFeedbackError(null);
      return;
    }
    const handleOutsideClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen]);

  const openPinSetupModal = (enrollBiometrics = false) => {
    setIsOpen(false);
    setPinLength(4);
    setPinInput('');
    setPinConfirm('');
    setEnrollBioAfterPin(enrollBiometrics);
    setPinError(null);
    setIsPinModalOpen(true);
  };

  const handleBiometricSwitchClick = async () => {
    if (isTogglingBio) return;
    setIsTogglingBio(true);
    setBioFeedbackError(null);
    try {
      await onToggleBiometrics(!isBiometricEnabled);
    } catch (err) {
      if (err instanceof BiometricUserCancelledError) {
        setBioFeedbackError(
          lt('생체 인증 등록이 취소되었습니다.', 'Biometric enrollment was cancelled.', '生体認証の登録がキャンセルされました。')
        );
      } else {
        setBioFeedbackError(
          err instanceof Error
            ? err.message
            : lt(
                '생체 인증 설정을 변경하는 중 오류가 발생했습니다.',
                'Failed to update biometric settings.',
                '生体認証設定の変更中にエラーが発生しました。'
              )
        );
      }
    } finally {
      setIsTogglingBio(false);
    }
  };

  const handleSubmitPinModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!new RegExp(`^[0-9]{${pinLength}}$`).test(pinInput)) {
      setPinError(
        lt(
          `숫자 ${pinLength}자리를 정확히 입력해 주세요.`,
          `Please enter an exact ${pinLength}-digit PIN.`,
          `${pinLength}桁の数字を正確に入力してください。`
        )
      );
      return;
    }
    if (pinInput !== pinConfirm) {
      setPinError(
        lt(
          '입력한 두 PIN이 일치하지 않습니다.',
          'The two PIN entries do not match.',
          '入力した2つのPINが一致しません。'
        )
      );
      return;
    }

    setIsSavingPin(true);
    setPinError(null);
    try {
      await onSetupOrChangePin(
        pinInput,
        pinLength,
        !isVaultEncrypted && enrollBioAfterPin
      );
      setIsPinModalOpen(false);
    } catch (err) {
      setPinError(
        err instanceof Error
          ? err.message
          : lt(
              '암호화 볼트 설정 중 오류가 발생했습니다.',
              'Failed to configure encrypted vault.',
              '暗号化ボールト設定中にエラーが発生しました。'
            )
      );
    } finally {
      setIsSavingPin(false);
    }
  };

  return (
    <div ref={menuRef} className="relative flex items-center shrink-0">
      <TopBarTooltip
        label={
          isVaultEncrypted
            ? lt('보안 볼트 활성', 'Security Vault Active', 'セキュリティボールト有効')
            : lt('보안 볼트', 'Security Vault', 'セキュリティボールト')
        }
        shortcut={isVaultEncrypted ? '⌘L' : undefined}
        align="right"
        disabled={isOpen}
      >
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-label={lt('로컬 볼트 및 보안 메뉴', 'Local vault and security menu', 'ローカルボールト・セキュリティメニュー')}
          aria-expanded={isOpen}
          className={`relative h-8 w-8 sm:h-7 sm:w-7 rounded-lg flex items-center justify-center transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--border-strong)] ${
            isOpen
              ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
          }`}
        >
          {isVaultEncrypted ? (
            <Lock className="w-[15px] h-[15px]" strokeWidth={1.65} />
          ) : (
            <LockOpen className="w-[15px] h-[15px]" strokeWidth={1.65} />
          )}
        </button>
      </TopBarTooltip>

      {isOpen && (
        <div
          style={{ background: 'var(--glass-popover-bg)' }}
          className="luxury-glass-border absolute right-0 top-full mt-2 w-72 rounded-xl backdrop-blur-xl backdrop-saturate-150 shadow-[0_24px_56px_-12px_rgba(0,0,0,0.45),0_8px_20px_-4px_rgba(0,0,0,0.22)] py-2 z-50 text-xs text-[var(--text-primary)] select-none overflow-hidden"
        >
          {/* 1. 볼트 암호화 상태 헤더 */}
          <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)] space-y-0.5">
            <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
              <span>
                {isVaultEncrypted
                  ? lt('AES-256-GCM 암호화 활성', 'AES-256-GCM Encryption Active', 'AES-256-GCM 暗号化有効')
                  : lt('잠금 없이 둘러보는 중', 'Browsing Unlocked', 'ロックなしで閲覧中')}
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">
              {isVaultEncrypted
                ? isBiometricEnabled
                  ? lt('PIN 및 하드웨어 생체 인증 잠금 해제 보호 중', 'Protected by PIN and hardware biometrics', 'PINおよびハードウェア生体認証で保護中')
                  : lt('로컬 스토리지 평문 제거 및 암호화 적용됨', 'Plaintext wiped; local storage encrypted', 'ローカルストレージの平文を削除し暗号化済み')
                : lt('PIN을 설정하면 일정이 암호화 보관됩니다', 'Set a PIN to encrypt your schedule locally', 'PINを設定すると予定が暗号化保存されます')}
            </p>
          </div>

          {/* 2. PIN 잠금 · WebAuthn 생체 인증 · 자동 잠금 */}
          {isVaultEncrypted ? (
            <>
              <div className="py-1 border-b border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onLockNow();
                  }}
                  className="w-full px-3.5 py-2 flex items-center justify-between hover:bg-[var(--bg-hover)] text-[var(--text-primary)] font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap"
                >
                  <span>{lt('즉시 볼트 잠금', 'Lock Vault Now', '今すぐボールトをロック')}</span>
                  <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                    ⌘L
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => openPinSetupModal(false)}
                  className="w-full px-3.5 py-2 text-left hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150 cursor-pointer whitespace-nowrap"
                >
                  {lt('PIN 번호 변경', 'Change PIN', 'PIN番号を変更')}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onDisableVaultEncryption();
                  }}
                  className="w-full px-3.5 py-2 text-left hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors duration-150 cursor-pointer whitespace-nowrap"
                >
                  {lt('볼트 암호화 해제 (일반 모드)', 'Disable Vault Encryption', 'ボールト暗号化を解除 (通常モード)')}
                </button>
              </div>

              <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)] space-y-1.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <Fingerprint
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isBiometricEnabled
                          ? 'text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)]'
                      }`}
                      strokeWidth={1.75}
                    />
                    <span className="text-xs font-medium text-[var(--text-primary)] whitespace-nowrap">
                      {lt('WebAuthn 생체 인증 설정', 'WebAuthn Biometrics', 'WebAuthn 生体認証設定')}
                    </span>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={isBiometricEnabled}
                    aria-label={lt('WebAuthn 생체 인증 설정', 'Toggle WebAuthn biometrics', 'WebAuthn 生体認証を切り替え')}
                    disabled={isTogglingBio}
                    onClick={handleBiometricSwitchClick}
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-150 cursor-pointer disabled:opacity-50 ${
                      isBiometricEnabled
                        ? 'bg-[var(--text-primary)] border-[var(--text-primary)]'
                        : 'bg-[var(--bg-hover)] border-[var(--border-strong)]'
                    }`}
                  >
                    {isTogglingBio ? (
                      <Loader2
                        className={`w-3 h-3 mx-auto animate-spin ${
                          isBiometricEnabled
                            ? 'text-[var(--bg-canvas)]'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      />
                    ) : (
                      <span
                        className={`inline-block h-3.5 w-3.5 rounded-full transition-transform duration-150 ${
                          isBiometricEnabled
                            ? 'translate-x-[17px] bg-[var(--bg-canvas)]'
                            : 'translate-x-[2px] bg-[var(--text-muted)]'
                        }`}
                      />
                    )}
                  </button>
                </div>

                <p className="text-[11px] text-[var(--text-muted)] leading-snug">
                  {isBiometricEnabled
                    ? lt('Face ID · Touch ID · 지문으로 빠르게 잠금을 해제합니다.', 'Quickly unlock with Face ID, Touch ID, or fingerprint.', 'Face ID · Touch ID · 指紋で素早くロック解除します。')
                    : isBiometricHardwareAvailable
                      ? lt('기기 생체 인증을 등록해 PIN 입력 없이 빠르게 해제합니다.', 'Enroll device biometrics for fast PIN-free unlock.', '端末の生体認証を登録し、PINなしで素早く解除します。')
                      : lt('독립 브라우저 탭 및 생체 인식 지원 기기에서 등록할 수 있습니다.', 'Available in standalone browser tabs on supported biometric devices.', '独立ブラウザタブおよび生体認証対応端末で登録できます。')}
                </p>

                {bioFeedbackError && (
                  <p className="text-[11px] text-amber-400 light:text-amber-700 leading-snug pt-0.5 select-text">
                    {bioFeedbackError}
                  </p>
                )}
              </div>

              <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)] space-y-2">
                <span className="text-[11px] text-[var(--text-muted)] block">
                  {lt('자리 비움 자동 잠금', 'Auto-Lock After Inactivity', '離席時の自動ロック')}
                </span>
                <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-[var(--bg-hover)] border border-[var(--border-subtle)]">
                  {(
                    [
                      { value: 5, label: lt('5분', '5m', '5分') },
                      { value: 15, label: lt('15분', '15m', '15分') },
                      { value: 30, label: lt('30분', '30m', '30分') },
                      { value: 0, label: lt('꺼짐', 'Off', 'オフ') },
                    ] as const
                  ).map((opt) => {
                    const selected = autoLockMinutes === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => onChangeAutoLockMinutes(opt.value)}
                        className={`py-1 rounded-md text-[11px] tabular-nums transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                          selected
                            ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium border border-[var(--border-subtle)]'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <div className="py-1 border-b border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => openPinSetupModal(false)}
                className="w-full px-3.5 py-2 text-left hover:bg-[var(--bg-hover)] text-[var(--text-primary)] font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap"
              >
                {lt('AES-256-GCM PIN 잠금 설정', 'Enable AES-256-GCM PIN Lock', 'AES-256-GCM PINロックを設定')}
              </button>

              <button
                type="button"
                onClick={() => openPinSetupModal(isBiometricHardwareAvailable)}
                className="w-full px-3.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150 cursor-pointer whitespace-nowrap"
              >
                <span className="flex items-center gap-2">
                  <Fingerprint className="w-3.5 h-3.5 shrink-0" strokeWidth={1.7} />
                  <span>{lt('WebAuthn 생체 인증 설정', 'Configure WebAuthn Biometrics', 'WebAuthn 生体認証設定')}</span>
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  {isBiometricHardwareAvailable
                    ? lt('지원', 'Ready', '対応')
                    : lt('PIN 필요', 'PIN Req.', 'PIN必須')}
                </span>
              </button>
            </div>
          )}

          {/* 3. 인트로 게이트 및 샘플 데이터 제어 */}
          <div className="py-1">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                onReturnToIntroGate();
              }}
              className="w-full px-3.5 py-2 text-left hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150 cursor-pointer whitespace-nowrap"
            >
              {lt('인트로 게이트로 이동', 'Return to Intro Gate', 'イントロゲートへ移動')}
            </button>

            {onLoadSampleData && (
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onLoadSampleData();
                }}
                className="w-full px-3.5 py-2 text-left hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150 cursor-pointer whitespace-nowrap"
              >
                {lt('샘플 데이터 불러오기', 'Load Sample Data', 'サンプルデータを読み込む')}
              </button>
            )}

            {hasSampleData && onClearSampleData && (
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onClearSampleData();
                }}
                className="w-full px-3.5 py-2 text-left hover:bg-[var(--bg-hover)] text-amber-400 transition-colors duration-150 cursor-pointer whitespace-nowrap"
              >
                {lt('샘플 데이터 비우기', 'Clear Sample Data', 'サンプルデータを削除')}
              </button>
            )}
          </div>
        </div>
      )}

      {/* 워크스페이스 내부 PIN 설정 / 변경 모달 */}
      {isPinModalOpen && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/70 backdrop-blur-xs px-4"
          role="dialog"
          aria-modal="true"
          aria-label={lt('AES-256-GCM PIN 설정', 'AES-256-GCM PIN Setup', 'AES-256-GCM PIN設定')}
          onClick={() => setIsPinModalOpen(false)}
        >
          <form
            onSubmit={handleSubmitPinModal}
            onClick={(e) => e.stopPropagation()}
            style={{ background: 'var(--glass-popover-bg)' }}
            className="luxury-glass-border relative w-full max-w-sm rounded-xl backdrop-blur-xl backdrop-saturate-150 shadow-[0_24px_56px_-12px_rgba(0,0,0,0.55),0_8px_20px_-4px_rgba(0,0,0,0.3)] p-6 space-y-5 text-[var(--text-primary)] overflow-hidden"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-[var(--text-primary)] tracking-tight">
                {isVaultEncrypted
                  ? lt('볼트 PIN 번호 변경', 'Change Vault PIN', 'ボールトPIN番号を変更')
                  : lt('AES-256-GCM 볼트 활성화', 'Enable AES-256-GCM Vault', 'AES-256-GCM ボールトを有効化')}
              </h3>
              <button
                type="button"
                onClick={() => setIsPinModalOpen(false)}
                className="h-8 w-8 sm:h-7 sm:w-7 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                aria-label={lt('닫기', 'Close', '閉じる')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {lt(
                '현재 워크스페이스의 일정과 프로젝트를 숫자 PIN 기반 AES-256-GCM 키로 암호화합니다.',
                'Encrypt your workspace events and projects using a numeric PIN-derived AES-256-GCM key.',
                '現在のワークスペースの予定とプロジェクトを数字PINベースの AES-256-GCM キーで暗号化します。'
              )}
              {isVaultEncrypted && isBiometricEnabled
                ? lt(' 기존에 등록된 생체 인증(WebAuthn)은 그대로 유지됩니다.', ' Existing WebAuthn biometric credentials will remain active.', ' 登録済みの生体認証 (WebAuthn) はそのまま維持されます。')
                : lt(' PIN 분실 시 복구할 수 없으므로 반드시 기억해 주세요.', ' If you lose your PIN, your data cannot be recovered.', ' PINを紛失すると復元できないため必ず控えてください。')}
            </p>

            <div className="flex items-center justify-between">
              <span className="text-xs text-[var(--text-secondary)]">
                {lt('PIN 자릿수', 'PIN Length', 'PIN桁数')}
              </span>
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[var(--bg-hover)] border border-[var(--border-subtle)]">
                {([4, 6] as const).map((len) => (
                  <button
                    key={len}
                    type="button"
                    onClick={() => {
                      setPinLength(len);
                      setPinInput('');
                      setPinConfirm('');
                      setPinError(null);
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs tabular-nums cursor-pointer whitespace-nowrap ${
                      pinLength === len
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium border border-[var(--border-subtle)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {lt(`${len}자리`, `${len} digits`, `${len}桁`)}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1.5">
                  {lt(`새 숫자 PIN (${pinLength}자리)`, `New Numeric PIN (${pinLength} digits)`, `新しい数字PIN (${pinLength}桁)`)}
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={pinLength}
                  value={pinInput}
                  onChange={(e) => {
                    setPinInput(e.target.value.replace(/\D/g, '').slice(0, pinLength));
                    setPinError(null);
                  }}
                  placeholder={'•'.repeat(pinLength)}
                  autoFocus
                  className="w-full h-10 px-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-strong)] text-sm text-[var(--text-primary)] tracking-[0.35em] tabular-nums outline-none"
                />
              </div>

              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1.5">
                  {lt('PIN 다시 입력', 'Confirm PIN', 'PINを再入力')}
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={pinLength}
                  value={pinConfirm}
                  onChange={(e) => {
                    setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, pinLength));
                    setPinError(null);
                  }}
                  placeholder={'•'.repeat(pinLength)}
                  className="w-full h-10 px-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-strong)] text-sm text-[var(--text-primary)] tracking-[0.35em] tabular-nums outline-none"
                />
              </div>
            </div>

            {!isVaultEncrypted && isBiometricHardwareAvailable && (
              <label className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-hover)] cursor-pointer">
                <span className="flex items-center gap-2 text-xs text-[var(--text-primary)]">
                  <Fingerprint className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                  <span>{lt('설정 직후 생체 인증(Face ID · 지문) 함께 등록', 'Enroll biometrics (Face ID / Touch ID) right after setup', '設定直後に生体認証 (Face ID・指紋) も登録')}</span>
                </span>
                <input
                  type="checkbox"
                  checked={enrollBioAfterPin}
                  onChange={(e) => setEnrollBioAfterPin(e.target.checked)}
                  className="accent-[var(--accent-primary)] w-3.5 h-3.5 cursor-pointer shrink-0"
                />
              </label>
            )}

            {pinError && <p className="text-xs text-amber-400 light:text-amber-700">{pinError}</p>}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsPinModalOpen(false)}
                className="flex-1 h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-hover)] hover:bg-[var(--bg-active)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
              >
                {lt('취소', 'Cancel', 'キャンセル')}
              </button>
              <button
                type="submit"
                disabled={isSavingPin}
                className="flex-1 h-10 rounded-xl bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 disabled:opacity-50 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                {isSavingPin
                  ? lt('암호화 중...', 'Encrypting...', '暗号化中...')
                  : lt('암호화 적용', 'Enable Encryption', '暗号化を適用')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
