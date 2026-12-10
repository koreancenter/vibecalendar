import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  EyeOff,
  GitMerge,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  Server,
  Trash2,
  X,
} from 'lucide-react';
import {
  CalendarCategory,
  CalendarSyncMode,
  ConnectedCalendarAccount,
  ProjectItem,
  SubscribedExternalCalendar,
  SyncConflictItem,
  SyncConflictPolicy,
  VaultExternalSyncState,
} from '../../types';
import { CALENDAR_CATEGORIES, getLocalizedCategory } from '../../constants/categories';
import { HelpTooltip } from '../common/HelpTooltip';
import { useLocaleText } from '../../i18n/useLocaleText';

interface ExternalSyncHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  isVaultEncrypted: boolean;
  projects: ProjectItem[];
  syncState: VaultExternalSyncState;
  googleConfigured: boolean;
  hasGoogleSessionToken: boolean;
  microsoftStatus: {
    configured: boolean;
    callbackUrl: string;
  };
  isSyncing: boolean;
  syncingAccountId: string | null;
  hasCalDavPasswordInMemory: (accountId: string) => boolean;
  onConnectGoogle: () => Promise<void>;
  onConnectMicrosoft: () => Promise<void>;
  onConnectCalDav: (input: {
    serverUrl: string;
    username: string;
    appPassword: string;
    displayName?: string;
  }) => Promise<void>;
  onDisconnectAccount: (accountId: string, removeSyncedLocalEvents: boolean) => void;
  onUpdateCalendar: (
    accountId: string,
    calendarId: string,
    patch: Partial<
      Pick<
        SubscribedExternalCalendar,
        | 'enabled'
        | 'syncMode'
        | 'maskLabel'
        | 'boundProjectId'
        | 'pushLocalProjectEvents'
        | 'defaultCategory'
        | 'conflictPolicy'
      >
    >
  ) => void;
  onSetSessionCalDavPassword: (accountId: string, password: string) => void;
  onSyncAll: () => Promise<void>;
  onSyncAccount: (accountId: string) => Promise<void>;
  onResolveConflict: (conflictId: string, resolution: 'keep_local' | 'accept_remote') => void;
}

export const ExternalSyncHubModal: React.FC<ExternalSyncHubModalProps> = ({
  isOpen,
  onClose,
  isVaultEncrypted,
  projects,
  syncState,
  googleConfigured,
  hasGoogleSessionToken,
  microsoftStatus,
  isSyncing,
  syncingAccountId,
  hasCalDavPasswordInMemory,
  onConnectGoogle,
  onConnectMicrosoft,
  onConnectCalDav,
  onDisconnectAccount,
  onUpdateCalendar,
  onSetSessionCalDavPassword,
  onSyncAll,
  onSyncAccount,
  onResolveConflict,
}) => {
  const { t, lt } = useLocaleText();
  const [activeTab, setActiveTab] = useState<'accounts' | 'caldav' | 'conflicts'>('accounts');
  const [isConnectingGoogle, setIsConnectingGoogle] = useState(false);
  const [isConnectingMs, setIsConnectingMs] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [copiedCallback, setCopiedCallback] = useState(false);

  // CalDAV form state
  const [caldavPreset, setCaldavPreset] = useState<string>('icloud');
  const [caldavServerUrl, setCaldavServerUrl] = useState('https://caldav.icloud.com');
  const [caldavUsername, setCaldavUsername] = useState('');
  const [caldavPassword, setCaldavPassword] = useState('');
  const [caldavLabel, setCaldavLabel] = useState('');
  const [isDiscoveringCalDav, setIsDiscoveringCalDav] = useState(false);

  // Per-account session password prompt state (when browse mode cleared memory)
  const [reauthPasswords, setReauthPasswords] = useState<Record<string, string>>({});
  const [disconnectConfirmId, setDisconnectConfirmId] = useState<string | null>(null);

  const caldavPresets = useMemo(
    () =>
      [
        { id: 'icloud', label: 'Apple iCloud', url: 'https://caldav.icloud.com' },
        { id: 'fastmail', label: 'Fastmail', url: 'https://caldav.fastmail.com' },
        { id: 'nextcloud', label: 'Nextcloud', url: 'https://cloud.example.com/remote.php/dav' },
        { id: 'custom', label: lt('직접 입력', 'Custom URL', '直接入力'), url: '' },
      ] as const,
    [lt]
  );

  if (!isOpen) return null;

  const handleGoogleClick = async () => {
    setConnectError(null);
    setIsConnectingGoogle(true);
    try {
      await onConnectGoogle();
    } catch (err) {
      setConnectError(
        err instanceof Error
          ? err.message
          : lt('Google 연결 중 오류가 발생했습니다.', 'Failed to connect Google account.', 'Googleアカウント接続中にエラーが発生しました。')
      );
    } finally {
      setIsConnectingGoogle(false);
    }
  };

  const handleMicrosoftClick = async () => {
    setConnectError(null);
    setIsConnectingMs(true);
    try {
      await onConnectMicrosoft();
    } catch (err) {
      setConnectError(
        err instanceof Error
          ? err.message
          : lt('Microsoft 연결 중 오류가 발생했습니다.', 'Failed to connect Microsoft account.', 'Microsoftアカウント接続中にエラーが発生しました。')
      );
    } finally {
      setIsConnectingMs(false);
    }
  };

  const handleCalDavSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!caldavServerUrl.trim() || !caldavUsername.trim() || !caldavPassword) {
      setConnectError(
        lt(
          'CalDAV 서버 주소, 계정 아이디, 앱 전용 비밀번호를 모두 입력해 주세요.',
          'Please enter CalDAV server URL, username, and app-specific password.',
          'CalDAVサーバーURL、ユーザー名、アプリ用パスワードをすべて入力してください。'
        )
      );
      return;
    }
    setConnectError(null);
    setIsDiscoveringCalDav(true);
    try {
      await onConnectCalDav({
        serverUrl: caldavServerUrl,
        username: caldavUsername,
        appPassword: caldavPassword,
        displayName: caldavLabel,
      });
      setCaldavPassword('');
      setCaldavUsername('');
      setCaldavLabel('');
      setActiveTab('accounts');
    } catch (err) {
      setConnectError(
        err instanceof Error
          ? err.message
          : lt('CalDAV 서버 검색에 실패했습니다.', 'CalDAV server discovery failed.', 'CalDAVサーバーの検出に失敗しました。')
      );
    } finally {
      setIsDiscoveringCalDav(false);
    }
  };

  const handleCopyCallbackUrl = async () => {
    try {
      await navigator.clipboard.writeText(microsoftStatus.callbackUrl);
      setCopiedCallback(true);
      setTimeout(() => setCopiedCallback(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/75 backdrop-blur-xs px-3 sm:px-6 py-6"
      role="dialog"
      aria-modal="true"
      aria-label={lt('외부 클라우드 및 CalDAV 동기화 허브', 'External Cloud & CalDAV Sync Hub', '外部クラウド・CalDAV同期ハブ')}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="luxury-glass-border luxury-popover-surface w-full max-w-3xl h-[470px] max-h-[88dvh] flex flex-col rounded-2xl backdrop-blur-xl border border-[var(--border-subtle)] shadow-[0_28px_72px_-16px_rgba(0,0,0,0.45)] text-[var(--text-primary)] overflow-hidden select-none"
      >
        {/* Top Header */}
        <div className="px-5 sm:px-6 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-sm sm:text-base font-semibold text-[var(--text-primary)] tracking-tight truncate">
              {lt('외부 캘린더 및 CalDAV 하이브리드 동기화', 'External Calendar & CalDAV Hybrid Sync', '外部カレンダー・CalDAV ハイブリッド同期')}
            </h2>
            <HelpTooltip
              title={lt('외부 캘린더 및 CalDAV 하이브리드 동기화', 'External Calendar & CalDAV Hybrid Sync', '外部カレンダー・CalDAV ハイブリッド同期')}
              content={
                <div className="space-y-1">
                  <p>
                    {isVaultEncrypted
                      ? lt(
                          'AES-256-GCM 암호화 볼트 브릿지 활성: 암호화 키로 보호되는 볼트에 안전하게 브릿징됩니다.',
                          'AES-256-GCM Vault Bridge Active: credentials are securely stored inside your encrypted vault.',
                          'AES-256-GCM 暗号化ボールトブリッジ有効: 暗号化キーで保護されたボールトに安全に保存されます。'
                        )
                      : lt(
                          '일반 세션 모드: 외부 캘린더 자격증명 및 토큰은 브라우저 메모리에만 격리 보관됩니다.',
                          'Standard Session Mode: external calendar credentials and tokens are isolated strictly in browser memory.',
                          '通常セッションモード: 外部カレンダーの認証情報やトークンはブラウザメモリ内にのみ隔離保持されます。'
                        )}
                  </p>
                  <p className="text-[var(--text-secondary)]">
                    {lt(`현재 연결 계정 ${syncState.accounts.length}개`, `${syncState.accounts.length} connected account(s)`, `接続中アカウント ${syncState.accounts.length}件`)}
                    {syncState.conflicts.length > 0
                      ? lt(` · 동기화 충돌 ${syncState.conflicts.length}건`, ` · ${syncState.conflicts.length} conflict(s)`, ` · 同期競合 ${syncState.conflicts.length}件`)
                      : ''}
                  </p>
                </div>
              }
              align="left"
              placement="bottom"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {syncState.accounts.length > 0 && (
              <button
                type="button"
                disabled={isSyncing}
                onClick={() => void onSyncAll()}
                className="h-8 px-3.5 rounded-lg bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 disabled:opacity-50 text-xs font-semibold inline-flex items-center gap-1.5 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>
                  {isSyncing
                    ? lt('동기화 중...', 'Syncing...', '同期中...')
                    : lt('전체 동기화', 'Sync All', 'すべて同期')}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={lt('닫기', 'Close', '閉じる')}
              className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Segmented Bar */}
        <div className="px-5 sm:px-6 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/40 flex items-center gap-4 shrink-0">
          <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setActiveTab('accounts')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'accounts'
                  ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {lt(
                `연결 계정 및 동기화 정책 (${syncState.accounts.length})`,
                `Connected Accounts & Policies (${syncState.accounts.length})`,
                `接続アカウント・同期ポリシー (${syncState.accounts.length})`
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('caldav')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'caldav'
                  ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {lt('표준 CalDAV 서버 추가', 'Add CalDAV Server', '標準 CalDAV サーバー追加')}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('conflicts')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'conflicts'
                  ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                  : syncState.conflicts.length > 0
                  ? 'text-amber-500 hover:opacity-90'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {lt(
                `3-Way 충돌 검토 (${syncState.conflicts.length})`,
                `3-Way Conflicts (${syncState.conflicts.length})`,
                `3-Way 競合確認 (${syncState.conflicts.length})`
              )}
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5">
          {connectError && (
            <div className="px-4 py-3 rounded-lg border border-amber-500/30 bg-amber-500/10 flex items-start justify-between gap-3 text-xs text-amber-600 dark:text-amber-200 select-text">
              <div className="flex items-start gap-2 leading-relaxed">
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <span>{connectError}</span>
              </div>
              <button
                type="button"
                onClick={() => setConnectError(null)}
                className="text-amber-500 hover:opacity-80 shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {activeTab === 'accounts' && (
            <>
              {/* OAuth 2.0 Quick Connect Panel */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs px-0.5">
                  <h3 className="font-semibold text-[var(--text-primary)]">
                    {lt('클라우드 캘린더 빠른 연동', 'Quick Cloud Calendar Connect', 'クラウドカレンダー クイック連携')}
                  </h3>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {lt(
                      '최초 연결 시 읽기 전용 마스킹 모드로 안전하게 연동됩니다',
                      'Connects safely in read-only privacy masking mode by default',
                      '初回接続時は読み取り専用マスキングモードで安全に連携されます'
                    )}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  {/* 1. Official Sign in with Google Card */}
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 flex flex-col justify-between h-full gap-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-semibold text-[var(--text-primary)] truncate">Google Calendar</span>
                        <HelpTooltip
                          title={lt('Google Calendar 연동', 'Google Calendar Sync', 'Google カレンダー連携')}
                          content={lt(
                            '구독 중인 Google 캘린더 목록을 조회하고 증분 syncToken 동기화를 통해 개인정보 보호 마스킹 또는 양방향 동기화를 수행합니다.',
                            'Lists subscribed Google calendars and performs incremental syncToken synchronization with privacy masking or bidirectional sync.',
                            '登録中のGoogleカレンダー一覧を取得し、増分 syncToken 同期によりプライバシーマスキングまたは双方向同期を行います。'
                          )}
                          align="left"
                          placement="bottom"
                        />
                      </div>
                      <span className="text-[11px] text-[var(--text-muted)] shrink-0">
                        {hasGoogleSessionToken
                          ? lt('토큰 활성', 'Token Active', 'トークン有効')
                          : googleConfigured
                          ? lt('OAuth 2.0 준비됨', 'OAuth 2.0 Ready', 'OAuth 2.0 準備完了')
                          : lt('환경변수 필요', 'Env Var Req.', '環境変数必須')}
                      </span>
                    </div>

                    <div className="space-y-1.5 pt-0.5">
                      <button
                        type="button"
                        disabled={isConnectingGoogle}
                        onClick={() => void handleGoogleClick()}
                        className="w-full h-9 px-3 rounded-lg bg-white hover:bg-neutral-100 text-neutral-900 border border-neutral-300 text-xs font-semibold inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 shadow-xs"
                      >
                        {isConnectingGoogle ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-neutral-700" />
                        ) : (
                          <svg
                            version="1.1"
                            xmlns="http://www.w3.org/2000/svg"
                            viewBox="0 0 48 48"
                            className="w-4 h-4 shrink-0 block"
                          >
                            <path
                              fill="#EA4335"
                              d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                            />
                            <path
                              fill="#4285F4"
                              d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                            />
                            <path
                              fill="#FBBC05"
                              d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                            />
                            <path
                              fill="#34A853"
                              d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                            />
                          </svg>
                        )}
                        <span>Sign in with Google</span>
                      </button>

                      <div className="h-5 flex items-center text-[11px] text-[var(--text-muted)] font-mono truncate select-text">
                        {!googleConfigured ? (
                          <span className="truncate">
                            {lt('VITE_GOOGLE_CLIENT_ID 필요', 'Needs VITE_GOOGLE_CLIENT_ID', 'VITE_GOOGLE_CLIENT_ID が必要')}
                          </span>
                        ) : hasGoogleSessionToken ? (
                          <span className="text-emerald-500 flex items-center gap-1">
                            <Check className="w-3 h-3 shrink-0" />
                            <span>{lt('세션 토큰 활성', 'Session Token Active', 'セッショントークン有効')}</span>
                          </span>
                        ) : (
                          <span className="truncate">
                            {lt('OAuth 2.0 연동 준비됨', 'Ready for OAuth 2.0', 'OAuth 2.0 連携準備完了')}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 2. Microsoft Graph API OAuth 2.0 + PKCE Card */}
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 flex flex-col justify-between h-full gap-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-semibold text-[var(--text-primary)] whitespace-nowrap">Microsoft 365</span>
                        <HelpTooltip
                          title={lt('Microsoft 365 · Outlook 연동', 'Microsoft 365 · Outlook Sync', 'Microsoft 365 · Outlook 連携')}
                          content={lt(
                            'Microsoft Graph deltaLink 증분 동기화 및 Windows 타임존 자동 변환을 지원하여 Outlook 일정을 안전하게 동기화합니다.',
                            'Supports Microsoft Graph deltaLink incremental sync and automatic Windows time zone mapping for Outlook calendars.',
                            'Microsoft Graph deltaLink 増分同期とWindowsタイムゾーン自動変換に対応し、Outlook予定を安全に同期します。'
                          )}
                          align="left"
                          placement="bottom"
                        />
                      </div>
                      <span className="text-[11px] text-[var(--text-muted)] shrink-0">
                        {microsoftStatus.configured
                          ? lt('PKCE 활성', 'PKCE Ready', 'PKCE 有効')
                          : lt('환경변수 필요', 'Env Var Req.', '環境変数必須')}
                      </span>
                    </div>

                    <div className="space-y-1.5 pt-0.5">
                      <button
                        type="button"
                        disabled={isConnectingMs}
                        onClick={() => void handleMicrosoftClick()}
                        className="w-full h-9 px-3 rounded-lg bg-[var(--bg-hover)] hover:bg-[var(--bg-active)] border border-[var(--border-strong)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
                      >
                        {isConnectingMs ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Globe className="w-3.5 h-3.5 text-sky-400" />
                        )}
                        <span>{lt('Microsoft 계정 연결', 'Connect Microsoft Account', 'Microsoft アカウント連携')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleCopyCallbackUrl()}
                        title={microsoftStatus.callbackUrl}
                        className="w-full h-5 flex items-center justify-between gap-1.5 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] font-mono truncate cursor-pointer"
                      >
                        <span className="truncate">Callback: {microsoftStatus.callbackUrl}</span>
                        {copiedCallback ? (
                          <Check className="w-3 h-3 text-emerald-500 shrink-0" />
                        ) : (
                          <Copy className="w-3 h-3 shrink-0" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* 3. Standard CalDAV RFC 4791 Card */}
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 flex flex-col justify-between h-full gap-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-semibold text-[var(--text-primary)] truncate">
                          {lt('표준 CalDAV (RFC 4791)', 'Standard CalDAV (RFC 4791)', '標準 CalDAV (RFC 4791)')}
                        </span>
                        <HelpTooltip
                          title={lt('표준 CalDAV (RFC 4791) 연동', 'Standard CalDAV (RFC 4791) Sync', '標準 CalDAV (RFC 4791) 連携')}
                          content={lt(
                            'Apple iCloud, Fastmail, Nextcloud, Synology 등 RFC 4791 규격을 준수하는 표준 CalDAV 서버와 양방향 연동합니다.',
                            'Bidirectional sync with RFC 4791 compliant CalDAV servers such as Apple iCloud, Fastmail, Nextcloud, and Synology.',
                            'Apple iCloud、Fastmail、Nextcloud、Synology など RFC 4791 準拠の標準 CalDAV サーバーと双方向連携します。'
                          )}
                          align="left"
                          placement="bottom"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => setActiveTab('caldav')}
                        className="w-full h-9 px-3 rounded-lg bg-[var(--bg-hover)] hover:bg-[var(--bg-active)] border border-[var(--border-strong)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Server className="w-3.5 h-3.5 text-indigo-400" />
                        <span>{lt('CalDAV 서버 설정 열기', 'Open CalDAV Setup', 'CalDAV サーバー設定を開く')}</span>
                      </button>

                      <div className="h-5 flex items-center text-[11px] text-[var(--text-muted)] font-mono truncate">
                        <span className="truncate">
                          {lt('RFC 4791 표준 · 앱 비밀번호 지원', 'RFC 4791 · App Password Supported', 'RFC 4791 標準 · アプリパスワード対応')}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Connected Accounts & Per-Calendar Sync Mode Configuration */}
              {syncState.accounts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 px-4 py-3 text-center">
                  <p className="text-xs text-[var(--text-muted)]">
                    {lt(
                      '아직 연결된 계정이 없습니다. 상단 서비스 버튼을 통해 캘린더를 연동해 보세요.',
                      'No connected accounts yet. Choose a provider above to connect your calendars.',
                      'まだ接続されたアカウントがありません。上のサービスボタンからカレンダーを連携してください。'
                    )}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {syncState.accounts.map((acc) => {
                    const isThisSyncing =
                      isSyncing && (syncingAccountId === 'all' || syncingAccountId === acc.id);
                    const needsCalDavSessionPw =
                      acc.provider === 'caldav' &&
                      !acc.caldavConfig?.appPassword &&
                      !hasCalDavPasswordInMemory(acc.id);

                    return (
                      <div
                        key={acc.id}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/75 overflow-hidden"
                      >
                        {/* Account Row Header */}
                        <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-xs">
                              <span className="font-semibold text-[var(--text-primary)] truncate">
                                {acc.displayName}
                              </span>
                              <span aria-hidden="true" className="text-[var(--text-muted)]">
                                ·
                              </span>
                              <span className="text-[var(--text-muted)] uppercase text-[11px]">
                                {acc.provider}
                              </span>
                              <span aria-hidden="true" className="text-[var(--text-muted)]">
                                ·
                              </span>
                              <span
                                className={`text-[11px] ${
                                  acc.status === 'connected' && !needsCalDavSessionPw
                                    ? 'text-emerald-500'
                                    : 'text-amber-500'
                                }`}
                              >
                                {needsCalDavSessionPw
                                  ? lt('세션 비밀번호 입력 필요', 'Session Password Needed', 'セッションパスワード入力が必要')
                                  : acc.status === 'connected'
                                  ? lt('정상 연결됨', 'Connected', '正常接続')
                                  : acc.status === 'reauth_required'
                                  ? lt('재인증 필요', 'Reauth Required', '再認証が必要')
                                  : lt('동기화 오류', 'Sync Error', '同期エラー')}
                              </span>
                            </div>
                            {acc.errorMessage && (
                              <p className="text-[11px] text-amber-500 mt-1 select-text">
                                {acc.errorMessage}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {acc.provider === 'google' && !hasGoogleSessionToken && (
                              <button
                                type="button"
                                onClick={() => void handleGoogleClick()}
                                className="h-7 px-2.5 rounded-md bg-[var(--bg-hover)] hover:bg-[var(--bg-active)] text-[11px] font-medium text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
                              >
                                {lt('Google 토큰 갱신', 'Refresh Google Token', 'Googleトークン更新')}
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={isSyncing}
                              onClick={() => void onSyncAccount(acc.id)}
                              className="h-7 px-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                            >
                              <RefreshCw
                                className={`w-3 h-3 ${isThisSyncing ? 'animate-spin' : ''}`}
                              />
                              <span>{lt('동기화', 'Sync', '同期')}</span>
                            </button>

                            {disconnectConfirmId === acc.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDisconnectAccount(acc.id, true);
                                    setDisconnectConfirmId(null);
                                  }}
                                  className="h-7 px-2 rounded-md bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/30 text-[11px] text-rose-400 cursor-pointer whitespace-nowrap"
                                >
                                  {lt('일정까지 정리', 'Delete Events', '予定も削除')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDisconnectAccount(acc.id, false);
                                    setDisconnectConfirmId(null);
                                  }}
                                  className="h-7 px-2 rounded-md bg-[var(--bg-hover)] hover:bg-[var(--bg-active)] text-[11px] text-[var(--text-secondary)] cursor-pointer whitespace-nowrap"
                                >
                                  {lt('사본 남기고 해제', 'Keep Copies', 'コピーを残して解除')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDisconnectConfirmId(null)}
                                  className="h-7 px-1.5 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                                >
                                  {lt('취소', 'Cancel', 'キャンセル')}
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setDisconnectConfirmId(acc.id)}
                                aria-label={lt('계정 연결 해제', 'Disconnect account', 'アカウント連携を解除')}
                                className="h-8 w-8 sm:h-7 sm:w-7 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Ephemeral CalDAV Password Re-entry Banner in Unencrypted Browse Mode */}
                        {needsCalDavSessionPw && (
                          <div className="px-5 py-3 border-b border-[var(--border-subtle)] bg-amber-500/10 flex flex-wrap items-center justify-between gap-3">
                            <span className="text-xs text-amber-600 dark:text-amber-200 flex items-center gap-1.5">
                              <KeyRound className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {lt(
                                  '일반 모드에서는 CalDAV 앱 비밀번호를 평문 저장하지 않습니다. 현재 세션용 비밀번호를 입력해 주세요.',
                                  'Standard mode never saves CalDAV passwords in plaintext. Enter your app password for this session.',
                                  '通常モードではCalDAVアプリパスワードを平文保存しません。現在のセッション用パスワードを入力してください。'
                                )}
                              </span>
                            </span>
                            <div className="flex items-center gap-2">
                              <input
                                type="password"
                                placeholder={lt('앱 전용 비밀번호', 'App-specific password', 'アプリ用パスワード')}
                                value={reauthPasswords[acc.id] || ''}
                                onChange={(e) =>
                                  setReauthPasswords((p) => ({ ...p, [acc.id]: e.target.value }))
                                }
                                className="h-7 px-2.5 rounded-md bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-xs text-[var(--text-primary)] outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const pw = reauthPasswords[acc.id];
                                  if (pw) {
                                    onSetSessionCalDavPassword(acc.id, pw);
                                    setReauthPasswords((p) => ({ ...p, [acc.id]: '' }));
                                  }
                                }}
                                className="h-7 px-3 rounded-md bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 text-xs font-semibold cursor-pointer whitespace-nowrap"
                              >
                                {lt('세션 적용', 'Apply Session', 'セッション適用')}
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Subscribed Calendars Table */}
                        <div className="divide-y divide-[var(--border-subtle)]">
                          {acc.calendars.map((cal) => {
                            const isMasked = cal.syncMode === 'read_only_masking';
                            return (
                              <div key={cal.id} className="px-5 py-3.5 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                  <label className="flex items-center gap-2.5 cursor-pointer min-w-0">
                                    <input
                                      type="checkbox"
                                      checked={cal.enabled}
                                      onChange={(e) =>
                                        onUpdateCalendar(acc.id, cal.id, {
                                          enabled: e.target.checked,
                                        })
                                      }
                                      className="accent-[var(--text-primary)] w-3.5 h-3.5 cursor-pointer shrink-0"
                                    />
                                    <span
                                      aria-hidden="true"
                                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                                      style={{ backgroundColor: cal.color }}
                                    />
                                    <span className="text-xs font-medium text-[var(--text-primary)] truncate">
                                      {cal.name}
                                    </span>
                                    {cal.readOnlyRemote && (
                                      <span className="text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                                        · {lt('원격 읽기 전용', 'Remote Read-Only', 'リモート読み取り専用')}
                                      </span>
                                    )}
                                  </label>

                                  {/* Sync Mode Segmented Switch */}
                                  <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] shrink-0">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onUpdateCalendar(acc.id, cal.id, {
                                          syncMode: 'read_only_masking',
                                        })
                                      }
                                      className={`h-6 px-2.5 rounded-md text-[11px] inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                                        isMasked
                                          ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-medium'
                                          : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                                      }`}
                                    >
                                      <EyeOff className="w-3 h-3 shrink-0" />
                                      <span>{lt('읽기 전용 마스킹', 'Read-Only Masking', '読み取り専用マスキング')}</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={Boolean(cal.readOnlyRemote)}
                                      onClick={() =>
                                        onUpdateCalendar(acc.id, cal.id, {
                                          syncMode: 'bidirectional_hybrid',
                                        })
                                      }
                                      title={
                                        cal.readOnlyRemote
                                          ? lt(
                                              '원격 캘린더에 쓰기 권한이 없어 양방향 동기화를 켤 수 없습니다',
                                              'Remote calendar is read-only; bidirectional sync unavailable',
                                              'リモートカレンダーに書き込み権限がないため双方向同期を有効にできません'
                                            )
                                          : lt('양방향 하이브리드 동기화', 'Bidirectional Hybrid Sync', '双方向ハイブリッド同期')
                                      }
                                      className={`h-6 px-2.5 rounded-md text-[11px] inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-35 disabled:cursor-not-allowed ${
                                        !isMasked
                                          ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-medium'
                                          : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                                      }`}
                                    >
                                      <GitMerge className="w-3 h-3 shrink-0" />
                                      <span>{lt('양방향 하이브리드', 'Bidirectional Hybrid', '双方向ハイブリッド')}</span>
                                    </button>
                                  </div>
                                </div>

                                {cal.enabled && (
                                  <div className="pl-6 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                                    {isMasked ? (
                                      <div className="sm:col-span-2">
                                        <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                                          {lt(
                                            '개인정보 보호 마스킹 표시명 (원본 제목·장소·메모 비노출)',
                                            'Privacy Mask Label (hides original title, location, notes)',
                                            'プライバシーマスキング表示名 (元のタイトル・場所・メモ非表示)'
                                          )}
                                        </label>
                                        <input
                                          type="text"
                                          value={cal.maskLabel}
                                          onChange={(e) =>
                                            onUpdateCalendar(acc.id, cal.id, {
                                              maskLabel: e.target.value,
                                            })
                                          }
                                          placeholder={lt(
                                            `외부 일정 (${cal.name})`,
                                            `External Event (${cal.name})`,
                                            `外部予定 (${cal.name})`
                                          )}
                                          className="w-full h-8 px-2.5 rounded-md bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
                                        />
                                      </div>
                                    ) : (
                                      <>
                                        <div>
                                          <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                                            {lt('연결 로컬 프로젝트', 'Bound Local Project', '連携ローカルプロジェクト')}
                                          </label>
                                          <select
                                            value={cal.boundProjectId || ''}
                                            onChange={(e) =>
                                              onUpdateCalendar(acc.id, cal.id, {
                                                boundProjectId: e.target.value || undefined,
                                              })
                                            }
                                            className="w-full h-8 px-2 rounded-md bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
                                          >
                                            <option value="" className="bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                                              {lt('프로젝트 지정 안 함', 'No Project Bound', 'プロジェクト未指定')}
                                            </option>
                                            {projects.map((p) => (
                                              <option key={p.id} value={p.id} className="bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                                                {p.name}
                                              </option>
                                            ))}
                                          </select>
                                        </div>

                                        <div>
                                          <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                                            {lt('동시 수정 충돌 정책', 'Conflict Policy', '競合解決ポリシー')}
                                          </label>
                                          <select
                                            value={cal.conflictPolicy}
                                            onChange={(e) =>
                                              onUpdateCalendar(acc.id, cal.id, {
                                                conflictPolicy: e.target
                                                  .value as SyncConflictPolicy,
                                              })
                                            }
                                            className="w-full h-8 px-2 rounded-md bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
                                          >
                                            <option value="manual_review" className="bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                                              {lt('수동 비교 검토', 'Manual Review', '手動比較確認')}
                                            </option>
                                            <option value="prefer_local" className="bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                                              {lt('로컬 볼트 우선', 'Prefer Local Vault', 'ローカルボールト優先')}
                                            </option>
                                            <option value="prefer_remote" className="bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                                              {lt('원격 클라우드 우선', 'Prefer Remote Cloud', 'リモートクラウド優先')}
                                            </option>
                                          </select>
                                        </div>
                                      </>
                                    )}

                                    <div>
                                      <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                                        {lt('기본 분류', 'Default Category', 'デフォルトカテゴリ')}
                                      </label>
                                      <select
                                        value={cal.defaultCategory}
                                        onChange={(e) =>
                                          onUpdateCalendar(acc.id, cal.id, {
                                            defaultCategory: e.target.value as CalendarCategory,
                                          })
                                        }
                                        className="w-full h-8 px-2 rounded-md bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
                                      >
                                        {CALENDAR_CATEGORIES.map((cat) => (
                                          <option key={cat} value={cat} className="bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                                            {getLocalizedCategory(cat, t)}
                                          </option>
                                        ))}
                                      </select>
                                    </div>

                                    {!isMasked && cal.boundProjectId && (
                                      <label className="sm:col-span-3 flex items-center gap-2 text-[11px] text-[var(--text-secondary)] cursor-pointer pt-0.5">
                                        <input
                                          type="checkbox"
                                          checked={cal.pushLocalProjectEvents}
                                          onChange={(e) =>
                                            onUpdateCalendar(acc.id, cal.id, {
                                              pushLocalProjectEvents: e.target.checked,
                                            })
                                          }
                                          className="accent-[var(--text-primary)] w-3.5 h-3.5 cursor-pointer"
                                        />
                                        <span>
                                          {lt(
                                            `이 프로젝트에 새로 작성한 로컬 일정도 승인 후 원격 캘린더(${cal.name})로 함께 내보내기`,
                                            `Also push new local events in this project to remote calendar (${cal.name}) after confirmation`,
                                            `このプロジェクトに新規作成したローカル予定も承認後リモートカレンダー (${cal.name}) へエクスポート`
                                          )}
                                        </span>
                                      </label>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {activeTab === 'caldav' && (
            <form
              onSubmit={(e) => void handleCalDavSubmit(e)}
              className="space-y-3.5 pt-1"
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {lt('표준 CalDAV 계정 연결 (RFC 4791)', 'Connect Standard CalDAV Account (RFC 4791)', '標準 CalDAV アカウント接続 (RFC 4791)')}
                </h3>
                <span className="text-[11px] text-[var(--text-muted)]">
                  {lt('앱 전용 비밀번호(App Password) 지원', 'App-specific password supported', 'アプリ用パスワード対応')}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {caldavPresets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setCaldavPreset(preset.id);
                      if (preset.url) setCaldavServerUrl(preset.url);
                    }}
                    className={`h-7 px-2.5 rounded-md text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                      caldavPreset === preset.id
                        ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)] font-semibold'
                        : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                    {lt('CalDAV 서버 URL (HTTPS 필수)', 'CalDAV Server URL (HTTPS Required)', 'CalDAV サーバーURL (HTTPS必須)')}
                  </label>
                  <input
                    type="url"
                    required
                    value={caldavServerUrl}
                    onChange={(e) => setCaldavServerUrl(e.target.value)}
                    placeholder="https://caldav.icloud.com"
                    className="w-full h-8 px-3 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] font-mono outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                    {lt('계정 아이디 또는 이메일', 'Account Username or Email', 'アカウントIDまたはメール')}
                  </label>
                  <input
                    type="text"
                    required
                    value={caldavUsername}
                    onChange={(e) => setCaldavUsername(e.target.value)}
                    placeholder="user@icloud.com"
                    className="w-full h-8 px-3 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                    {lt('앱 전용 비밀번호 (App Password)', 'App-Specific Password', 'アプリ用パスワード')}
                  </label>
                  <input
                    type="password"
                    required
                    value={caldavPassword}
                    onChange={(e) => setCaldavPassword(e.target.value)}
                    placeholder="xxxx-xxxx-xxxx-xxxx"
                    className="w-full h-8 px-3 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
                  />
                </div>

                <div className="sm:col-span-2 flex items-center gap-3 pt-1">
                  <label className="text-xs text-[var(--text-secondary)] font-medium whitespace-nowrap shrink-0">
                    {lt('표시 설정', 'Label', '表示名')} <span className="text-[var(--text-muted)] font-normal">({lt('선택', 'Optional', '任意')})</span>
                  </label>
                  <input
                    type="text"
                    value={caldavLabel}
                    onChange={(e) => setCaldavLabel(e.target.value)}
                    placeholder={lt(
                      '예: 개인 iCloud 캘린더 (미입력 시 서버 주소로 자동 지정)',
                      'e.g., Personal iCloud Calendar (defaults to server host)',
                      '例: 個人 iCloud カレンダー (未入力時はサーバー名を使用)'
                    )}
                    className="flex-1 h-8 px-3 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('accounts')}
                  className="h-8 px-3.5 rounded-lg border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
                >
                  {lt('취소', 'Cancel', 'キャンセル')}
                </button>
                <button
                  type="submit"
                  disabled={isDiscoveringCalDav}
                  className="h-8 px-4 rounded-lg bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 disabled:opacity-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  {isDiscoveringCalDav ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>{lt('PROPFIND 검색 중...', 'Discovering via PROPFIND...', 'PROPFIND 検索中...')}</span>
                    </>
                  ) : (
                    <span>{lt('CalDAV 컬렉션 검색 및 연결', 'Discover & Connect CalDAV', 'CalDAV コレクション検出・接続')}</span>
                  )}
                </button>
              </div>
            </form>
          )}

          {activeTab === 'conflicts' && (
            <div>
              {syncState.conflicts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 px-6 py-8 text-center space-y-2">
                  <GitMerge className="w-5 h-5 text-[var(--text-muted)] mx-auto" />
                  <p className="text-xs sm:text-sm font-medium text-[var(--text-primary)]">
                    {lt('검토가 필요한 양방향 동기화 충돌이 없습니다', 'No bidirectional sync conflicts to review', '確認が必要な双方向同期の競合はありません')}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)] max-w-md mx-auto leading-relaxed">
                    {lt(
                      '로컬 볼트와 외부 클라우드에서 동일한 일정을 동시에 수정한 경우에만 이곳에 충돌 해결 카드가 표시됩니다.',
                      'Conflict resolution cards appear here only when the same event was edited in both your local vault and the remote cloud.',
                      'ローカルボールトと外部クラウドの両方で同じ予定が同時に編集された場合にのみ、ここに競合解決カードが表示されます。'
                    )}
                  </p>
                </div>
              ) : (
                syncState.conflicts.map((conflict: SyncConflictItem) => (
                  <div
                    key={conflict.id}
                    className="rounded-xl border border-amber-500/30 bg-[var(--bg-elevated)]/85 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                      <span>
                        {conflict.provider.toUpperCase()} · {conflict.calendarName}
                      </span>
                      <span className="font-mono tabular-nums text-[11px]">
                        {lt('감지 시각', 'Detected', '検出時刻')} {conflict.detectedAt.slice(0, 16).replace('T', ' ')}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 space-y-1.5">
                        <div className="text-[11px] font-medium text-sky-400">
                          {lt('로컬 암호화 볼트 버전', 'Local Encrypted Vault Version', 'ローカル暗号化ボールト版')}
                        </div>
                        <div className="text-xs font-semibold text-[var(--text-primary)]">
                          {conflict.localSnapshot.title}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                          {conflict.localSnapshot.date}{' '}
                          {conflict.localSnapshot.isAllDay
                            ? lt('종일', 'All Day', '終日')
                            : `${conflict.localSnapshot.startTime}–${conflict.localSnapshot.endTime}`}
                        </div>
                        {conflict.localSnapshot.location && (
                          <div className="text-[11px] text-[var(--text-muted)] truncate">
                            {conflict.localSnapshot.location}
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => onResolveConflict(conflict.id, 'keep_local')}
                          className="mt-2 h-7 px-3 rounded-md bg-[var(--bg-hover)] hover:bg-[var(--bg-active)] text-[11px] font-medium text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
                        >
                          {lt('로컬 버전 유지 (다음 동기화 시 원격 덮어쓰기)', 'Keep Local (Overwrite Remote Next Sync)', 'ローカル版を維持 (次回同期で上書き)')}
                        </button>
                      </div>

                      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 space-y-1.5">
                        <div className="text-[11px] font-medium text-emerald-500">
                          {lt('원격 클라우드 버전', 'Remote Cloud Version', 'リモートクラウド版')}
                        </div>
                        <div className="text-xs font-semibold text-[var(--text-primary)]">
                          {conflict.remoteSnapshot.title}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                          {conflict.remoteSnapshot.date}{' '}
                          {conflict.remoteSnapshot.isAllDay
                            ? lt('종일', 'All Day', '終日')
                            : `${conflict.remoteSnapshot.startTime}–${conflict.remoteSnapshot.endTime}`}
                        </div>
                        {conflict.remoteSnapshot.location && (
                          <div className="text-[11px] text-[var(--text-muted)] truncate">
                            {conflict.remoteSnapshot.location}
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => onResolveConflict(conflict.id, 'accept_remote')}
                          className="mt-2 h-7 px-3 rounded-md bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                        >
                          {lt('원격 버전 수용', 'Accept Remote Version', 'リモート版を採用')}
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
