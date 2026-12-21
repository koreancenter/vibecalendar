import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  Loader2,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
  User,
} from 'lucide-react';
import { PinLengthOption } from '../../utils/vaultCrypto';
import {
  AccountInvalidCredentialError,
  evaluatePassphraseStrength,
  getRemainingLockoutSeconds,
  LocalAccountMeta,
  MIN_PASSPHRASE_LENGTH,
} from '../../utils/localAccountStore';
import { BiometricUserCancelledError } from '../../utils/webauthnBiometrics';
import { CREATOR_ENTITY } from '../../constants/legal';
import type { LegalDrawerTab } from './LegalAndColophonDrawer';
import { useLocaleText } from '../../i18n/useLocaleText';

const LegalAndColophonDrawer = React.lazy(() =>
  import('./LegalAndColophonDrawer').then((m) => ({ default: m.LegalAndColophonDrawer }))
);

export type AccountMigrationMode = 'none' | 'guest' | 'legacy_plaintext' | 'legacy_vault';

export interface VaultIntroGateCreateParams {
  username: string;
  passphrase: string;
  quickPin?: string;
  quickPinLength?: PinLengthOption;
  generateRecovery: boolean;
  migrationMode: AccountMigrationMode;
  legacyPin?: string;
}

interface VaultIntroGateProps {
  accounts: LocalAccountMeta[];
  initialMode: 'sign_in' | 'create';
  initialAccountId?: string;
  initialHasConsented: boolean;
  isBiometricHardwareAvailable?: boolean;
  hasGuestMigrationData?: boolean;
  legacyStatus: {
    hasLegacyEncryptedVault: boolean;
    hasLegacyPlaintextData: boolean;
  };
  onCreateAccount: (params: VaultIntroGateCreateParams) => Promise<{ recoveryKey?: string }>;
  onFinishRecoveryAck: () => void;
  onSignInWithPassphrase: (accountId: string, passphrase: string) => Promise<void>;
  onUnlockWithQuickPin: (accountId: string, pin: string) => Promise<void>;
  onUnlockWithBiometrics: (accountId: string) => Promise<void>;
  onRecoverAccount: (
    accountId: string,
    recoveryKey: string,
    newPassphrase: string
  ) => Promise<void>;
  onDeleteAccount: (accountId: string) => Promise<void>;
  onEnterGuestMode: () => void;
}

type SignInMethod = 'passphrase' | 'quick_pin' | 'recovery';

interface FooterDirectoryItem {
  label: string;
  href: string;
}

export const VaultIntroGate: React.FC<VaultIntroGateProps> = ({
  accounts,
  initialMode,
  initialAccountId,
  initialHasConsented,
  isBiometricHardwareAvailable = false,
  hasGuestMigrationData = false,
  legacyStatus,
  onCreateAccount,
  onFinishRecoveryAck,
  onSignInWithPassphrase,
  onUnlockWithQuickPin,
  onUnlockWithBiometrics,
  onRecoverAccount,
  onDeleteAccount,
  onEnterGuestMode,
}) => {
  const { lt } = useLocaleText();

  const gogumaUniverseLinks: FooterDirectoryItem[] = useMemo(
    () => [
      { label: lt('AI 앱 기획', 'AI App Planning', 'AIアプリ企画'), href: 'https://goguma.app' },
      { label: lt('디지털 명함', 'Digital Business Card', 'デジタル名刺'), href: 'https://eerum.goguma.app' },
      { label: lt('AI 슬라이드', 'AI Slides', 'AIスライド'), href: 'https://vibeslide.goguma.app' },
      { label: lt('AI 자산관리', 'AI Asset Manager', 'AI資産管理'), href: 'https://vibevault.goguma.app' },
    ],
    [lt]
  );

  const relatedSiteLinks: FooterDirectoryItem[] = useMemo(
    () => [
      { label: 'K-Design.md', href: 'https://kdesign.koreancenter.net' },
      { label: 'AI Podium', href: 'https://aipodium.net' },
      { label: 'Net-to-Dot', href: 'https://nettodot.org' },
      { label: lt('한국센터글로벌네트워크', 'Korean Center Global Network', '韓国センターグローバルネットワーク'), href: 'https://koreancenter.net' },
      { label: 'Global K-Edu Community', href: 'https://kedu.koreancenter.net' },
      { label: lt('인도네시아센터', 'Indonesia Center', 'インドネシアセンター'), href: 'https://indonesiacenter.net' },
      { label: lt('인도네시아 창업지원센터', 'Indonesia Startup Support Center', 'インドネシア創業支援センター'), href: 'https://visas.indonesiacenter.net' },
      { label: lt('인도네시아 언어 연수', 'Indonesia Language Program', 'インドネシア語研修'), href: 'https://bipa.indonesiacenter.net' },
      { label: lt('인도네시아 기업 연수', 'Indonesia Corporate Retreat', 'インドネシア企業研修'), href: 'https://retreat.indonesiacenter.net' },
    ],
    [lt]
  );

  const workspacePillars = useMemo(
    () => [
      {
        title: lt('자연어 일정 입력', 'Natural Language Scheduling', '自然言語での予定入力'),
        description: lt(
          '한 문장으로 날짜·시간·장소·체크리스트까지 즉시 구조화합니다.',
          'Turn a single sentence into structured dates, times, venues, and checklists.',
          'ひと文で日付・時刻・場所・チェックリストまで即座に構造化します。'
        ),
      },
      {
        title: lt('글로벌 듀얼 타임존', 'Global Dual Time Zones', 'グローバル デュアルタイムゾーン'),
        description: lt(
          '도시별 시차 비교와 프로젝트별 일정 필터링을 한 화면에서 통제합니다.',
          'Compare city time differences and filter project timelines in one unified view.',
          '都市別の時差比較とプロジェクト別予定フィルタリングを1画面で管理します。'
        ),
      },
      {
        title: lt('제로 서버 로컬 보안', 'Zero-Server Local Security', 'ゼロサーバー ローカルセキュリティ'),
        description: lt(
          '로컬 계정별 AES-256-GCM 암호화 · 빠른 PIN · 생체 인증을 지원합니다.',
          'Per-account AES-256-GCM encryption, quick PIN, and biometric unlock.',
          'アカウント別のAES-256-GCM暗号化・クイックPIN・生体認証に対応しています。'
        ),
      },
    ],
    [lt]
  );

  const [viewMode, setViewMode] = useState<'sign_in' | 'create' | 'recovery_ack'>(() => {
    if (hasGuestMigrationData) return 'create';
    if (initialMode === 'sign_in' && accounts.length > 0) return 'sign_in';
    return 'create';
  });

  const [selectedAccountId, setSelectedAccountId] = useState<string>(() => {
    if (initialAccountId && accounts.some((a) => a.id === initialAccountId)) {
      return initialAccountId;
    }
    return accounts[0]?.id ?? '';
  });

  useEffect(() => {
    if (accounts.length === 0) {
      if (viewMode === 'sign_in') setViewMode('create');
      setSelectedAccountId('');
      return;
    }
    if (!accounts.some((a) => a.id === selectedAccountId)) {
      setSelectedAccountId(accounts[0].id);
    }
  }, [accounts, selectedAccountId, viewMode]);

  const selectedAccount = useMemo(
    () => accounts.find((a) => a.id === selectedAccountId) ?? accounts[0] ?? null,
    [accounts, selectedAccountId]
  );

  // Sign-in state
  const [signInMethod, setSignInMethod] = useState<SignInMethod>(() => {
    const initialAcc =
      accounts.find((a) => a.id === (initialAccountId ?? accounts[0]?.id)) ?? accounts[0];
    return initialAcc?.hasQuickPin ? 'quick_pin' : 'passphrase';
  });
  const [signInPassphrase, setSignInPassphrase] = useState('');
  const [showSignInPassphrase, setShowSignInPassphrase] = useState(false);
  const [signInQuickPin, setSignInQuickPin] = useState('');
  const [recoveryInput, setRecoveryInput] = useState('');
  const [recoveryNewPassphrase, setRecoveryNewPassphrase] = useState('');
  const [showRecoveryPassphrase, setShowRecoveryPassphrase] = useState(false);
  const [lockoutRemaining, setLockoutRemaining] = useState(0);
  const [confirmDeleteAccountId, setConfirmDeleteAccountId] = useState<string | null>(null);

  // Create account state
  const [username, setUsername] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [showCreatePassphrase, setShowCreatePassphrase] = useState(false);
  const [enableQuickPin, setEnableQuickPin] = useState(false);
  const [quickPinLength, setQuickPinLength] = useState<PinLengthOption>(4);
  const [quickPin, setQuickPin] = useState('');
  const [quickPinConfirm, setQuickPinConfirm] = useState('');
  const [generateRecovery, setGenerateRecovery] = useState(true);
  const [migrationMode, setMigrationMode] = useState<AccountMigrationMode>(() =>
    hasGuestMigrationData ? 'guest' : 'none'
  );
  const [legacyPin, setLegacyPin] = useState('');
  const [mobileCreateExpanded, setMobileCreateExpanded] = useState<boolean>(() =>
    Boolean(hasGuestMigrationData)
  );
  const [showCreateOptions, setShowCreateOptions] = useState<boolean>(() =>
    Boolean(hasGuestMigrationData)
  );

  // One-time recovery key display
  const [generatedRecoveryKey, setGeneratedRecoveryKey] = useState<string>('');
  const [createdUsernameLabel, setCreatedUsernameLabel] = useState<string>('');
  const [copiedRecoveryKey, setCopiedRecoveryKey] = useState(false);

  // Consent & UI feedback
  const [hasConsented, setHasConsented] = useState<boolean>(initialHasConsented);
  const [consentHighlight, setConsentHighlight] = useState<boolean>(false);
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [isBioVerifying, setIsBioVerifying] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [drawerState, setDrawerState] = useState<{
    isOpen: boolean;
    tab: LegalDrawerTab;
  }>({ isOpen: false, tab: 'disclaimer' });
  const [copiedCreatorEmail, setCopiedCreatorEmail] = useState(false);
  const [inlineToast, setInlineToast] = useState<string | null>(null);
  const [openSiteMenu, setOpenSiteMenu] = useState<'universe' | 'related' | null>(null);

  const consentCheckboxRef = useRef<HTMLInputElement>(null);
  const siteMenuRef = useRef<HTMLDivElement>(null);

  // Sync sign-in method when switching selected account
  useEffect(() => {
    if (!selectedAccount) return;
    if (signInMethod === 'quick_pin' && !selectedAccount.hasQuickPin) {
      setSignInMethod('passphrase');
    } else if (signInMethod === 'recovery' && !selectedAccount.hasRecoveryKey) {
      setSignInMethod('passphrase');
    }
    setSignInPassphrase('');
    setSignInQuickPin('');
    setRecoveryInput('');
    setRecoveryNewPassphrase('');
    setStatusMessage(null);
    setConfirmDeleteAccountId(null);
  }, [selectedAccount?.id]);

  // Persistent per-account lockout countdown
  useEffect(() => {
    if (viewMode !== 'sign_in' || !selectedAccount) {
      setLockoutRemaining(0);
      return;
    }
    const update = () => {
      const rem = getRemainingLockoutSeconds(selectedAccount.id);
      setLockoutRemaining(rem);
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [selectedAccount, viewMode]);

  useEffect(() => {
    if (!openSiteMenu) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (siteMenuRef.current && !siteMenuRef.current.contains(e.target as Node)) {
        setOpenSiteMenu(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpenSiteMenu(null);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [openSiteMenu]);

  const showGateToast = useCallback((msg: string) => {
    setInlineToast(msg);
    window.setTimeout(() => {
      setInlineToast((current) => (current === msg ? null : current));
    }, 2600);
  }, []);

  const openLegalDrawer = useCallback((tab: LegalDrawerTab) => {
    setDrawerState({ isOpen: true, tab });
  }, []);

  const ensureConsent = useCallback(
    (reason: string): boolean => {
      if (hasConsented) return true;
      setConsentHighlight(true);
      setStatusMessage(reason);
      consentCheckboxRef.current?.focus();
      return false;
    },
    [hasConsented]
  );

  const handleCopyCreatorEmail = async () => {
    try {
      await navigator.clipboard.writeText(CREATOR_ENTITY.email);
      setCopiedCreatorEmail(true);
      showGateToast(
        lt(
          `문의 이메일(${CREATOR_ENTITY.email})이 복사되었습니다.`,
          `Contact email (${CREATOR_ENTITY.email}) copied.`,
          `お問い合わせメール (${CREATOR_ENTITY.email}) をコピーしました。`
        )
      );
      window.setTimeout(() => setCopiedCreatorEmail(false), 2000);
    } catch {
      showGateToast(
        lt(
          `문의 이메일: ${CREATOR_ENTITY.email}`,
          `Contact email: ${CREATOR_ENTITY.email}`,
          `お問い合わせメール: ${CREATOR_ENTITY.email}`
        )
      );
    }
  };

  const strength = useMemo(() => evaluatePassphraseStrength(passphrase), [passphrase]);
  const recoveryStrength = useMemo(
    () => evaluatePassphraseStrength(recoveryNewPassphrase),
    [recoveryNewPassphrase]
  );

  const strengthLabel = (key: ReturnType<typeof evaluatePassphraseStrength>['labelKey']) => {
    switch (key) {
      case 'too_short':
        return lt(
          `최소 ${MIN_PASSPHRASE_LENGTH}자 필요`,
          `At least ${MIN_PASSPHRASE_LENGTH} chars`,
          `${MIN_PASSPHRASE_LENGTH}文字以上必要`
        );
      case 'weak':
        return lt('약함', 'Weak', '弱い');
      case 'fair':
        return lt('보통', 'Fair', '普通');
      case 'strong':
        return lt('강함', 'Strong', '強い');
      case 'very_strong':
        return lt('매우 강함', 'Very Strong', '非常に強い');
    }
  };

  const strengthColor = (score: number) => {
    if (score <= 1) return 'bg-rose-500';
    if (score === 2) return 'bg-amber-500';
    if (score === 3) return 'bg-sky-500';
    return 'bg-emerald-500';
  };

  const hasAnyMigrationOption =
    hasGuestMigrationData ||
    legacyStatus.hasLegacyEncryptedVault ||
    legacyStatus.hasLegacyPlaintextData;

  const handleSubmitCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    if (
      !ensureConsent(
        lt(
          '로컬 계정을 만들려면 면책 조항에 동의해 주세요.',
          'Please accept the disclaimer to create a local account.',
          'ローカルアカウントを作成するには免責事項に同意してください。'
        )
      )
    ) {
      return;
    }

    if (!username.trim()) {
      setStatusMessage(
        lt('계정 이름을 입력해 주세요.', 'Please enter a username.', 'アカウント名を入力してください。')
      );
      return;
    }
    if (!strength.isValid) {
      setStatusMessage(
        lt(
          `암호는 최소 ${MIN_PASSPHRASE_LENGTH}자 이상이어야 합니다.`,
          `Passphrase must be at least ${MIN_PASSPHRASE_LENGTH} characters.`,
          `パスフレーズは${MIN_PASSPHRASE_LENGTH}文字以上にしてください。`
        )
      );
      return;
    }
    if (passphrase !== confirmPassphrase) {
      setStatusMessage(
        lt('입력한 두 암호가 일치하지 않습니다.', 'Passphrases do not match.', '入力した2つのパスフレーズが一致しません。')
      );
      return;
    }
    if (enableQuickPin) {
      const pinRegex = new RegExp(`^[0-9]{${quickPinLength}}$`);
      if (!pinRegex.test(quickPin)) {
        setStatusMessage(
          lt(
            `빠른 PIN은 숫자 ${quickPinLength}자리여야 합니다.`,
            `Quick PIN must be exactly ${quickPinLength} digits.`,
            `クイックPINは${quickPinLength}桁の数字にしてください。`
          )
        );
        return;
      }
      if (quickPin !== quickPinConfirm) {
        setStatusMessage(
          lt('입력한 두 빠른 PIN이 일치하지 않습니다.', 'Quick PIN entries do not match.', '入力した2つのクイックPINが一致しません。')
        );
        return;
      }
    }
    if (migrationMode === 'legacy_vault' && !/^[0-9]{4,6}$/.test(legacyPin)) {
      setStatusMessage(
        lt(
          '기존 암호화 볼트의 PIN 번호를 입력해 주세요.',
          'Please enter the PIN for your legacy encrypted vault.',
          '既存の暗号化ボールトのPINを入力してください。'
        )
      );
      return;
    }

    setIsBusy(true);
    setStatusMessage(null);
    try {
      const res = await onCreateAccount({
        username: username.trim(),
        passphrase,
        quickPin: enableQuickPin ? quickPin : undefined,
        quickPinLength: enableQuickPin ? quickPinLength : undefined,
        generateRecovery,
        migrationMode,
        legacyPin: migrationMode === 'legacy_vault' ? legacyPin : undefined,
      });

      setPassphrase('');
      setConfirmPassphrase('');
      setQuickPin('');
      setQuickPinConfirm('');
      setLegacyPin('');

      if (res.recoveryKey) {
        setCreatedUsernameLabel(username.trim());
        setGeneratedRecoveryKey(res.recoveryKey);
        setViewMode('recovery_ack');
      }
    } catch (err) {
      setStatusMessage(
        err instanceof Error
          ? err.message
          : lt('계정 생성 중 오류가 발생했습니다.', 'Failed to create local account.', 'アカウント作成中にエラーが発生しました。')
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleSubmitSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccount || isBusy || isBioVerifying || lockoutRemaining > 0) return;
    if (
      !ensureConsent(
        lt(
          '계정에 로그인하려면 면책 조항에 동의해 주세요.',
          'Please accept the disclaimer to sign in.',
          'サインインするには免責事項に同意してください。'
        )
      )
    ) {
      return;
    }

    setIsBusy(true);
    setStatusMessage(null);
    try {
      if (signInMethod === 'passphrase') {
        if (!signInPassphrase) {
          setStatusMessage(
            lt('암호를 입력해 주세요.', 'Please enter your passphrase.', 'パスフレーズを入力してください。')
          );
          setIsBusy(false);
          return;
        }
        await onSignInWithPassphrase(selectedAccount.id, signInPassphrase);
        setSignInPassphrase('');
      } else if (signInMethod === 'quick_pin') {
        const len = selectedAccount.quickPinLength ?? 4;
        if (!new RegExp(`^[0-9]{${len}}$`).test(signInQuickPin)) {
          setStatusMessage(
            lt(
              `숫자 ${len}자리 PIN을 입력해 주세요.`,
              `Enter your ${len}-digit quick PIN.`,
              `${len}桁のクイックPINを入力してください。`
            )
          );
          setIsBusy(false);
          return;
        }
        await onUnlockWithQuickPin(selectedAccount.id, signInQuickPin);
        setSignInQuickPin('');
      } else {
        if (!recoveryInput.trim()) {
          setStatusMessage(
            lt('복구 키를 입력해 주세요.', 'Please enter your recovery key.', 'リカバリーキーを入力してください。')
          );
          setIsBusy(false);
          return;
        }
        if (!recoveryStrength.isValid) {
          setStatusMessage(
            lt(
              `새 암호는 최소 ${MIN_PASSPHRASE_LENGTH}자 이상이어야 합니다.`,
              `New passphrase must be at least ${MIN_PASSPHRASE_LENGTH} characters.`,
              `新しいパスフレーズは${MIN_PASSPHRASE_LENGTH}文字以上にしてください。`
            )
          );
          setIsBusy(false);
          return;
        }
        await onRecoverAccount(selectedAccount.id, recoveryInput.trim(), recoveryNewPassphrase);
        setRecoveryInput('');
        setRecoveryNewPassphrase('');
      }
    } catch (err) {
      setLockoutRemaining(getRemainingLockoutSeconds(selectedAccount.id));
      if (err instanceof AccountInvalidCredentialError) {
        setStatusMessage(err.message);
      } else {
        setStatusMessage(
          err instanceof Error
            ? err.message
            : lt('로그인 중 오류가 발생했습니다.', 'Sign-in failed.', 'サインインに失敗しました。')
        );
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleBiometricClick = async () => {
    if (!selectedAccount || isBusy || isBioVerifying || lockoutRemaining > 0) return;
    if (
      !ensureConsent(
        lt(
          '계정에 로그인하려면 면책 조항에 동의해 주세요.',
          'Please accept the disclaimer to sign in.',
          'サインインするには免責事項に同意してください。'
        )
      )
    ) {
      return;
    }

    setIsBioVerifying(true);
    setStatusMessage(null);
    try {
      await onUnlockWithBiometrics(selectedAccount.id);
    } catch (err) {
      if (err instanceof BiometricUserCancelledError) {
        setStatusMessage(
          lt('생체 인증이 취소되었습니다.', 'Biometric authentication cancelled.', '生体認証がキャンセルされました。')
        );
      } else {
        setStatusMessage(
          err instanceof Error
            ? err.message
            : lt('생체 인증 잠금 해제에 실패했습니다.', 'Biometric unlock failed.', '生体認証ロック解除に失敗しました。')
        );
      }
    } finally {
      setIsBioVerifying(false);
    }
  };

  const handleGuestClick = () => {
    if (isBusy || isBioVerifying) return;
    if (
      !ensureConsent(
        lt(
          '게스트 모드로 체험하려면 면책 조항에 동의해 주세요.',
          'Please accept the disclaimer to try Guest Mode.',
          'ゲストモードを試すには免責事項に同意してください。'
        )
      )
    ) {
      return;
    }
    onEnterGuestMode();
  };

  const handleCopyRecoveryKey = async () => {
    try {
      await navigator.clipboard.writeText(generatedRecoveryKey);
      setCopiedRecoveryKey(true);
      showGateToast(
        lt('복구 키가 복사되었습니다.', 'Recovery key copied.', 'リカバリーキーをコピーしました。')
      );
      window.setTimeout(() => setCopiedRecoveryKey(false), 2000);
    } catch {
      showGateToast(
        lt('복사에 실패했습니다. 직접 선택해 저장해 주세요.', 'Copy failed. Please copy it manually.', 'コピーに失敗しました。手動で保存してください。')
      );
    }
  };

  const handleDownloadRecoveryKey = () => {
    const content = [
      'Vibe Calendar — Local Account Recovery Key',
      `Account: ${createdUsernameLabel}`,
      `Generated: ${new Date().toISOString()}`,
      '',
      `Recovery Key: ${generatedRecoveryKey}`,
      '',
      'Store this key in a safe place. It is shown only once and can reset your passphrase on this device.',
    ].join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vibe-calendar-recovery-${createdUsernameLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'account'}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleConfirmDeleteAccount = async (accountId: string) => {
    setIsBusy(true);
    setStatusMessage(null);
    try {
      await onDeleteAccount(accountId);
      setConfirmDeleteAccountId(null);
      showGateToast(
        lt('로컬 계정이 삭제되었습니다.', 'Local account deleted.', 'ローカルアカウントを削除しました。')
      );
    } catch (err) {
      setStatusMessage(
        err instanceof Error
          ? err.message
          : lt('계정 삭제 중 오류가 발생했습니다.', 'Failed to delete account.', 'アカウント削除中にエラーが発生しました。')
      );
    } finally {
      setIsBusy(false);
    }
  };

  const optionsSummary = useMemo(() => {
    const parts: string[] = [];
    if (enableQuickPin)
      parts.push(
        lt(`${quickPinLength}자리 PIN`, `${quickPinLength}-digit PIN`, `${quickPinLength}桁PIN`)
      );
    if (generateRecovery) parts.push(lt('복구 키', 'Recovery', '復旧キー'));
    if (migrationMode !== 'none') parts.push(lt('데이터 이전', 'Import', '移行'));
    return parts.length > 0 ? parts.join(' · ') : lt('기본', 'Default', '既定');
  }, [enableQuickPin, generateRecovery, lt, migrationMode, quickPinLength]);

  const showCompactMobileEntry =
    viewMode === 'create' && !mobileCreateExpanded && accounts.length === 0;

  return (
    <div className="min-h-dvh lg:h-dvh w-full max-w-full overflow-x-clip lg:overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)] font-sans antialiased flex flex-col justify-between lg:grid lg:grid-cols-[1.32fr_1fr] lg:grid-rows-[auto_1fr_auto] pb-[env(safe-area-inset-bottom)]">
      {/* 1. Brand header */}
      <header className="min-w-0 lg:col-start-1 lg:row-start-1 px-5 sm:px-10 lg:px-14 xl:px-20 pt-4 pb-2 lg:pt-8 lg:pb-2 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-sm font-semibold text-[var(--text-primary)] tracking-tight whitespace-nowrap">
            {lt('바이브 캘린더', 'Vibe Calendar', 'バイブカレンダー')}
          </span>
          <span className="text-[11px] font-mono text-[var(--text-muted)] hidden sm:inline whitespace-nowrap">
            Vibe Calendar
          </span>
        </div>
        <span className="text-xs text-[var(--text-muted)] hidden sm:inline whitespace-nowrap">
          Local-First Calendar Workspace
        </span>
      </header>

      {/* Mobile & Desktop middle wrapper: keeps hero + card calm and centered on mobile */}
      <div className="flex-1 flex flex-col justify-center lg:contents py-2 lg:py-0">
        {/* 2. Editorial value proposition */}
        <section
          className={`min-w-0 lg:col-start-1 lg:row-start-2 px-5 sm:px-10 lg:px-14 xl:px-20 ${
            mobileCreateExpanded && viewMode === 'create' ? 'hidden lg:flex' : 'flex'
          } pt-1 pb-5 lg:py-6 flex-col justify-center`}
        >
          <div className="max-w-xl space-y-4 lg:space-y-7">
            <div className="space-y-2.5 lg:space-y-4">
              <p className="text-[11px] sm:text-xs font-medium text-[var(--text-muted)] sm:text-[var(--text-secondary)] tracking-wide">
                {lt('프라이빗 로컬 아키텍처', 'Private Local-First Architecture', 'プライベート ローカルアーキテクチャ')}
              </p>

              <h1 className="text-[clamp(1.5rem,3vw,2.75rem)] font-semibold text-[var(--text-primary)] tracking-tight leading-[1.2] break-keep [text-wrap:balance]">
                {lt(
                  '복잡한 일정과 프로젝트를 고요하게 통제하는 로컬 볼트.',
                  'A serene local vault for mastering complex events and timelines.',
                  '複雑な予定とプロジェクトを静かに統制するローカルボールト。'
                )}
              </h1>

              <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-[1.6] sm:leading-[1.68] max-w-[44ch] break-keep">
                <span className="sm:hidden">
                  {lt(
                    '기기 내부에 암호화된 빈 계정을 만들거나, 샘플이 담긴 게스트 모드로 체험하세요.',
                    'Create a clean encrypted local account on this device, or explore Guest Mode with sample data.',
                    '端末内に空の暗号化アカウントを作成するか、ゲストモードでサンプルを体験できます。'
                  )}
                </span>
                <span className="hidden sm:inline">
                  {lt(
                    '중앙 서버 가입 없이 이 기기 안에 나만의 암호화 로컬 계정을 만들어 깨끗하게 시작하세요. 샘플 데이터로 먼저 체험하려면 게스트 모드를 이용할 수 있습니다.',
                    'Create an encrypted local account right on this device to start with a completely clean workspace—no central server required. Or try Guest Mode to explore with sample schedules first.',
                    '中央サーバーへの登録なしで、この端末内に暗号化ローカルアカウントを作成して空のワークスペースから始められます。サンプル予定を試すにはゲストモードをご利用ください。'
                  )}
                </span>
              </p>
            </div>

            <div className="hidden lg:grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5 border-t border-[var(--border-subtle)]">
              {workspacePillars.map((pillar) => (
                <div key={pillar.title} className="space-y-1">
                  <h2 className="text-xs font-semibold text-[var(--text-primary)] tracking-tight break-keep">
                    {pillar.title}
                  </h2>
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed break-keep">
                    {pillar.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 3. Account & Auth Panel */}
        <section className="min-w-0 lg:col-start-2 lg:row-start-1 lg:row-span-3 lg:bg-[var(--bg-surface)] lg:border-l border-[var(--border-subtle)] flex flex-col items-center justify-center px-5 sm:px-10 py-1 sm:py-4 lg:py-6 lg:overflow-y-auto">
          <div className="w-full max-w-[400px]">
            <div className="luxury-glass-border luxury-popover-surface border border-[var(--border-subtle)] relative rounded-2xl backdrop-blur-xl p-5 sm:p-6 shadow-[0_24px_60px_-14px_rgba(0,0,0,0.45)] space-y-3.5 overflow-hidden">
            {viewMode === 'recovery_ack' ? (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-[var(--text-primary)]">
                    <KeyRound className="w-4 h-4 shrink-0" />
                    <h2 className="text-sm font-semibold tracking-tight">
                      {lt('복구 키를 안전한 곳에 보관하세요', 'Save Your Recovery Key', 'リカバリーキーを安全に保管してください')}
                    </h2>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    {lt(
                      '이 복구 키는 지금 한 번만 표시됩니다. 암호를 잊어버린 경우 이 키로 계정을 복구할 수 있습니다.',
                      'This one-time recovery key is shown only once. Store it safely to reset your passphrase if you ever forget it.',
                      'このリカバリーキーは一度しか表示されません。パスフレーズを忘れた場合の復旧に使用します。'
                    )}
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3.5 py-3 font-mono text-xs tracking-wider text-[var(--text-primary)] text-center break-all select-all">
                  {generatedRecoveryKey}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyRecoveryKey}
                    className="flex-1 h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {copiedRecoveryKey ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{lt('복사', 'Copy', 'コピー')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadRecoveryKey}
                    className="flex-1 h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{lt('.txt 저장', 'Download .txt', '.txt 保存')}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onFinishRecoveryAck}
                  className="w-full h-9 rounded-lg bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 text-xs font-semibold cursor-pointer"
                >
                  {lt('보관 완료 — 워크스페이스 열기', "I've Saved It — Enter Workspace", '保管しました — ワークスペースを開く')}
                </button>
              </div>
            ) : (
              <>
                {/* Mode switcher when accounts exist, or subtle mobile back control */}
                <div
                  className={`${
                    showCompactMobileEntry ? 'hidden lg:flex' : 'flex'
                  } items-center justify-between gap-2`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {viewMode === 'create' && accounts.length === 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setStatusMessage(null);
                          setMobileCreateExpanded(false);
                        }}
                        aria-label={lt('뒤로', 'Back', '戻る')}
                        className="lg:hidden min-h-8 min-w-8 -ml-1.5 rounded-lg inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                      >
                        <ArrowLeft className="w-4 h-4" />
                      </button>
                    )}
                    <Lock className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
                    <h2 className="text-sm font-semibold text-[var(--text-primary)] tracking-tight truncate">
                      {viewMode === 'sign_in'
                        ? lt('로컬 계정 로그인', 'Sign In to Local Account', 'ローカルアカウントにサインイン')
                        : lt('로컬 계정 만들기', 'Create Local Account', 'ローカルアカウント作成')}
                    </h2>
                  </div>
                  {accounts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setStatusMessage(null);
                        setConfirmDeleteAccountId(null);
                        setViewMode((prev) => {
                          const next = prev === 'sign_in' ? 'create' : 'sign_in';
                          if (next === 'create') setMobileCreateExpanded(true);
                          return next;
                        });
                      }}
                      className="h-7 px-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {viewMode === 'sign_in' ? (
                        <>
                          <Plus className="w-3 h-3" />
                          <span>{lt('새 계정', 'New', '新規')}</span>
                        </>
                      ) : (
                        <span>{lt('로그인', 'Sign In', 'サインイン')}</span>
                      )}
                    </button>
                  )}
                </div>

                {/* Minimalist mobile-only entry actions before opening the full create form */}
                {showCompactMobileEntry && (
                  <div className="lg:hidden space-y-2.5">
                    <button
                      type="button"
                      disabled={isBusy || isBioVerifying}
                      onClick={() => {
                        setStatusMessage(null);
                        setMobileCreateExpanded(true);
                      }}
                      className="w-full h-9 rounded-lg bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 disabled:opacity-50 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{lt('로컬 계정 만들기', 'Create Local Account', 'ローカルアカウント作成')}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy || isBioVerifying}
                      onClick={handleGuestClick}
                      className="w-full h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                    >
                      {lt('게스트 모드로 체험', 'Try Guest Mode', 'ゲストモードで体験')}
                    </button>
                  </div>
                )}

                {viewMode === 'sign_in' && selectedAccount ? (
                  <form onSubmit={handleSubmitSignIn} className="space-y-3.5">
                    {/* Account selector */}
                    {accounts.length > 1 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {accounts.map((acc) => {
                          const active = acc.id === selectedAccount.id;
                          return (
                            <button
                              key={acc.id}
                              type="button"
                              onClick={() => setSelectedAccountId(acc.id)}
                              className={`h-7 px-2.5 rounded-lg text-xs inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)] border-[var(--text-primary)] font-medium'
                                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              <User className="w-3 h-3 shrink-0" />
                              <span className="truncate max-w-[120px]">{acc.username}</span>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
                        <div className="flex items-center gap-2 min-w-0">
                          <User className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                          <span className="text-xs font-medium text-[var(--text-primary)] truncate">
                            {selectedAccount.username}
                          </span>
                        </div>
                        <span className="text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                          AES-256-GCM
                        </span>
                      </div>
                    )}

                    {/* Auth method tabs */}
                    {(selectedAccount.hasQuickPin || selectedAccount.hasRecoveryKey) && (
                      <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[var(--bg-hover)] border border-[var(--border-subtle)]">
                        {selectedAccount.hasQuickPin && (
                          <button
                            type="button"
                            onClick={() => {
                              setSignInMethod('quick_pin');
                              setStatusMessage(null);
                            }}
                            className={`flex-1 h-7 rounded-md text-[11px] cursor-pointer whitespace-nowrap ${
                              signInMethod === 'quick_pin'
                                ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium border border-[var(--border-subtle)]'
                                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {lt('빠른 PIN', 'Quick PIN', 'クイックPIN')}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setSignInMethod('passphrase');
                            setStatusMessage(null);
                          }}
                          className={`flex-1 h-7 rounded-md text-[11px] cursor-pointer whitespace-nowrap ${
                            signInMethod === 'passphrase'
                              ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium border border-[var(--border-subtle)]'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {lt('암호', 'Passphrase', 'パスフレーズ')}
                        </button>
                        {selectedAccount.hasRecoveryKey && (
                          <button
                            type="button"
                            onClick={() => {
                              setSignInMethod('recovery');
                              setStatusMessage(null);
                            }}
                            className={`flex-1 h-7 rounded-md text-[11px] cursor-pointer whitespace-nowrap ${
                              signInMethod === 'recovery'
                                ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium border border-[var(--border-subtle)]'
                                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {lt('복구 키', 'Recovery', '復旧キー')}
                          </button>
                        )}
                      </div>
                    )}

                    {/* Credential inputs */}
                    {signInMethod === 'passphrase' && (
                      <div className="space-y-1.5">
                        <label className="block text-xs text-[var(--text-secondary)]">
                          {lt('마스터 암호', 'Passphrase', 'パスフレーズ')}
                        </label>
                        <div className="relative">
                          <input
                            type={showSignInPassphrase ? 'text' : 'password'}
                            value={signInPassphrase}
                            onChange={(e) => {
                              setSignInPassphrase(e.target.value);
                              setStatusMessage(null);
                            }}
                            autoComplete="current-password"
                            disabled={lockoutRemaining > 0 || isBusy}
                            placeholder={lt('암호 입력', 'Enter passphrase', 'パスフレーズを入力')}
                            className="w-full h-8 pl-3 pr-9 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--text-primary)]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowSignInPassphrase((v) => !v)}
                            className="absolute right-0 top-0 h-8 w-8 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                            aria-label={lt('암호 표시 전환', 'Toggle passphrase visibility', 'パスフレーズ表示切替')}
                          >
                            {showSignInPassphrase ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    )}

                    {signInMethod === 'quick_pin' && (
                      <div className="space-y-1.5">
                        <label className="block text-xs text-[var(--text-secondary)]">
                          {lt(
                            `빠른 PIN (${selectedAccount.quickPinLength ?? 4}자리)`,
                            `Quick PIN (${selectedAccount.quickPinLength ?? 4} digits)`,
                            `クイックPIN (${selectedAccount.quickPinLength ?? 4}桁)`
                          )}
                        </label>
                        <input
                          type="password"
                          inputMode="numeric"
                          maxLength={selectedAccount.quickPinLength ?? 4}
                          value={signInQuickPin}
                          onChange={(e) => {
                            const maxLen = selectedAccount.quickPinLength ?? 4;
                            setSignInQuickPin(e.target.value.replace(/\D/g, '').slice(0, maxLen));
                            setStatusMessage(null);
                          }}
                          disabled={lockoutRemaining > 0 || isBusy}
                          placeholder={'•'.repeat(selectedAccount.quickPinLength ?? 4)}
                          className="w-full h-8 px-3 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-xs text-[var(--text-primary)] tracking-[0.35em] tabular-nums placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--text-primary)]"
                        />
                      </div>
                    )}

                    {signInMethod === 'recovery' && (
                      <div className="space-y-2.5">
                        <div className="space-y-1">
                          <label className="block text-xs text-[var(--text-secondary)]">
                            {lt('일회용 복구 키', 'Recovery Key', 'リカバリーキー')}
                          </label>
                          <input
                            type="text"
                            value={recoveryInput}
                            onChange={(e) => {
                              setRecoveryInput(e.target.value);
                              setStatusMessage(null);
                            }}
                            disabled={lockoutRemaining > 0 || isBusy}
                            placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
                            className="w-full h-8 px-3 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--text-primary)]"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="block text-xs text-[var(--text-secondary)]">
                            {lt('새 마스터 암호', 'New Passphrase', '新しいパスフレーズ')}
                          </label>
                          <div className="relative">
                            <input
                              type={showRecoveryPassphrase ? 'text' : 'password'}
                              value={recoveryNewPassphrase}
                              onChange={(e) => {
                                setRecoveryNewPassphrase(e.target.value);
                                setStatusMessage(null);
                              }}
                              autoComplete="new-password"
                              disabled={lockoutRemaining > 0 || isBusy}
                              placeholder={lt(
                                `최소 ${MIN_PASSPHRASE_LENGTH}자 이상`,
                                `Minimum ${MIN_PASSPHRASE_LENGTH} characters`,
                                `${MIN_PASSPHRASE_LENGTH}文字以上`
                              )}
                              className="w-full h-8 pl-3 pr-9 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--text-primary)]"
                            />
                            <button
                              type="button"
                              onClick={() => setShowRecoveryPassphrase((v) => !v)}
                              className="absolute right-0 top-0 h-8 w-8 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                            >
                              {showRecoveryPassphrase ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {lockoutRemaining > 0 && (
                      <p className="text-[11px] text-amber-400">
                        {lt(
                          `연속 오류로 잠겼습니다. ${lockoutRemaining}초 후 다시 시도하세요.`,
                          `Temporarily locked after failed attempts. Retry in ${lockoutRemaining}s.`,
                          `連続失敗のためロックされています。${lockoutRemaining}秒後に再試行してください。`
                        )}
                      </p>
                    )}

                    {statusMessage && (
                      <p className="text-[11px] text-amber-400 leading-snug">{statusMessage}</p>
                    )}

                    <button
                      type="submit"
                      disabled={isBusy || isBioVerifying || lockoutRemaining > 0}
                      className="w-full h-9 rounded-lg bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 disabled:opacity-50 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>
                        {signInMethod === 'recovery'
                          ? lt('암호 재설정 및 로그인', 'Reset Passphrase & Sign In', 'パスフレーズ再設定とサインイン')
                          : lt('잠금 해제', 'Unlock Workspace', 'ロック解除')}
                      </span>
                    </button>

                    {selectedAccount.hasBiometrics && (
                      <button
                        type="button"
                        disabled={isBusy || isBioVerifying || lockoutRemaining > 0}
                        onClick={handleBiometricClick}
                        className="w-full h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        {isBioVerifying ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Fingerprint className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {lt('생체 인증으로 잠금 해제', 'Unlock with Biometrics', '生体認証でロック解除')}
                        </span>
                      </button>
                    )}

                    {/* Account deletion confirmation */}
                    {confirmDeleteAccountId === selectedAccount.id ? (
                      <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 space-y-2">
                        <p className="text-[11px] text-[var(--text-primary)] leading-snug">
                          {lt(
                            `'${selectedAccount.username}' 계정의 모든 로컬 암호화 데이터가 영구 삭제됩니다.`,
                            `All encrypted local data for '${selectedAccount.username}' will be permanently deleted.`,
                            `「${selectedAccount.username}」の暗号化ローカルデータが完全に削除されます。`
                          )}
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteAccountId(null)}
                            className="flex-1 h-7 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[11px] text-[var(--text-secondary)] cursor-pointer"
                          >
                            {lt('취소', 'Cancel', 'キャンセル')}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleConfirmDeleteAccount(selectedAccount.id)}
                            className="flex-1 h-7 rounded-md bg-rose-600 hover:bg-rose-500 text-[11px] font-medium text-white cursor-pointer"
                          >
                            {lt('영구 삭제', 'Delete Forever', '完全削除')}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-end">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteAccountId(selectedAccount.id)}
                          className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>{lt('계정 삭제', 'Delete account', 'アカウント削除')}</span>
                        </button>
                      </div>
                    )}
                  </form>
                ) : (
                  <form
                    onSubmit={handleSubmitCreate}
                    className={`${showCompactMobileEntry ? 'hidden lg:block' : 'block'} space-y-3`}
                  >
                    <div className="space-y-1">
                      <label className="block text-xs text-[var(--text-secondary)]">
                        {lt('계정 이름', 'Username', 'アカウント名')}
                      </label>
                      <input
                        type="text"
                        value={username}
                        onChange={(e) => {
                          setUsername(e.target.value);
                          setStatusMessage(null);
                        }}
                        autoComplete="username"
                        maxLength={40}
                        placeholder={lt('예: Personal, Studio', 'e.g., Personal, Studio', '例: Personal, Studio')}
                        className="w-full h-8 px-3 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--text-primary)]"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <label className="block text-xs text-[var(--text-secondary)]">
                          {lt('마스터 암호', 'Passphrase', 'パスフレーズ')}
                        </label>
                        {passphrase.length > 0 && (
                          <span className="text-[11px] text-[var(--text-muted)]">
                            {strengthLabel(strength.labelKey)}
                          </span>
                        )}
                      </div>
                      <div className="relative">
                        <input
                          type={showCreatePassphrase ? 'text' : 'password'}
                          value={passphrase}
                          onChange={(e) => {
                            setPassphrase(e.target.value);
                            setStatusMessage(null);
                          }}
                          autoComplete="new-password"
                          placeholder={lt(
                            `최소 ${MIN_PASSPHRASE_LENGTH}자 이상`,
                            `Minimum ${MIN_PASSPHRASE_LENGTH} characters`,
                            `${MIN_PASSPHRASE_LENGTH}文字以上`
                          )}
                          className="w-full h-8 pl-3 pr-9 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--text-primary)]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowCreatePassphrase((v) => !v)}
                          className="absolute right-0 top-0 h-8 w-8 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                          aria-label={lt('암호 표시 전환', 'Toggle passphrase visibility', 'パスフレーズ表示切替')}
                        >
                          {showCreatePassphrase ? (
                            <EyeOff className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                      {passphrase.length > 0 && (
                        <div className="grid grid-cols-4 gap-1 pt-0.5">
                          {[1, 2, 3, 4].map((bar) => (
                            <span
                              key={bar}
                              className={`h-1 rounded-full transition-colors ${
                                strength.score >= bar
                                  ? strengthColor(strength.score)
                                  : 'bg-[var(--border-subtle)]'
                              }`}
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs text-[var(--text-secondary)]">
                        {lt('암호 확인', 'Confirm Passphrase', 'パスフレーズ確認')}
                      </label>
                      <input
                        type={showCreatePassphrase ? 'text' : 'password'}
                        value={confirmPassphrase}
                        onChange={(e) => {
                          setConfirmPassphrase(e.target.value);
                          setStatusMessage(null);
                        }}
                        autoComplete="new-password"
                        placeholder={lt('암호 다시 입력', 'Re-enter passphrase', 'もう一度入力')}
                        className="w-full h-8 px-3 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--text-primary)]"
                      />
                    </div>

                    {/* Collapsible optional settings: Quick PIN, Recovery Key, Data Import */}
                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setShowCreateOptions((prev) => !prev)}
                        aria-expanded={showCreateOptions}
                        className="w-full h-8 px-3 flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <span className="font-medium">{lt('추가 옵션', 'Options', 'オプション')}</span>
                        <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                          <span className="truncate max-w-[160px]">{optionsSummary}</span>
                          <ChevronDown
                            className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
                              showCreateOptions ? 'rotate-180' : ''
                            }`}
                          />
                        </span>
                      </button>

                      {showCreateOptions && (
                        <div className="px-3 pb-3 pt-2 border-t border-[var(--border-subtle)] space-y-2.5">
                          {/* Optional Quick PIN */}
                          <div className="space-y-2">
                            <label className="flex items-center justify-between gap-2 cursor-pointer">
                              <span className="text-xs text-[var(--text-primary)]">
                                {lt('빠른 PIN 추가', 'Quick PIN', 'クイックPIN')}
                              </span>
                              <input
                                type="checkbox"
                                checked={enableQuickPin}
                                onChange={(e) => {
                                  setEnableQuickPin(e.target.checked);
                                  setQuickPin('');
                                  setQuickPinConfirm('');
                                  setStatusMessage(null);
                                }}
                                className="accent-[var(--text-primary)] w-3.5 h-3.5 cursor-pointer"
                              />
                            </label>

                            {enableQuickPin && (
                              <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                  <span className="text-[11px] text-[var(--text-muted)]">
                                    {lt('PIN 자릿수', 'Length', '桁数')}
                                  </span>
                                  <div className="flex items-center gap-1">
                                    {([4, 6] as const).map((len) => (
                                      <button
                                        key={len}
                                        type="button"
                                        onClick={() => {
                                          setQuickPinLength(len);
                                          setQuickPin('');
                                          setQuickPinConfirm('');
                                        }}
                                        className={`h-7 px-2 rounded text-[11px] tabular-nums cursor-pointer ${
                                          quickPinLength === len
                                            ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)] font-medium'
                                            : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
                                        }`}
                                      >
                                        {lt(`${len}자리`, `${len} digits`, `${len}桁`)}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                  <input
                                    type="password"
                                    inputMode="numeric"
                                    maxLength={quickPinLength}
                                    value={quickPin}
                                    onChange={(e) =>
                                      setQuickPin(e.target.value.replace(/\D/g, '').slice(0, quickPinLength))
                                    }
                                    placeholder={lt(`${quickPinLength}자리 PIN`, `${quickPinLength}-digit PIN`, `${quickPinLength}桁PIN`)}
                                    className="w-full h-8 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] tracking-[0.25em] tabular-nums outline-none"
                                  />
                                  <input
                                    type="password"
                                    inputMode="numeric"
                                    maxLength={quickPinLength}
                                    value={quickPinConfirm}
                                    onChange={(e) =>
                                      setQuickPinConfirm(e.target.value.replace(/\D/g, '').slice(0, quickPinLength))
                                    }
                                    placeholder={lt('PIN 확인', 'Confirm PIN', 'PIN確認')}
                                    className="w-full h-8 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] tracking-[0.25em] tabular-nums outline-none"
                                  />
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Recovery key toggle */}
                          <label className="flex items-center justify-between gap-2 cursor-pointer">
                            <span className="text-xs text-[var(--text-primary)]">
                              {lt('일회용 복구 키 생성', 'One-time recovery key', 'リカバリーキーを生成')}
                            </span>
                            <input
                              type="checkbox"
                              checked={generateRecovery}
                              onChange={(e) => setGenerateRecovery(e.target.checked)}
                              className="accent-[var(--text-primary)] w-3.5 h-3.5 cursor-pointer"
                            />
                          </label>

                          {/* Optional migration selector */}
                          {hasAnyMigrationOption && (
                            <div className="space-y-2 pt-1 border-t border-[var(--border-subtle)]">
                              <span className="block text-[11px] text-[var(--text-muted)]">
                                {lt('초기 데이터', 'Initial data', '初期データ')}
                              </span>
                              <select
                                value={migrationMode}
                                onChange={(e) => {
                                  setMigrationMode(e.target.value as AccountMigrationMode);
                                  setLegacyPin('');
                                }}
                                className="w-full h-8 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
                              >
                                <option value="none" className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                                  {lt('빈 상태로 시작', 'Start empty', '空の状態で開始')}
                                </option>
                                {hasGuestMigrationData && (
                                  <option value="guest" className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                                    {lt('게스트 데이터 가져오기', 'Import guest data', 'ゲストデータを引き継ぐ')}
                                  </option>
                                )}
                                {legacyStatus.hasLegacyPlaintextData && (
                                  <option value="legacy_plaintext" className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                                    {lt('기존 로컬 일정 가져오기', 'Import legacy schedule', '既存予定を引き継ぐ')}
                                  </option>
                                )}
                                {legacyStatus.hasLegacyEncryptedVault && (
                                  <option value="legacy_vault" className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                                    {lt('기존 암호화 볼트 마이그레이션', 'Migrate legacy vault', '既存ボールトを移行')}
                                  </option>
                                )}
                              </select>
                              {migrationMode === 'legacy_vault' && (
                                <input
                                  type="password"
                                  inputMode="numeric"
                                  maxLength={6}
                                  value={legacyPin}
                                  onChange={(e) => setLegacyPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                  placeholder={lt('기존 볼트 PIN', 'Legacy vault PIN', '既存ボールトPIN')}
                                  className="w-full h-8 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] tabular-nums outline-none"
                                />
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {statusMessage && (
                      <p className="text-[11px] text-amber-400 leading-snug">{statusMessage}</p>
                    )}

                    <button
                      type="submit"
                      disabled={isBusy}
                      className="w-full h-9 rounded-lg bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 disabled:opacity-50 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>
                        {lt('로컬 계정 생성 및 시작', 'Create Account & Start', 'アカウント作成して開始')}
                      </span>
                    </button>
                  </form>
                )}

                {/* Legal consent */}
                {!initialHasConsented ? (
                  <div
                    className={`rounded-xl border px-3 py-2.5 transition-colors duration-150 ${
                      consentHighlight
                        ? 'border-amber-500/60 bg-amber-500/10'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                    }`}
                  >
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <span className="relative flex items-center justify-center mt-0.5 shrink-0">
                        <input
                          ref={consentCheckboxRef}
                          type="checkbox"
                          checked={hasConsented}
                          onChange={(e) => {
                            setHasConsented(e.target.checked);
                            if (e.target.checked) {
                              setConsentHighlight(false);
                              setStatusMessage(null);
                            }
                          }}
                          className="peer sr-only"
                        />
                        <span className="w-4 h-4 rounded border border-[var(--border-strong)] bg-[var(--bg-canvas)] peer-checked:bg-[var(--text-primary)] peer-checked:border-[var(--text-primary)] flex items-center justify-center">
                          {hasConsented && (
                            <Check className="w-3 h-3 text-[var(--bg-canvas)]" strokeWidth={2.6} />
                          )}
                        </span>
                      </span>
                      <span className="text-xs leading-snug text-[var(--text-secondary)] break-keep">
                        <span className="font-semibold text-[var(--text-primary)] block">
                          {lt(
                            '[필수] AI API Key 보안 및 과금 책임 면책 동의',
                            '[Required] AI API Key Security & Billing Liability Disclaimer',
                            '[必須] AI APIキーのセキュリティ及び課金責任の免責同意'
                          )}
                        </span>
                        <span className="block mt-1 text-[11px] text-[var(--text-muted)] leading-relaxed">
                          {lt(
                            `API Key 관리 및 과금 책임은 사용자 본인에게 있으며 제작자(${CREATOR_ENTITY.teamName}) 면책에 동의합니다.`,
                            `You are solely responsible for API key management and billing, and agree to indemnify the creator (${CREATOR_ENTITY.teamName}).`,
                            `APIキーの管理および課金責任はユーザー本人にあり、制作者(${CREATOR_ENTITY.teamName})の免責に同意します。`
                          )}{' '}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              openLegalDrawer('disclaimer');
                            }}
                            className="text-[var(--text-primary)] hover:opacity-80 underline underline-offset-4 cursor-pointer whitespace-nowrap"
                          >
                            {lt('전문 보기', 'Read Full Text', '全文を見る')}
                          </button>
                        </span>
                      </span>
                    </label>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 px-1 text-[11px] text-[var(--text-muted)]">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                      <span>
                        {lt(
                          '면책 동의 완료',
                          'Disclaimer accepted',
                          '免責事項に同意済み'
                        )}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => openLegalDrawer('disclaimer')}
                      className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline underline-offset-4 cursor-pointer whitespace-nowrap"
                    >
                      {lt('조항 보기', 'View Terms', '条項を見る')}
                    </button>
                  </div>
                )}

                {/* Guest Mode divider & CTA (shown when form or sign-in is open) */}
                <div className={`${showCompactMobileEntry ? 'hidden lg:block' : 'block'} space-y-2 pt-0.5`}>
                  <div className="relative flex items-center" aria-hidden="true">
                    <div className="flex-1 border-t border-[var(--border-subtle)]" />
                    <span className="px-3 text-[11px] font-medium text-[var(--text-muted)] whitespace-nowrap">
                      {lt('또는', 'or', 'または')}
                    </span>
                    <div className="flex-1 border-t border-[var(--border-subtle)]" />
                  </div>

                  <button
                    type="button"
                    disabled={isBusy || isBioVerifying}
                    onClick={handleGuestClick}
                    className="w-full h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {lt('게스트 모드로 체험', 'Try Guest Mode', 'ゲストモードで体験')}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
        </section>
      </div>

      {/* 4. Footer colophon & directory */}
      <footer className="min-w-0 lg:col-start-1 lg:row-start-3 px-5 sm:px-10 lg:px-14 xl:px-20 pb-5 pt-2 lg:pb-8 lg:pt-2 text-xs text-[var(--text-muted)] shrink-0">
        <div className="pt-3.5 sm:pt-4 border-t border-[var(--border-subtle)] space-y-2.5 sm:space-y-3">
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-y-1 sm:gap-x-2 text-xs leading-relaxed">
            <span className="text-[var(--text-secondary)] font-medium sm:font-normal">
              {CREATOR_ENTITY.fullTitle}
            </span>
            <span aria-hidden="true" className="hidden sm:inline text-[var(--text-muted)]">
              ·
            </span>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 sm:inline-flex sm:justify-start sm:gap-x-2 text-[var(--text-muted)]">
              <span>{CREATOR_ENTITY.jurisdiction}</span>
              <span aria-hidden="true" className="hidden sm:inline text-[var(--text-muted)]">
                ·
              </span>
              <button
                type="button"
                onClick={handleCopyCreatorEmail}
                className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150 cursor-pointer whitespace-nowrap"
                title={lt('클릭하여 제작자 이메일 복사', 'Click to copy creator email', 'クリックして制作者メールをコピー')}
              >
                <span>{CREATOR_ENTITY.email}</span>
                {copiedCreatorEmail ? (
                  <Check className="w-3 h-3 text-emerald-500" />
                ) : (
                  <Copy className="w-3 h-3 text-[var(--text-muted)]" />
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 sm:gap-3">
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:flex sm:flex-wrap sm:items-center sm:gap-x-2.5 sm:gap-y-1 text-xs">
              <button
                type="button"
                onClick={() => openLegalDrawer('disclaimer')}
                className="text-left sm:text-center text-[var(--text-muted)] hover:text-[var(--text-primary)] underline-offset-4 hover:underline transition-colors duration-150 cursor-pointer whitespace-nowrap"
              >
                {lt('AI 보안·과금 면책고지', 'AI Security & Billing Disclaimer', 'AIセキュリティ・課金免責告知')}
              </button>
              <span aria-hidden="true" className="hidden sm:inline text-[var(--text-muted)]">
                ·
              </span>
              <button
                type="button"
                onClick={() => openLegalDrawer('privacy')}
                className="text-left sm:text-center text-[var(--text-muted)] hover:text-[var(--text-primary)] underline-offset-4 hover:underline transition-colors duration-150 cursor-pointer whitespace-nowrap"
              >
                {lt('개인정보처리방침', 'Privacy Policy', 'プライバシーポリシー')}
              </button>
              <span aria-hidden="true" className="hidden sm:inline text-[var(--text-muted)]">
                ·
              </span>
              <button
                type="button"
                onClick={() => openLegalDrawer('opensource')}
                className="text-left sm:text-center text-[var(--text-muted)] hover:text-[var(--text-primary)] underline-offset-4 hover:underline transition-colors duration-150 cursor-pointer whitespace-nowrap"
              >
                {lt('오픈소스 저작권 고지', 'Open Source Licenses', 'オープンソースライセンス')}
              </button>
              <span aria-hidden="true" className="hidden sm:inline text-[var(--text-muted)]">
                ·
              </span>
              <button
                type="button"
                onClick={() => openLegalDrawer('colophon')}
                className="text-left sm:text-center text-[var(--text-muted)] hover:text-[var(--text-primary)] underline-offset-4 hover:underline transition-colors duration-150 cursor-pointer whitespace-nowrap"
              >
                {lt('제작 노트', 'Colophon', '制作ノート')}
              </button>
            </div>

            <div
              ref={siteMenuRef}
              className="grid grid-cols-2 gap-2 w-full sm:w-auto sm:flex sm:items-center shrink-0"
            >
              <div className="relative">
                <button
                  type="button"
                  onClick={() =>
                    setOpenSiteMenu((prev) => (prev === 'universe' ? null : 'universe'))
                  }
                  aria-haspopup="menu"
                  aria-expanded={openSiteMenu === 'universe'}
                  className={`w-full sm:w-auto h-9 sm:h-7 px-3 sm:px-2.5 rounded-lg sm:rounded-md border text-xs inline-flex items-center justify-between sm:justify-start gap-1.5 transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 ${
                    openSiteMenu === 'universe'
                      ? 'bg-[var(--bg-active)] border-[var(--border-strong)] text-[var(--text-primary)]'
                      : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span>{lt('고구마 유니버스', 'Goguma Universe', 'Gogumaユニバース')}</span>
                  <ChevronUp
                    className={`w-3 h-3 text-[var(--text-muted)] transition-transform duration-150 shrink-0 ${
                      openSiteMenu === 'universe' ? 'rotate-180 text-[var(--text-primary)]' : ''
                    }`}
                  />
                </button>

                {openSiteMenu === 'universe' && (
                  <div
                    role="menu"
                    aria-label={lt('고구마 유니버스 바로가기', 'Goguma Universe Shortcuts', 'Gogumaユニバースショートカット')}
                    className="luxury-popover-surface absolute bottom-full mb-2 left-0 xl:left-auto xl:right-0 min-w-[200px] max-w-[calc(100vw-2.5rem)] py-1.5 rounded-xl border border-[var(--border-subtle)] shadow-[0_14px_32px_rgba(0,0,0,0.4)] backdrop-blur-xl z-30"
                  >
                    {gogumaUniverseLinks.map((item) => (
                      <a
                        key={item.label}
                        role="menuitem"
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setOpenSiteMenu(null)}
                        aria-label={lt(`${item.label} 이동`, `Open ${item.label}`, `${item.label}を開く`)}
                        className="group flex items-center justify-between gap-4 px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 whitespace-nowrap"
                      >
                        <span>{item.label}</span>
                        <ArrowUpRight className="w-3 h-3 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] transition-colors shrink-0" />
                      </a>
                    ))}
                  </div>
                )}
              </div>

              <div className="relative">
                <button
                  type="button"
                  onClick={() =>
                    setOpenSiteMenu((prev) => (prev === 'related' ? null : 'related'))
                  }
                  aria-haspopup="menu"
                  aria-expanded={openSiteMenu === 'related'}
                  className={`w-full sm:w-auto h-9 sm:h-7 px-3 sm:px-2.5 rounded-lg sm:rounded-md border text-xs inline-flex items-center justify-between sm:justify-start gap-1.5 transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 ${
                    openSiteMenu === 'related'
                      ? 'bg-[var(--bg-active)] border-[var(--border-strong)] text-[var(--text-primary)]'
                      : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span>{lt('관련 사이트', 'Related Sites', '関連サイト')}</span>
                  <ChevronUp
                    className={`w-3 h-3 text-[var(--text-muted)] transition-transform duration-150 shrink-0 ${
                      openSiteMenu === 'related' ? 'rotate-180 text-[var(--text-primary)]' : ''
                    }`}
                  />
                </button>

                {openSiteMenu === 'related' && (
                  <div
                    role="menu"
                    aria-label={lt('관련 사이트 바로가기', 'Related Sites Shortcuts', '関連サイトショートカット')}
                    className="luxury-popover-surface absolute bottom-full mb-2 right-0 min-w-[240px] max-w-[calc(100vw-2.5rem)] max-h-[60dvh] overflow-y-auto py-1.5 rounded-xl border border-[var(--border-subtle)] shadow-[0_14px_32px_rgba(0,0,0,0.4)] backdrop-blur-xl z-30"
                  >
                    {relatedSiteLinks.map((item) => (
                      <a
                        key={item.label}
                        role="menuitem"
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setOpenSiteMenu(null)}
                        aria-label={lt(`${item.label} 이동`, `Open ${item.label}`, `${item.label}を開く`)}
                        className="group flex items-center justify-between gap-4 px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 whitespace-nowrap"
                      >
                        <span>{item.label}</span>
                        <ArrowUpRight className="w-3 h-3 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] transition-colors shrink-0" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </footer>

      <React.Suspense fallback={null}>
        <LegalAndColophonDrawer
          isOpen={drawerState.isOpen}
          initialTab={drawerState.tab}
          onClose={() => setDrawerState((prev) => ({ ...prev, isOpen: false }))}
          onCopySuccess={showGateToast}
        />
      </React.Suspense>

      {inlineToast && (
        <div className="fixed bottom-6 right-6 z-[90] bg-[var(--bg-elevated)] text-[var(--text-primary)] text-xs px-4 py-2.5 rounded-xl border border-[var(--border-strong)] shadow-2xl">
          {inlineToast}
        </div>
      )}
    </div>
  );
};
