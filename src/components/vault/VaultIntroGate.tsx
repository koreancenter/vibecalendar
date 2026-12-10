import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronUp,
  Copy,
  Delete,
  Fingerprint,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import {
  PinLengthOption,
  VaultInvalidPinError,
} from '../../utils/vaultCrypto';
import { BiometricUserCancelledError } from '../../utils/webauthnBiometrics';
import { CREATOR_ENTITY } from '../../constants/legal';
import type { LegalDrawerTab } from './LegalAndColophonDrawer';
import { useLocaleText } from '../../i18n/useLocaleText';

const LegalAndColophonDrawer = React.lazy(() =>
  import('./LegalAndColophonDrawer').then((m) => ({ default: m.LegalAndColophonDrawer }))
);

interface VaultIntroGateProps {
  mode: 'onboarding' | 'locked';
  vaultPinLength: PinLengthOption;
  isBiometricEnabled?: boolean;
  initialHasConsented: boolean;
  onCreateVault: (pin: string, pinLength: PinLengthOption) => Promise<void>;
  onUnlockVault: (pin: string) => Promise<void>;
  onUnlockVaultWithBiometrics?: () => Promise<void>;
  onEnterBrowseWithoutLock: () => void;
  onFactoryResetVault: () => void;
}

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_SECONDS = 30;

interface FooterDirectoryItem {
  label: string;
  href: string;
}

export const VaultIntroGate: React.FC<VaultIntroGateProps> = ({
  mode,
  vaultPinLength,
  isBiometricEnabled = false,
  initialHasConsented,
  onCreateVault,
  onUnlockVault,
  onUnlockVaultWithBiometrics,
  onEnterBrowseWithoutLock,
  onFactoryResetVault,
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
          'Web Crypto AES-256-GCM 암호화 · 생체 인증 · 오프라인 PWA를 지원합니다.',
          'Supports Web Crypto AES-256-GCM encryption, biometrics, and offline PWA.',
          'Web Crypto AES-256-GCM暗号化・生体認証・オフラインPWAに対応しています。'
        ),
      },
    ],
    [lt]
  );

  const [pinLength, setPinLength] = useState<PinLengthOption>(
    mode === 'locked' ? vaultPinLength : 4
  );
  const [setupStep, setSetupStep] = useState<'enter' | 'confirm' | 'awaiting_consent'>('enter');
  const [firstPin, setFirstPin] = useState<string>('');
  const [stagedConfirmedPin, setStagedConfirmedPin] = useState<string>('');
  const [digits, setDigits] = useState<string>('');
  const [mobilePinExpanded, setMobilePinExpanded] = useState<boolean>(false);

  const [hasConsented, setHasConsented] = useState<boolean>(initialHasConsented);
  const [consentHighlight, setConsentHighlight] = useState<boolean>(false);

  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [isBioVerifying, setIsBioVerifying] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isErrorShake, setIsErrorShake] = useState<boolean>(false);

  const [failedAttempts, setFailedAttempts] = useState<number>(0);
  const [lockoutRemaining, setLockoutRemaining] = useState<number>(0);

  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState<boolean>(false);
  const [drawerState, setDrawerState] = useState<{
    isOpen: boolean;
    tab: LegalDrawerTab;
  }>({
    isOpen: false,
    tab: 'disclaimer',
  });

  const [copiedCreatorEmail, setCopiedCreatorEmail] = useState<boolean>(false);
  const [inlineToast, setInlineToast] = useState<string | null>(null);
  const [openSiteMenu, setOpenSiteMenu] = useState<'universe' | 'related' | null>(null);

  const consentCheckboxRef = useRef<HTMLInputElement>(null);
  const siteMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (mode === 'locked') {
      setPinLength(vaultPinLength);
      setSetupStep('enter');
      setFirstPin('');
      setStagedConfirmedPin('');
      setDigits('');
      setStatusMessage(null);
      setMobilePinExpanded(true);
    } else {
      setSetupStep('enter');
      setFirstPin('');
      setStagedConfirmedPin('');
      setDigits('');
      setStatusMessage(null);
      setMobilePinExpanded(false);
    }
  }, [mode, vaultPinLength]);

  useEffect(() => {
    if (lockoutRemaining <= 0) return;
    const timer = setInterval(() => {
      setLockoutRemaining((prev) => {
        if (prev <= 1) {
          setStatusMessage(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [lockoutRemaining]);

  const showGateToast = useCallback((msg: string) => {
    setInlineToast(msg);
    setTimeout(() => {
      setInlineToast((current) => (current === msg ? null : current));
    }, 2600);
  }, []);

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

  const triggerShake = useCallback((message: string) => {
    setStatusMessage(message);
    setIsErrorShake(false);
    requestAnimationFrame(() => {
      setIsErrorShake(true);
      setTimeout(() => setIsErrorShake(false), 240);
    });
  }, []);

  const openLegalDrawer = useCallback((tab: LegalDrawerTab) => {
    setDrawerState({ isOpen: true, tab });
  }, []);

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
      setTimeout(() => setCopiedCreatorEmail(false), 2000);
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

  const resetSetupFlow = useCallback((nextLength?: PinLengthOption) => {
    if (nextLength) setPinLength(nextLength);
    setSetupStep('enter');
    setFirstPin('');
    setStagedConfirmedPin('');
    setDigits('');
    setStatusMessage(null);
  }, []);

  const executeOnboardingCreation = useCallback(
    async (confirmedPin: string, length: PinLengthOption) => {
      setIsBusy(true);
      setStatusMessage(
        lt(
          'AES-256-GCM 암호화 키를 생성하고 있습니다...',
          'Generating AES-256-GCM encryption key...',
          'AES-256-GCM 暗号化キーを生成しています...'
        )
      );
      try {
        await onCreateVault(confirmedPin, length);
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : lt(
                '볼트 암호화 생성 중 오류가 발생했습니다.',
                'Failed to create encrypted vault.',
                '暗号化ボールトの作成中にエラーが発生しました。'
              );
        triggerShake(msg);
        setSetupStep('enter');
        setFirstPin('');
        setStagedConfirmedPin('');
        setDigits('');
      } finally {
        setIsBusy(false);
      }
    },
    [lt, onCreateVault, triggerShake]
  );

  const executeVaultUnlock = useCallback(
    async (enteredPin: string) => {
      if (!hasConsented) {
        setStagedConfirmedPin(enteredPin);
        setConsentHighlight(true);
        setStatusMessage(
          lt(
            '잠금 해제 전 아래 AI API 보안·과금 면책 조항에 동의해 주세요.',
            'Please agree to the AI API security & billing disclaimer below before unlocking.',
            'ロック解除前に下のAI APIセキュリティ・課金免責事項に同意してください。'
          )
        );
        consentCheckboxRef.current?.focus();
        return;
      }

      setIsBusy(true);
      setStatusMessage(null);
      try {
        await onUnlockVault(enteredPin);
      } catch (err) {
        setDigits('');
        setStagedConfirmedPin('');
        if (err instanceof VaultInvalidPinError) {
          const nextFails = failedAttempts + 1;
          if (nextFails >= MAX_FAILED_ATTEMPTS) {
            setFailedAttempts(0);
            setLockoutRemaining(LOCKOUT_SECONDS);
            triggerShake(
              lt(
                `PIN 5회 불일치로 ${LOCKOUT_SECONDS}초간 입력이 일시 제한됩니다.`,
                `Too many failed PIN attempts. Locked for ${LOCKOUT_SECONDS}s.`,
                `PINに5回失敗したため ${LOCKOUT_SECONDS}秒間入力を制限します。`
              )
            );
          } else {
            setFailedAttempts(nextFails);
            triggerShake(
              lt(
                `PIN이 일치하지 않습니다. (${nextFails}/${MAX_FAILED_ATTEMPTS})`,
                `Incorrect PIN. (${nextFails}/${MAX_FAILED_ATTEMPTS})`,
                `PINが一致しません。(${nextFails}/${MAX_FAILED_ATTEMPTS})`
              )
            );
          }
        } else {
          const msg =
            err instanceof Error
              ? err.message
              : lt(
                  '볼트 복호화 중 오류가 발생했습니다.',
                  'Failed to decrypt vault.',
                  'ボールトの復号中にエラーが発生しました。'
                );
          triggerShake(msg);
        }
      } finally {
        setIsBusy(false);
      }
    },
    [failedAttempts, hasConsented, lt, onUnlockVault, triggerShake]
  );

  const handleBiometricUnlock = useCallback(async () => {
    if (
      mode !== 'locked' ||
      !isBiometricEnabled ||
      !onUnlockVaultWithBiometrics ||
      isBusy ||
      isBioVerifying ||
      lockoutRemaining > 0
    ) {
      return;
    }

    if (!hasConsented) {
      setConsentHighlight(true);
      setStatusMessage(
        lt(
          '잠금 해제 전 아래 AI API 보안·과금 면책 조항에 동의해 주세요.',
          'Please agree to the AI API security & billing disclaimer below before unlocking.',
          'ロック解除前に下のAI APIセキュリティ・課金免責事項に同意してください。'
        )
      );
      consentCheckboxRef.current?.focus();
      return;
    }

    setIsBioVerifying(true);
    setStatusMessage(
      lt(
        '기기 생체 인증을 확인하고 있습니다...',
        'Verifying device biometrics...',
        '端末の生体認証を確認しています...'
      )
    );
    try {
      await onUnlockVaultWithBiometrics();
    } catch (err) {
      if (err instanceof BiometricUserCancelledError) {
        setStatusMessage(
          lt(
            '생체 인증이 취소되었습니다. PIN을 입력하거나 다시 시도해 주세요.',
            'Biometric prompt cancelled. Enter your PIN or try again.',
            '生体認証がキャンセルされました。PINを入力するか再試行してください。'
          )
        );
      } else {
        const msg =
          err instanceof Error
            ? err.message
            : lt(
                '생체 인증 확인 중 오류가 발생했습니다. PIN을 입력해 주세요.',
                'Biometric verification failed. Please enter your PIN.',
                '生体認証の確認中にエラーが発生しました。PINを入力してください。'
              );
        triggerShake(msg);
      }
    } finally {
      setIsBioVerifying(false);
    }
  }, [
    hasConsented,
    isBioVerifying,
    isBiometricEnabled,
    isBusy,
    lockoutRemaining,
    lt,
    mode,
    onUnlockVaultWithBiometrics,
    triggerShake,
  ]);

  const handleCompleteDigits = useCallback(
    (completed: string) => {
      if (mode === 'locked') {
        void executeVaultUnlock(completed);
        return;
      }

      if (setupStep === 'enter') {
        setFirstPin(completed);
        setDigits('');
        setSetupStep('confirm');
        setStatusMessage(null);
        return;
      }

      if (setupStep === 'confirm') {
        if (completed !== firstPin) {
          setDigits('');
          setFirstPin('');
          setSetupStep('enter');
          triggerShake(
            lt(
              '입력한 두 PIN이 일치하지 않습니다. 처음부터 다시 입력해 주세요.',
              'PIN entries did not match. Please enter again from the beginning.',
              '入力した2つのPINが一致しません。最初からやり直してください。'
            )
          );
          return;
        }

        if (!hasConsented) {
          setStagedConfirmedPin(completed);
          setSetupStep('awaiting_consent');
          setConsentHighlight(true);
          setStatusMessage(
            lt(
              '아래 면책 동의란에 체크하면 즉시 암호화 볼트가 열립니다.',
              'Check the disclaimer box below to open your encrypted vault immediately.',
              '下の免責同意欄にチェックすると即座に暗号化ボールトが開きます。'
            )
          );
          consentCheckboxRef.current?.focus();
          return;
        }

        void executeOnboardingCreation(completed, pinLength);
      }
    },
    [
      executeOnboardingCreation,
      executeVaultUnlock,
      firstPin,
      hasConsented,
      lt,
      mode,
      pinLength,
      setupStep,
      triggerShake,
    ]
  );

  const handleAppendDigit = useCallback(
    (digit: string) => {
      if (isBusy || isBioVerifying || lockoutRemaining > 0 || isResetConfirmOpen) return;
      if (setupStep === 'awaiting_consent') {
        setConsentHighlight(true);
        consentCheckboxRef.current?.focus();
        return;
      }
      setStatusMessage(null);
      setDigits((prev) => {
        if (prev.length >= pinLength) return prev;
        const next = prev + digit;
        if (next.length === pinLength) {
          queueMicrotask(() => handleCompleteDigits(next));
        }
        return next;
      });
    },
    [
      handleCompleteDigits,
      isBioVerifying,
      isBusy,
      isResetConfirmOpen,
      lockoutRemaining,
      pinLength,
      setupStep,
    ]
  );

  const handleBackspace = useCallback(() => {
    if (isBusy || isBioVerifying || lockoutRemaining > 0 || isResetConfirmOpen) return;
    if (setupStep === 'awaiting_consent') {
      resetSetupFlow();
      return;
    }
    setStatusMessage(null);
    setDigits((prev) => prev.slice(0, -1));
  }, [
    isBioVerifying,
    isBusy,
    isResetConfirmOpen,
    lockoutRemaining,
    resetSetupFlow,
    setupStep,
  ]);

  useEffect(() => {
    if (drawerState.isOpen || isResetConfirmOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'TEXTAREA' ||
          target.tagName === 'INPUT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        handleAppendDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Escape' && digits.length > 0) {
        e.preventDefault();
        setDigits('');
      } else if (
        e.key === 'Enter' &&
        mode === 'locked' &&
        isBiometricEnabled &&
        digits.length === 0
      ) {
        e.preventDefault();
        void handleBiometricUnlock();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    digits.length,
    drawerState.isOpen,
    handleAppendDigit,
    handleBackspace,
    handleBiometricUnlock,
    isBiometricEnabled,
    isResetConfirmOpen,
    mode,
  ]);

  const handleToggleConsent = (checked: boolean) => {
    setHasConsented(checked);
    if (checked) {
      setConsentHighlight(false);
      setStatusMessage(null);
      if (stagedConfirmedPin) {
        const readyPin = stagedConfirmedPin;
        setStagedConfirmedPin('');
        if (mode === 'onboarding') {
          void executeOnboardingCreation(readyPin, pinLength);
        } else {
          void executeVaultUnlock(readyPin);
        }
      }
    }
  };

  const handleBrowseWithoutLockClick = () => {
    if (isBusy || isBioVerifying) return;
    if (!hasConsented) {
      setConsentHighlight(true);
      triggerShake(
        lt(
          '둘러보기를 시작하려면 AI API Key 보안 및 과금 면책 조항에 동의해 주세요.',
          'Please agree to the AI API Key security & billing disclaimer to browse.',
          '閲覧を開始するにはAI APIキーのセキュリティ・課金免責事項に同意してください。'
        )
      );
      consentCheckboxRef.current?.focus();
      return;
    }
    onEnterBrowseWithoutLock();
  };

  const activeDotCount =
    setupStep === 'awaiting_consent' || (mode === 'locked' && stagedConfirmedPin)
      ? pinLength
      : digits.length;

  const canUseBiometricOnGate =
    mode === 'locked' && isBiometricEnabled && Boolean(onUnlockVaultWithBiometrics);

  const showKeypadOnMobile = mode === 'locked' || mobilePinExpanded || isResetConfirmOpen;

  return (
    <div className="min-h-screen lg:h-screen w-full max-w-full overflow-x-clip lg:overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)] font-sans antialiased grid grid-cols-1 lg:grid-cols-[1.32fr_1fr] lg:grid-rows-[auto_1fr_auto] select-none pb-[env(safe-area-inset-bottom)]">
      {/* 1. 브랜드 헤더 (모바일 1번 / 데스크톱 좌측 상단) */}
      <header className="min-w-0 order-1 lg:order-none lg:col-start-1 lg:row-start-1 px-5 sm:px-10 lg:px-14 xl:px-20 pt-5 pb-3 lg:pt-8 lg:pb-2 flex items-center justify-between gap-4">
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

      {/* 2. 에디토리얼 가치 제안 (모바일 온보딩 시 2번 첫 화면 노출 / 잠금·키패드 확장 시 3번) */}
      <section
        className={`min-w-0 ${
          showKeypadOnMobile ? 'order-3' : 'order-2'
        } lg:order-none lg:col-start-1 lg:row-start-2 px-5 sm:px-10 lg:px-14 xl:px-20 pt-2 pb-4 lg:py-6 flex flex-col justify-center`}
      >
        <div className="max-w-xl space-y-5 lg:space-y-7">
          <div className="space-y-3 lg:space-y-4">
            <p className="text-xs font-medium text-[var(--text-secondary)] tracking-wide">
              {lt('프라이빗 로컬 아키텍처', 'Private Local-First Architecture', 'プライベート ローカルアーキテクチャ')}
            </p>

            <h1 className="text-[clamp(1.65rem,3vw,2.75rem)] font-semibold text-[var(--text-primary)] tracking-tight leading-[1.22] break-keep [text-wrap:balance]">
              {lt(
                '복잡한 일정과 프로젝트를 고요하게 통제하는 로컬 볼트.',
                'A serene local vault for mastering complex events and timelines.',
                '複雑な予定とプロジェクトを静かに統制するローカルボールト。'
              )}
            </h1>

            <p className="text-sm text-[var(--text-secondary)] leading-[1.68] max-w-[46ch] break-keep">
              {lt(
                '아이디나 중앙 서버 가입 없이 모든 일정, 프로젝트, 체크리스트를 사용자의 기기 내부에만 보관합니다. AES-256-GCM 볼트 암호화와 생체 인증으로 보호하거나, 잠금 없이 즉시 둘러보실 수 있습니다.',
                'Store all events, projects, and checklists exclusively on your device without any account or central server. Protect them with AES-256-GCM encryption and biometrics, or browse unlocked right away.',
                'アカウント登録や中央サーバーなしで、すべての予定・プロジェクト・チェックリストを端末内のみに保管します。AES-256-GCM暗号化と生体認証で保護するか、ロックなしで即座にご覧いただけます。'
              )}
            </p>
          </div>

          {/* 데스크톱 좌측 하단 균형을 맞추는 절제된 3단 핵심 역량 요약 (모바일에서는 첫 화면 아래 자연 노출) */}
          <div
            className={`${
              showKeypadOnMobile ? 'grid' : 'hidden lg:grid'
            } grid-cols-1 sm:grid-cols-3 gap-4 pt-5 border-t border-[var(--border-subtle)]`}
          >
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

      {/* 모바일 온보딩 초기 뷰 전용: CTA 아래 보조 역량 요약 (모바일 4번) */}
      {!showKeypadOnMobile && (
        <section className="min-w-0 order-4 lg:hidden px-5 sm:px-10 pt-2 pb-6">
          <div className="border-t border-[var(--border-subtle)] pt-5 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            {workspacePillars.map((pillar) => (
              <div
                key={`m-${pillar.title}`}
                className="flex flex-col gap-0.5 pb-3 border-b border-[var(--border-subtle)] last:border-b-0 last:pb-0 sm:border-b-0 sm:pb-0"
              >
                <span className="text-xs font-semibold text-[var(--text-primary)] break-keep">
                  {pillar.title}
                </span>
                <span className="text-xs text-[var(--text-muted)] leading-relaxed break-keep">
                  {pillar.description}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 3. 핵심 볼트 모듈 (모바일: 온보딩 첫 화면 3번 / 잠금·키패드 확장 시 2번 | 데스크톱 우측 42% 수직 중앙 글래스 카드) */}
      <section
        className={`min-w-0 ${
          showKeypadOnMobile ? 'order-2' : 'order-3'
        } lg:order-none lg:col-start-2 lg:row-start-1 lg:row-span-3 lg:bg-[var(--bg-surface)] lg:border-l border-[var(--border-subtle)] flex flex-col items-center justify-center px-5 sm:px-10 py-3 sm:py-5 lg:py-8`}
      >
        <div className="w-full max-w-[392px]">
          {isResetConfirmOpen ? (
            /* 로컬 볼트 초기화 확인 패널 */
            <div className="relative rounded-2xl luxury-popover-surface border border-[var(--border-subtle)] p-6 luxury-glass-border shadow-[0_24px_56px_-14px_rgba(0,0,0,0.45)] space-y-5">
              <div className="space-y-2">
                <h2 className="text-base font-semibold text-[var(--text-primary)] tracking-tight break-keep">
                  {lt('로컬 암호화 볼트 초기화', 'Reset Local Encrypted Vault', 'ローカル暗号化ボールト初期化')}
                </h2>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed break-keep">
                  {lt(
                    '이 워크스페이스는 중앙 서버에 PIN이나 복구 키를 보관하지 않는 순수 로컬 AES-256-GCM 암호화 구조입니다. 초기화를 실행하면 현재 브라우저에 암호화되어 저장된 일정, 프로젝트 및 등록된 생체 인증 연결이 모두 영구 삭제됩니다.',
                    'This workspace uses pure local AES-256-GCM encryption with no server-stored PIN or recovery key. Resetting permanently deletes all encrypted events, projects, and enrolled biometric bindings in this browser.',
                    'このワークスペースは中央サーバーにPINや復旧キーを保管しない純粋なローカル AES-256-GCM 暗号化構造です。初期化を実行すると、このブラウザに暗号化保存された予定、プロジェクト、生体認証連携がすべて完全削除されます。'
                  )}
                </p>
              </div>

              <div className="flex items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsResetConfirmOpen(false)}
                  className="flex-1 h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150 cursor-pointer whitespace-nowrap"
                >
                  {lt('취소', 'Cancel', 'キャンセル')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsResetConfirmOpen(false);
                    setFailedAttempts(0);
                    setLockoutRemaining(0);
                    onFactoryResetVault();
                    showGateToast(
                      lt('로컬 볼트가 초기화되었습니다.', 'Local vault has been reset.', 'ローカルボールトを初期化しました。')
                    );
                  }}
                  className="flex-1 h-11 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-xs font-semibold text-white transition-colors duration-150 cursor-pointer whitespace-nowrap"
                >
                  {lt('영구 초기화 실행', 'Factory Reset Vault', '完全初期化を実行')}
                </button>
              </div>
            </div>
          ) : (
            <div className="luxury-glass-border luxury-popover-surface border border-[var(--border-subtle)] relative rounded-2xl backdrop-blur-xl p-5 sm:p-6 shadow-[0_24px_60px_-14px_rgba(0,0,0,0.45)] space-y-4 overflow-hidden">
              {/* 모바일 초기 뷰 전용: 한 화면 안에 들어오는 컴팩트 시작 선택지 */}
              {mode === 'onboarding' && !mobilePinExpanded && (
                <div className="lg:hidden space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Lock className="w-4 h-4 text-[var(--text-secondary)] shrink-0" strokeWidth={1.75} />
                      <h2 className="text-sm font-semibold text-[var(--text-primary)] tracking-tight">
                        {lt('로컬 워크스페이스 시작', 'Start Local Workspace', 'ローカルワークスペースを開始')}
                      </h2>
                    </div>
                    <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                      AES-256-GCM
                    </span>
                  </div>

                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed break-keep">
                    {lt(
                      'PIN 잠금으로 기기 데이터를 암호화하거나, 잠금 없이 바로 캘린더를 둘러볼 수 있습니다.',
                      'Encrypt your device data with a PIN lock, or browse the calendar right away without a lock.',
                      'PINロックでデバイスデータを暗号化するか、ロックなしですぐにカレンダーを閲覧できます。'
                    )}
                  </p>

                  {statusMessage && (
                    <p className="text-xs text-amber-500 leading-snug break-keep">
                      {statusMessage}
                    </p>
                  )}

                  <div className="space-y-2.5 pt-0.5">
                    <button
                      type="button"
                      disabled={isBusy || isBioVerifying}
                      onClick={handleBrowseWithoutLockClick}
                      className="w-full h-11 rounded-xl bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 disabled:opacity-50 text-sm font-semibold transition-opacity duration-150 cursor-pointer whitespace-nowrap"
                    >
                      {lt('잠금 없이 바로 시작', 'Start Without Lock', 'ロックなしですぐに開始')}
                    </button>

                    <button
                      type="button"
                      disabled={isBusy || isBioVerifying}
                      onClick={() => {
                        setStatusMessage(null);
                        setMobilePinExpanded(true);
                      }}
                      className="w-full h-11 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-hover)] hover:bg-[var(--bg-active)] text-sm font-medium text-[var(--text-primary)] flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer whitespace-nowrap"
                    >
                      <Lock className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" strokeWidth={1.75} />
                      <span>{lt('PIN 암호화 볼트 설정', 'Set Up PIN Encrypted Vault', 'PIN暗号化ボールトを設定')}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 데스크톱 전체 & 모바일(잠금 모드 또는 PIN 설정 확장 시) 키패드 영역 */}
              <div
                className={`${
                  mode === 'onboarding' && !mobilePinExpanded ? 'hidden lg:block' : 'block'
                } space-y-3.5`}
              >
                {/* 챔버 헤더 & 자릿수 선택 */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {mode === 'onboarding' && mobilePinExpanded && (
                        <button
                          type="button"
                          onClick={() => {
                            resetSetupFlow();
                            setMobilePinExpanded(false);
                          }}
                          aria-label={lt('이전 선택으로 돌아가기', 'Back to previous options', '前の選択に戻る')}
                          className="lg:hidden h-7 w-7 -ml-1 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer shrink-0"
                        >
                          <ArrowLeft className="w-4 h-4" />
                        </button>
                      )}
                      <Lock className="w-4 h-4 text-[var(--text-secondary)] shrink-0" strokeWidth={1.75} />
                      <h2 className="text-sm font-semibold text-[var(--text-primary)] tracking-tight truncate">
                        {mode === 'locked'
                          ? lt('볼트 잠금 해제', 'Unlock Vault', 'ボールトのロック解除')
                          : lt('AES-256-GCM 볼트 설정', 'AES-256-GCM Vault Setup', 'AES-256-GCM ボールト設定')}
                      </h2>
                    </div>

                    {mode === 'onboarding' ? (
                      <div
                        className="flex items-center gap-1 p-0.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] shrink-0"
                        role="group"
                        aria-label={lt('PIN 자릿수 선택', 'Select PIN length', 'PIN桁数を選択')}
                      >
                        {([4, 6] as const).map((len) => {
                          const active = pinLength === len;
                          return (
                            <button
                              key={len}
                              type="button"
                              onClick={() => resetSetupFlow(len)}
                              className={`px-2.5 py-1 rounded-md text-xs tabular-nums transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 ${
                                active
                                  ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-medium'
                                  : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                              }`}
                            >
                              {lt(`${len}자리`, `${len}-digit`, `${len}桁`)}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <span className="text-xs text-[var(--text-muted)] tabular-nums whitespace-nowrap shrink-0">
                        {canUseBiometricOnGate
                          ? lt(`${pinLength}자리 PIN · 생체 인증`, `${pinLength}-digit PIN · Biometrics`, `${pinLength}桁PIN・生体認証`)
                          : lt(`${pinLength}자리 PIN`, `${pinLength}-digit PIN`, `${pinLength}桁PIN`)}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 min-h-[20px]">
                    <p className="text-xs text-[var(--text-secondary)] break-keep">
                      {mode === 'locked' &&
                        (canUseBiometricOnGate
                          ? lt('생체 인증 또는 PIN 번호로 볼트를 잠금 해제해 주세요.', 'Unlock the vault with biometrics or your PIN.', '生体認証またはPIN番号でボールトのロックを解除してください。')
                          : lt('키보드 숫자키 또는 패드로 PIN을 입력해 주세요.', 'Enter your PIN using the keyboard or keypad.', 'キーボードの数字キーまたはパッドでPINを入力してください。'))}
                      {mode === 'onboarding' &&
                        setupStep === 'enter' &&
                        lt(
                          `새 ${pinLength}자리 숫자 PIN으로 로컬 데이터를 암호화합니다.`,
                          `Encrypt local data with a new ${pinLength}-digit numeric PIN.`,
                          `新しい${pinLength}桁の数字PINでローカルデータを暗号化します。`
                        )}
                      {mode === 'onboarding' &&
                        setupStep === 'confirm' &&
                        lt(
                          `확인을 위해 동일한 ${pinLength}자리 PIN을 다시 입력해 주세요.`,
                          `Re-enter the same ${pinLength}-digit PIN to confirm.`,
                          `確認のため同じ${pinLength}桁のPINを再入力してください。`
                        )}
                      {mode === 'onboarding' &&
                        setupStep === 'awaiting_consent' &&
                        lt(
                          'PIN 확인 완료 · 아래 면책 동의 체크 시 즉시 시작됩니다.',
                          'PIN confirmed · Check the disclaimer consent below to start immediately.',
                          'PIN確認完了 · 下の免責同意チェックで直ちに開始します。'
                        )}
                    </p>

                    {mode === 'onboarding' && setupStep !== 'enter' && (
                      <button
                        type="button"
                        onClick={() => resetSetupFlow()}
                        className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] underline underline-offset-4 transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {lt('다시 입력', 'Re-enter', '再入力')}
                      </button>
                    )}
                  </div>
                </div>

                {/* PIN 슬롯 디스플레이 */}
                <div
                  className={`relative h-12 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-strong)] shadow-[inset_0_1px_2px_rgba(0,0,0,0.25)] flex items-center justify-center gap-4 px-6 ${
                    isErrorShake ? 'vault-shake' : ''
                  }`}
                  aria-live="polite"
                >
                  {Array.from({ length: pinLength }).map((_, idx) => {
                    const filled = idx < activeDotCount;
                    return (
                      <span
                        key={idx}
                        className={`w-3 h-3 rounded-full transition-all duration-150 ${
                          filled
                            ? 'bg-[var(--text-primary)] scale-105'
                            : 'bg-transparent border border-[var(--border-strong)] scale-100'
                        }`}
                      />
                    );
                  })}
                </div>

                {/* 상태 및 오류 피드백 라인 */}
                <div className="min-h-[18px] text-center">
                  {lockoutRemaining > 0 ? (
                    <p className="text-xs text-amber-500 tabular-nums">
                      {lt(
                        `보안 대기 중 · ${lockoutRemaining}초 후 다시 시도할 수 있습니다.`,
                        `Security cooldown · Try again in ${lockoutRemaining}s.`,
                        `セキュリティ待機中 · ${lockoutRemaining}秒後に再試行できます。`
                      )}
                    </p>
                  ) : statusMessage ? (
                    <p className="text-xs text-amber-500 break-keep">{statusMessage}</p>
                  ) : (
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {canUseBiometricOnGate
                        ? lt('숫자 키보드 직접 입력 또는 Enter로 생체 인증 실행', 'Type digits on keyboard or press Enter for biometric unlock', '数字キー直接入力またはEnterで生体認証を実行')
                        : lt('숫자 키보드 직접 입력 지원 (0–9, Backspace)', 'Keyboard input supported (0–9, Backspace)', '数字キーボード直接入力対応 (0–9, Backspace)')}
                    </p>
                  )}
                </div>

                {/* 촉각 숫자 키패드 (모바일 최소 48px 터치 타겟, 데스크톱 44px) */}
                <div
                  className="grid grid-cols-3 gap-1.5"
                  role="group"
                  aria-label={lt('PIN 숫자 키패드', 'PIN numeric keypad', 'PIN数字キーパッド')}
                >
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
                    <button
                      key={num}
                      type="button"
                      disabled={isBusy || isBioVerifying || lockoutRemaining > 0}
                      onClick={() => handleAppendDigit(num)}
                      className="h-12 lg:h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-strong)] active:bg-[var(--bg-active)] text-[17px] font-medium text-[var(--text-primary)] disabled:opacity-35 transition-colors duration-150 tabular-nums cursor-pointer"
                    >
                      {num}
                    </button>
                  ))}

                  {canUseBiometricOnGate && digits.length === 0 ? (
                    <button
                      type="button"
                      disabled={isBusy || isBioVerifying || lockoutRemaining > 0}
                      onClick={handleBiometricUnlock}
                      aria-label={lt('생체 인증 실행', 'Run biometric unlock', '生体認証を実行')}
                      title={lt('Face ID · Touch ID · 지문 인증', 'Face ID · Touch ID · Fingerprint', 'Face ID · Touch ID · 指紋認証')}
                      className="h-12 lg:h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-strong)] active:bg-[var(--bg-active)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-35 transition-colors duration-150 cursor-pointer"
                    >
                      {isBioVerifying ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Fingerprint className="w-4 h-4" strokeWidth={1.75} />
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={
                        isBusy || isBioVerifying || lockoutRemaining > 0 || digits.length === 0
                      }
                      onClick={() => {
                        setDigits('');
                        setStatusMessage(null);
                      }}
                      className="h-12 lg:h-11 rounded-xl border border-transparent hover:border-[var(--border-subtle)] text-xs font-normal text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-25 transition-colors duration-150 cursor-pointer whitespace-nowrap"
                    >
                      {lt('지우기', 'Clear', 'クリア')}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isBusy || isBioVerifying || lockoutRemaining > 0}
                    onClick={() => handleAppendDigit('0')}
                    className="h-12 lg:h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-strong)] active:bg-[var(--bg-active)] text-[17px] font-medium text-[var(--text-primary)] disabled:opacity-35 transition-colors duration-150 tabular-nums cursor-pointer"
                  >
                    0
                  </button>

                  <button
                    type="button"
                    disabled={
                      isBusy ||
                      isBioVerifying ||
                      lockoutRemaining > 0 ||
                      (digits.length === 0 && setupStep !== 'awaiting_consent')
                    }
                    onClick={handleBackspace}
                    aria-label={lt('한 자리 지우기', 'Delete one digit', '1桁削除')}
                    className="h-12 lg:h-11 rounded-xl border border-transparent hover:border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] active:bg-[var(--bg-active)] disabled:opacity-25 transition-colors duration-150 cursor-pointer"
                  >
                    <Delete className="w-4 h-4" strokeWidth={1.7} />
                  </button>
                </div>

                {/* 잠금 상태 생체 인증 원클릭 버튼 */}
                {canUseBiometricOnGate && (
                  <button
                    type="button"
                    disabled={isBusy || isBioVerifying || lockoutRemaining > 0}
                    onClick={handleBiometricUnlock}
                    className="w-full h-11 lg:h-10 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-hover)] hover:bg-[var(--bg-active)] disabled:opacity-40 flex items-center justify-center gap-2 text-sm font-medium text-[var(--text-primary)] transition-colors duration-150 cursor-pointer whitespace-nowrap"
                  >
                    {isBioVerifying ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[var(--text-secondary)] shrink-0" />
                    ) : (
                      <Fingerprint className="w-4 h-4 text-[var(--text-primary)] shrink-0" strokeWidth={1.75} />
                    )}
                    <span>{lt('생체 인증으로 빠른 잠금 해제', 'Quick Unlock with Biometrics', '生体認証でクイックロック解除')}</span>
                  </button>
                )}
              </div>

              {/* 컴팩트 면책 동의 (모바일·데스크톱 공용 1~2줄 압축 레이아웃) */}
              {mode === 'onboarding' || !initialHasConsented ? (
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
                        onChange={(e) => handleToggleConsent(e.target.checked)}
                        className="peer sr-only"
                      />
                      <span className="w-4 h-4 rounded border border-[var(--border-strong)] bg-[var(--bg-canvas)] peer-checked:bg-[var(--text-primary)] peer-checked:border-[var(--text-primary)] peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-400 transition-colors duration-150 flex items-center justify-center">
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
                <div className="flex items-center justify-between gap-2 px-1 pt-0.5 text-xs text-[var(--text-muted)]">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                    <span>{lt('AI API 보안·과금 면책 동의됨', 'AI API Security & Billing Disclaimer Accepted', 'AI APIセキュリティ・課金免責同意済み')}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => openLegalDrawer('disclaimer')}
                    className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline underline-offset-4 transition-colors duration-150 cursor-pointer whitespace-nowrap"
                  >
                    {lt('조항 보기', 'View Terms', '条項を見る')}
                  </button>
                </div>
              )}

              {/* 데스크톱 & 모바일 키패드 확장 상태의 보조 액션: 잠금 없이 둘러 보기 / PIN 초기화 */}
              {mode === 'onboarding' ? (
                <div
                  className={`${
                    !mobilePinExpanded ? 'hidden lg:block' : 'block'
                  } space-y-2.5 pt-0.5`}
                >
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
                    onClick={handleBrowseWithoutLockClick}
                    className="w-full h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150 cursor-pointer whitespace-nowrap"
                  >
                    {lt('잠금 없이 둘러 보기', 'Browse Without Lock', 'ロックなしで閲覧')}
                  </button>
                </div>
              ) : (
                <div className="pt-0.5 text-center">
                  <button
                    type="button"
                    onClick={() => setIsResetConfirmOpen(true)}
                    className="text-xs text-[var(--text-muted)] hover:text-[var(--text-secondary)] underline-offset-4 hover:underline transition-colors duration-150 cursor-pointer whitespace-nowrap"
                  >
                    {lt('PIN을 잊으셨나요? 로컬 볼트 초기화', 'Forgot PIN? Reset Local Vault', 'PINをお忘れですか？ローカルボールトを初期化')}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 4. 하단 제작자 서명(Colophon) · 법적 고지 · 바로가기 리스트 박스 (모바일 최하단 5번 / 데스크톱 좌측 하단) */}
      <footer className="min-w-0 order-5 lg:order-none lg:col-start-1 lg:row-start-3 px-5 sm:px-10 lg:px-14 xl:px-20 pb-8 pt-2 lg:pb-8 lg:pt-2 text-xs text-[var(--text-muted)]">
        <div className="pt-5 sm:pt-4 border-t border-[var(--border-subtle)] space-y-4 sm:space-y-3">
          {/* 제작자 서명 */}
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

          {/* 법적 고지 및 바로가기 */}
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

            {/* 바로가기 리스트 박스 (고구마 유니버스 · 관련 사이트) */}
            <div
              ref={siteMenuRef}
              className="grid grid-cols-2 gap-2 w-full sm:w-auto sm:flex sm:items-center shrink-0"
            >
              {/* 고구마 유니버스 */}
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

              {/* 관련 사이트 */}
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
                    className="luxury-popover-surface absolute bottom-full mb-2 right-0 min-w-[240px] max-w-[calc(100vw-2.5rem)] max-h-[60vh] overflow-y-auto py-1.5 rounded-xl border border-[var(--border-subtle)] shadow-[0_14px_32px_rgba(0,0,0,0.4)] backdrop-blur-xl z-30"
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

      {/* 법적 고지 및 제작 노트 슬라이드오버 시트 */}
      <React.Suspense fallback={null}>
        <LegalAndColophonDrawer
          isOpen={drawerState.isOpen}
          initialTab={drawerState.tab}
          onClose={() => setDrawerState((prev) => ({ ...prev, isOpen: false }))}
          onCopySuccess={showGateToast}
        />
      </React.Suspense>

      {/* 게이트 내부 토스트 알림 */}
      {inlineToast && (
        <div className="fixed bottom-6 right-6 z-[90] bg-[var(--bg-elevated)] text-[var(--text-primary)] text-xs px-4 py-2.5 rounded-xl border border-[var(--border-strong)] shadow-2xl">
          {inlineToast}
        </div>
      )}
    </div>
  );
};
