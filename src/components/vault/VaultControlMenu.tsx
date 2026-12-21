import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Fingerprint,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Shield,
  Trash2,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { AutoLockMinutesOption, PinLengthOption } from '../../utils/vaultCrypto';
import {
  evaluatePassphraseStrength,
  MIN_PASSPHRASE_LENGTH,
} from '../../utils/localAccountStore';
import { BiometricUserCancelledError } from '../../utils/webauthnBiometrics';
import { TopBarTooltip } from '../common/TopBarTooltip';
import { useLocaleText } from '../../i18n/useLocaleText';

interface VaultControlMenuProps {
  isGuestMode: boolean;
  accountUsername?: string;
  hasQuickPin?: boolean;
  quickPinLength?: PinLengthOption;
  isBiometricEnabled: boolean;
  isBiometricHardwareAvailable: boolean;
  autoLockMinutes: AutoLockMinutesOption;
  onChangeAutoLockMinutes: (minutes: AutoLockMinutesOption) => void;
  onToggleBiometrics: (enable: boolean) => Promise<void>;
  onLockNow: () => void;
  onSignOut: () => void;
  onDeleteAccount: () => Promise<void>;
  onRequestExitGuest: () => void;
  onChangePassphrase: (newPassphrase: string) => Promise<void>;
  onSetOrChangeQuickPin: (pin: string, pinLength: PinLengthOption) => Promise<void>;
  onRemoveQuickPin: () => void;
  hasSampleData?: boolean;
  onLoadSampleData?: () => void;
  onClearSampleData?: () => void;
}

export const VaultControlMenu: React.FC<VaultControlMenuProps> = ({
  isGuestMode,
  accountUsername,
  hasQuickPin = false,
  quickPinLength = 4,
  isBiometricEnabled,
  isBiometricHardwareAvailable,
  autoLockMinutes,
  onChangeAutoLockMinutes,
  onToggleBiometrics,
  onLockNow,
  onSignOut,
  onDeleteAccount,
  onRequestExitGuest,
  onChangePassphrase,
  onSetOrChangeQuickPin,
  onRemoveQuickPin,
  hasSampleData = false,
  onLoadSampleData,
  onClearSampleData,
}) => {
  const { lt } = useLocaleText();
  const [isOpen, setIsOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Quick PIN modal
  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  const [pinLength, setPinLength] = useState<PinLengthOption>(quickPinLength);
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [isSavingPin, setIsSavingPin] = useState(false);

  // Change Passphrase modal
  const [isPassModalOpen, setIsPassModalOpen] = useState(false);
  const [newPassphrase, setNewPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [passError, setPassError] = useState<string | null>(null);
  const [isSavingPass, setIsSavingPass] = useState(false);

  const [isTogglingBio, setIsTogglingBio] = useState(false);
  const [bioFeedbackError, setBioFeedbackError] = useState<string | null>(null);

  const menuRef = useRef<HTMLDivElement>(null);
  const strength = useMemo(() => evaluatePassphraseStrength(newPassphrase), [newPassphrase]);

  useEffect(() => {
    if (!isOpen) {
      setBioFeedbackError(null);
      setConfirmDelete(false);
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

  const openPinModal = () => {
    setIsOpen(false);
    setPinLength(hasQuickPin ? quickPinLength : 4);
    setPinInput('');
    setPinConfirm('');
    setPinError(null);
    setIsPinModalOpen(true);
  };

  const openPassModal = () => {
    setIsOpen(false);
    setNewPassphrase('');
    setConfirmPassphrase('');
    setPassError(null);
    setIsPassModalOpen(true);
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
          lt(
            '생체 인증 등록이 취소되었습니다.',
            'Biometric enrollment was cancelled.',
            '生体認証の登録がキャンセルされました。'
          )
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
      await onSetOrChangeQuickPin(pinInput, pinLength);
      setIsPinModalOpen(false);
    } catch (err) {
      setPinError(
        err instanceof Error
          ? err.message
          : lt(
              '빠른 PIN 설정 중 오류가 발생했습니다.',
              'Failed to update quick PIN.',
              'クイックPIN設定中にエラーが発生しました。'
            )
      );
    } finally {
      setIsSavingPin(false);
    }
  };

  const handleSubmitPassModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!strength.isValid) {
      setPassError(
        lt(
          `새 암호는 최소 ${MIN_PASSPHRASE_LENGTH}자 이상이어야 합니다.`,
          `Passphrase must be at least ${MIN_PASSPHRASE_LENGTH} characters.`,
          `パスフレーズは${MIN_PASSPHRASE_LENGTH}文字以上にしてください。`
        )
      );
      return;
    }
    if (newPassphrase !== confirmPassphrase) {
      setPassError(
        lt(
          '입력한 두 암호가 일치하지 않습니다.',
          'Passphrases do not match.',
          '入力した2つのパスフレーズが一致しません。'
        )
      );
      return;
    }

    setIsSavingPass(true);
    setPassError(null);
    try {
      await onChangePassphrase(newPassphrase);
      setIsPassModalOpen(false);
    } catch (err) {
      setPassError(
        err instanceof Error
          ? err.message
          : lt(
              '암호 변경 중 오류가 발생했습니다.',
              'Failed to change passphrase.',
              'パスフレーズ変更中にエラーが発生しました。'
            )
      );
    } finally {
      setIsSavingPass(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (isDeleting) return;
    setIsDeleting(true);
    try {
      await onDeleteAccount();
      setIsOpen(false);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div ref={menuRef} className="relative flex items-center shrink-0">
      <TopBarTooltip
        label={
          isGuestMode
            ? lt('게스트 모드 (임시)', 'Guest Mode (Temporary)', 'ゲストモード（一時）')
            : accountUsername
              ? `${accountUsername}`
              : lt('보안 볼트 활성', 'Security Vault Active', 'セキュリティボールト有効')
        }
        shortcut={!isGuestMode ? '⌘L' : undefined}
        align="right"
        disabled={isOpen}
      >
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-label={lt('계정 및 보안 메뉴', 'Account and security menu', 'アカウント・セキュリティメニュー')}
          aria-expanded={isOpen}
          className={`relative h-8 w-8 sm:h-7 sm:w-7 rounded-lg flex items-center justify-center transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--border-strong)] ${
            isOpen
              ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
          }`}
        >
          {isGuestMode ? (
            <User className="w-[15px] h-[15px]" strokeWidth={1.65} />
          ) : (
            <Lock className="w-[15px] h-[15px]" strokeWidth={1.65} />
          )}
        </button>
      </TopBarTooltip>

      {isOpen && (
        <div
          style={{ background: 'var(--glass-popover-bg)' }}
          className="luxury-glass-border absolute right-0 top-full mt-2 w-72 rounded-xl backdrop-blur-xl backdrop-saturate-150 shadow-[0_24px_56px_-12px_rgba(0,0,0,0.45),0_8px_20px_-4px_rgba(0,0,0,0.22)] py-2 z-50 text-xs text-[var(--text-primary)] select-none overflow-hidden"
        >
          {isGuestMode ? (
            <>
              <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)] space-y-0.5">
                <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                  <span>{lt('게스트 모드 (임시 세션)', 'Guest Mode (Temporary)', 'ゲストモード（一時セッション）')}</span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)] leading-snug">
                  {lt(
                    '샘플 데이터와 테스트 변경 사항은 현재 탭에만 임시 보관됩니다.',
                    'Sample data and test edits live only in this tab and stay isolated from local accounts.',
                    'サンプルデータとテスト変更はこのタブのみに一時保存されます。'
                  )}
                </p>
              </div>

              <div className="py-1 border-b border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onRequestExitGuest();
                  }}
                  className="w-full px-3.5 py-2 flex items-center gap-2 text-left hover:bg-[var(--bg-hover)] text-[var(--text-primary)] font-medium transition-colors cursor-pointer whitespace-nowrap"
                >
                  <UserPlus className="w-3.5 h-3.5 shrink-0" />
                  <span>{lt('로컬 계정 만들기...', 'Create Local Account...', 'ローカルアカウントを作成...')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onRequestExitGuest();
                  }}
                  className="w-full px-3.5 py-2 flex items-center gap-2 text-left hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" />
                  <span>{lt('게스트 모드 종료', 'Exit Guest Mode', 'ゲストモードを終了')}</span>
                </button>
              </div>

              {(onLoadSampleData || (hasSampleData && onClearSampleData)) && (
                <div className="py-1">
                  {onLoadSampleData && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsOpen(false);
                        onLoadSampleData();
                      }}
                      className="w-full px-3.5 py-2 text-left hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {lt('샘플 데이터 다시 불러오기', 'Reload Sample Data', 'サンプルデータを再読み込み')}
                    </button>
                  )}
                  {hasSampleData && onClearSampleData && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsOpen(false);
                        onClearSampleData();
                      }}
                      className="w-full px-3.5 py-2 text-left hover:bg-[var(--bg-hover)] text-amber-400 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {lt('샘플 데이터 비우기', 'Clear Sample Data', 'サンプルデータを削除')}
                    </button>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              {/* Account header */}
              <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)] space-y-0.5">
                <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5 min-w-0">
                  <Shield className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                  <span className="truncate">{accountUsername || lt('로컬 계정', 'Local Account', 'ローカルアカウント')}</span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {lt(
                    'AES-256-GCM 계정별 암호화 활성',
                    'Per-account AES-256-GCM encryption active',
                    'アカウント別 AES-256-GCM 暗号化有効'
                  )}
                </p>
              </div>

              {/* Lock & Credentials */}
              <div className="py-1 border-b border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onLockNow();
                  }}
                  className="w-full px-3.5 py-2 flex items-center justify-between hover:bg-[var(--bg-hover)] text-[var(--text-primary)] font-medium transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>{lt('즉시 잠금', 'Lock Now', '今すぐロック')}</span>
                  <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                    ⌘L
                  </span>
                </button>

                <button
                  type="button"
                  onClick={openPinModal}
                  className="w-full px-3.5 py-2 flex items-center justify-between hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span className="flex items-center gap-2">
                    <KeyRound className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {hasQuickPin
                        ? lt('빠른 PIN 변경 / 해제', 'Manage Quick PIN', 'クイックPIN管理')
                        : lt('빠른 PIN 추가', 'Add Quick PIN', 'クイックPINを追加')}
                    </span>
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {hasQuickPin ? `${quickPinLength}d` : lt('꺼짐', 'Off', 'オフ')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={openPassModal}
                  className="w-full px-3.5 py-2 text-left hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
                >
                  {lt('마스터 암호 변경', 'Change Passphrase', 'パスフレーズを変更')}
                </button>
              </div>

              {/* Biometrics */}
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
                      {lt('생체 인증 잠금 해제', 'Biometric Unlock', '生体認証ロック解除')}
                    </span>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={isBiometricEnabled}
                    aria-label={lt('생체 인증 전환', 'Toggle biometrics', '生体認証切替')}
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
                  {isBiometricHardwareAvailable
                    ? lt(
                        '이 계정에만 기기 생체 인증을 연결합니다.',
                        'Binds device biometrics exclusively to this account.',
                        '端末の生体認証をこのアカウント専用に紐付けます。'
                      )
                    : lt(
                        '생체 인증 지원 기기의 독립 브라우저 탭에서 등록할 수 있습니다.',
                        'Available in standalone tabs on supported biometric devices.',
                        '生体認証対応端末の独立タブで登録できます。'
                      )}
                </p>

                {bioFeedbackError && (
                  <p className="text-[11px] text-amber-400 leading-snug pt-0.5 select-text">
                    {bioFeedbackError}
                  </p>
                )}
              </div>

              {/* Auto-lock */}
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
                        className={`py-1 rounded-md text-[11px] tabular-nums transition-colors cursor-pointer whitespace-nowrap ${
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

              {/* Sign out & Delete */}
              <div className="py-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onSignOut();
                  }}
                  className="w-full px-3.5 py-2 flex items-center gap-2 text-left hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" />
                  <span>{lt('로그아웃 / 계정 전환', 'Sign Out / Switch Account', 'ログアウト・アカウント切替')}</span>
                </button>

                {confirmDelete ? (
                  <div className="mx-3 my-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 space-y-2">
                    <p className="text-[11px] text-[var(--text-primary)] leading-snug">
                      {lt(
                        '이 계정과 암호화된 모든 일정 데이터가 영구 삭제됩니다.',
                        'This account and all its encrypted schedules will be permanently deleted.',
                        'このアカウントと暗号化された予定がすべて完全削除されます。'
                      )}
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="flex-1 h-7 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[11px] text-[var(--text-secondary)] cursor-pointer"
                      >
                        {lt('취소', 'Cancel', 'キャンセル')}
                      </button>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => void handleConfirmDelete()}
                        className="flex-1 h-7 rounded-md bg-rose-600 hover:bg-rose-500 text-[11px] font-medium text-white cursor-pointer"
                      >
                        {lt('영구 삭제', 'Delete', '削除')}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="w-full px-3.5 py-2 flex items-center gap-2 text-left hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-rose-400 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{lt('계정 영구 삭제', 'Delete Account', 'アカウント完全削除')}</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* Quick PIN Modal */}
      {isPinModalOpen && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/70 backdrop-blur-xs px-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setIsPinModalOpen(false)}
        >
          <form
            onSubmit={handleSubmitPinModal}
            onClick={(e) => e.stopPropagation()}
            style={{ background: 'var(--glass-popover-bg)' }}
            className="luxury-glass-border relative w-full max-w-sm rounded-xl backdrop-blur-xl p-5 space-y-4 text-[var(--text-primary)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold">
                {hasQuickPin
                  ? lt('빠른 PIN 관리', 'Manage Quick PIN', 'クイックPIN管理')
                  : lt('빠른 PIN 추가', 'Add Quick PIN', 'クイックPINを追加')}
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
                    className={`h-7 px-2.5 rounded-md text-xs tabular-nums cursor-pointer ${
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

            <div className="space-y-2.5">
              <input
                type="password"
                inputMode="numeric"
                maxLength={pinLength}
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value.replace(/\D/g, '').slice(0, pinLength));
                  setPinError(null);
                }}
                placeholder={lt(`새 ${pinLength}자리 PIN`, `New ${pinLength}-digit PIN`, `新しい${pinLength}桁PIN`)}
                autoFocus
                className="w-full h-8 px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-strong)] text-xs text-[var(--text-primary)] tracking-[0.35em] tabular-nums outline-none"
              />
              <input
                type="password"
                inputMode="numeric"
                maxLength={pinLength}
                value={pinConfirm}
                onChange={(e) => {
                  setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, pinLength));
                  setPinError(null);
                }}
                placeholder={lt('PIN 다시 입력', 'Confirm PIN', 'PINを再入力')}
                className="w-full h-8 px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-strong)] text-xs text-[var(--text-primary)] tracking-[0.35em] tabular-nums outline-none"
              />
            </div>

            {pinError && <p className="text-[11px] text-amber-400">{pinError}</p>}

            <div className="flex items-center gap-2">
              {hasQuickPin && (
                <button
                  type="button"
                  onClick={() => {
                    onRemoveQuickPin();
                    setIsPinModalOpen(false);
                  }}
                  className="h-9 px-3 rounded-lg border border-rose-500/40 bg-rose-500/10 text-xs text-rose-400 hover:bg-rose-500/20 cursor-pointer whitespace-nowrap"
                >
                  {lt('PIN 해제', 'Remove', '解除')}
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsPinModalOpen(false)}
                className="flex-1 h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-hover)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {lt('취소', 'Cancel', 'キャンセル')}
              </button>
              <button
                type="submit"
                disabled={isSavingPin}
                className="flex-1 h-9 rounded-lg bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 disabled:opacity-50 text-xs font-semibold cursor-pointer"
              >
                {isSavingPin ? lt('저장 중...', 'Saving...', '保存中...') : lt('저장', 'Save', '保存')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Change Passphrase Modal */}
      {isPassModalOpen && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/70 backdrop-blur-xs px-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setIsPassModalOpen(false)}
        >
          <form
            onSubmit={handleSubmitPassModal}
            onClick={(e) => e.stopPropagation()}
            style={{ background: 'var(--glass-popover-bg)' }}
            className="luxury-glass-border relative w-full max-w-sm rounded-xl backdrop-blur-xl p-5 space-y-4 text-[var(--text-primary)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold">
                {lt('마스터 암호 변경', 'Change Passphrase', 'パスフレーズを変更')}
              </h3>
              <button
                type="button"
                onClick={() => setIsPassModalOpen(false)}
                className="h-8 w-8 sm:h-7 sm:w-7 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                aria-label={lt('닫기', 'Close', '閉じる')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <input
                type="password"
                value={newPassphrase}
                onChange={(e) => {
                  setNewPassphrase(e.target.value);
                  setPassError(null);
                }}
                autoComplete="new-password"
                placeholder={lt(
                  `새 암호 (최소 ${MIN_PASSPHRASE_LENGTH}자)`,
                  `New passphrase (min ${MIN_PASSPHRASE_LENGTH} chars)`,
                  `新しいパスフレーズ（${MIN_PASSPHRASE_LENGTH}文字以上）`
                )}
                autoFocus
                className="w-full h-8 px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-strong)] text-xs text-[var(--text-primary)] outline-none"
              />
              {newPassphrase.length > 0 && (
                <div className="grid grid-cols-4 gap-1">
                  {[1, 2, 3, 4].map((bar) => (
                    <span
                      key={bar}
                      className={`h-1 rounded-full ${
                        strength.score >= bar
                          ? strength.score <= 1
                            ? 'bg-rose-500'
                            : strength.score === 2
                              ? 'bg-amber-500'
                              : strength.score === 3
                                ? 'bg-sky-500'
                                : 'bg-emerald-500'
                          : 'bg-[var(--border-subtle)]'
                      }`}
                    />
                  ))}
                </div>
              )}
              <input
                type="password"
                value={confirmPassphrase}
                onChange={(e) => {
                  setConfirmPassphrase(e.target.value);
                  setPassError(null);
                }}
                autoComplete="new-password"
                placeholder={lt('새 암호 확인', 'Confirm new passphrase', '新しいパスフレーズ確認')}
                className="w-full h-8 px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-strong)] text-xs text-[var(--text-primary)] outline-none"
              />
            </div>

            {passError && <p className="text-[11px] text-amber-400">{passError}</p>}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsPassModalOpen(false)}
                className="flex-1 h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-hover)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {lt('취소', 'Cancel', 'キャンセル')}
              </button>
              <button
                type="submit"
                disabled={isSavingPass}
                className="flex-1 h-9 rounded-lg bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 disabled:opacity-50 text-xs font-semibold cursor-pointer"
              >
                {isSavingPass ? lt('변경 중...', 'Updating...', '変更中...') : lt('변경', 'Update', '変更')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
