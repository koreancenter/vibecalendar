import React, { useEffect, useMemo, useState } from 'react';
import { Bell, Check, Clock, Loader2, Plus, Send, Shield, Trash2, X } from 'lucide-react';
import { NotificationEnginePreferences } from '../../types';
import {
  formatLeadMinutesLabel,
  getLocalizedLeadTimePresetOptions,
  MAX_CUSTOM_LEAD_MINUTES,
  MAX_LEAD_TIMES_PER_ITEM,
  ScheduledAlertRecord,
  summarizeLeadMinutesList,
} from '../../shared/notificationSchema';
import { NotificationPlatformCapabilities } from '../../services/notifications/pushClient';
import { HelpTooltip } from '../common/HelpTooltip';
import { useLocaleText } from '../../i18n/useLocaleText';

interface NotificationSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  isVaultEncrypted: boolean;
  prefs: NotificationEnginePreferences;
  notificationPermission: NotificationPermission | 'unsupported';
  capabilities: NotificationPlatformCapabilities;
  upcomingAlerts: ScheduledAlertRecord[];
  isWebPushSubscribed: boolean;
  isPushBusy: boolean;
  pendingOfflineSyncCount: number;
  onUpdatePrefs: (
    patch:
      | Partial<NotificationEnginePreferences>
      | ((prev: NotificationEnginePreferences) => NotificationEnginePreferences)
  ) => Promise<void>;
  onToggleDefaultLeadMinute: (minute: number) => Promise<void>;
  onAddCustomDefaultLeadMinute: (minute: number) => Promise<boolean>;
  onRequestPermission: () => Promise<NotificationPermission | 'unsupported'>;
  onEnableWebPush: () => Promise<boolean>;
  onDisableWebPush: () => Promise<void>;
  onSendTestAlert: () => Promise<'web-push' | 'sw-local' | 'dom-fallback'>;
  onSnoozeAlert: (alert: ScheduledAlertRecord, delayMinutes?: number) => Promise<void>;
  onDismissAlert: (triggerId: string) => Promise<void>;
  onSelectScheduledEvent?: (eventId: string, eventDate: string) => void;
  showToast: (msg: string) => void;
}

function formatTriggerStamp(epochMs: number): string {
  const dt = new Date(epochMs);
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  const hh = String(dt.getHours()).padStart(2, '0');
  const mi = String(dt.getMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${mi}`;
}

export const NotificationSettingsModal: React.FC<NotificationSettingsModalProps> = ({
  isOpen,
  onClose,
  isVaultEncrypted,
  prefs,
  notificationPermission,
  capabilities,
  upcomingAlerts,
  isWebPushSubscribed,
  isPushBusy,
  pendingOfflineSyncCount,
  onUpdatePrefs,
  onToggleDefaultLeadMinute,
  onAddCustomDefaultLeadMinute,
  onRequestPermission,
  onEnableWebPush,
  onDisableWebPush,
  onSendTestAlert,
  onSnoozeAlert,
  onDismissAlert,
  onSelectScheduledEvent,
  showToast,
}) => {
  const { lang, lt } = useLocaleText();
  const [customMinuteInput, setCustomMinuteInput] = useState('');
  const [customInputError, setCustomInputError] = useState<string | null>(null);
  const [pushError, setPushError] = useState<string | null>(null);
  const [isTestingAlert, setIsTestingAlert] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const localizedLeadPresetOptions = useMemo(
    () => getLocalizedLeadTimePresetOptions(lang),
    [lang]
  );

  const allDayHourOptions: Array<{ value: number | null; label: string }> = useMemo(
    () => [
      { value: null, label: lt('꺼짐', 'Off', 'オフ') },
      { value: 8, label: '08:00' },
      { value: 9, label: '09:00' },
      { value: 10, label: '10:00' },
    ],
    [lt]
  );

  const formatRelativeCountdown = (triggerAtMs: number): string => {
    const diffMs = triggerAtMs - nowMs;
    if (diffMs <= 0) return lt('곧 발송', 'Sending soon', 'まもなく送信');
    const totalMins = Math.ceil(diffMs / 60_000);
    if (totalMins < 60) {
      return lt(`${totalMins}분 후`, `in ${totalMins}m`, `${totalMins}分後`);
    }
    const hours = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    if (hours < 24) {
      return mins > 0
        ? lt(`${hours}시간 ${mins}분 후`, `in ${hours}h ${mins}m`, `${hours}時間${mins}分後`)
        : lt(`${hours}시간 후`, `in ${hours}h`, `${hours}時間後`);
    }
    const days = Math.floor(hours / 24);
    const remHours = hours % 24;
    return remHours > 0
      ? lt(`${days}일 ${remHours}시간 후`, `in ${days}d ${remHours}h`, `${days}日${remHours}時間後`)
      : lt(`${days}일 후`, `in ${days}d`, `${days}日後`);
  };

  useEffect(() => {
    if (!isOpen) {
      setCustomInputError(null);
      setPushError(null);
      return;
    }

    setNowMs(Date.now());
    const tickId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 15_000);

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);

    return () => {
      window.clearInterval(tickId);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen, onClose]);

  const presetMinuteSet = useMemo(
    () => new Set(localizedLeadPresetOptions.map((opt) => opt.minutes)),
    [localizedLeadPresetOptions]
  );

  const customSelectedMinutes = useMemo(
    () => prefs.defaultLeadMinutes.filter((m) => !presetMinuteSet.has(m)),
    [prefs.defaultLeadMinutes, presetMinuteSet]
  );

  if (!isOpen) return null;

  const permissionText =
    notificationPermission === 'granted'
      ? lt('브라우저 권한 허용됨', 'Permission Granted', 'ブラウザ通知が許可されています')
      : notificationPermission === 'denied'
      ? lt('브라우저 권한 차단됨', 'Permission Blocked', 'ブラウザ通知がブロックされています')
      : notificationPermission === 'default'
      ? lt('브라우저 권한 요청 대기', 'Permission Pending', '許可リクエスト待機中')
      : lt('알림 API 미지원 환경', 'Notification API Unsupported', '通知API非対応環境');

  const activeWebPush = Boolean(prefs.webPushEnabled && isWebPushSubscribed);

  const handleToggleMasterSwitch = async () => {
    const nextEnabled = !prefs.enabled;
    await onUpdatePrefs({ enabled: nextEnabled });
    const summary = summarizeLeadMinutesList(prefs.defaultLeadMinutes, lang);
    showToast(
      nextEnabled
        ? lt(
            `일정 알림 엔진이 활성화되었습니다 (${summary}).`,
            `Notification engine enabled (${summary}).`,
            `予定通知エンジンを有効にしました (${summary})。`
          )
        : lt(
            '일정 알림 엔진이 일시 중지되었습니다.',
            'Notification engine paused.',
            '予定通知エンジンを一時停止しました。'
          )
    );
  };

  const handleAddCustomMinute = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customMinuteInput.trim();
    if (!trimmed) return;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > MAX_CUSTOM_LEAD_MINUTES) {
      setCustomInputError(
        lt(
          `0분부터 ${MAX_CUSTOM_LEAD_MINUTES.toLocaleString()}분(7일) 사이 숫자를 입력해 주세요.`,
          `Enter a number between 0 and ${MAX_CUSTOM_LEAD_MINUTES.toLocaleString()} minutes (7 days).`,
          `0〜${MAX_CUSTOM_LEAD_MINUTES.toLocaleString()}分（7日）の数字を入力してください。`
        )
      );
      return;
    }
    const rounded = Math.round(parsed);
    if (
      !prefs.defaultLeadMinutes.includes(rounded) &&
      prefs.defaultLeadMinutes.length >= MAX_LEAD_TIMES_PER_ITEM
    ) {
      setCustomInputError(
        lt(
          `기본 리드타임은 최대 ${MAX_LEAD_TIMES_PER_ITEM}개까지 조합할 수 있습니다.`,
          `You can combine up to ${MAX_LEAD_TIMES_PER_ITEM} default lead times.`,
          `デフォルトの通知タイミングは最大${MAX_LEAD_TIMES_PER_ITEM}個まで設定できます。`
        )
      );
      return;
    }

    const ok = await onAddCustomDefaultLeadMinute(rounded);
    if (ok) {
      setCustomMinuteInput('');
      setCustomInputError(null);
      const label = formatLeadMinutesLabel(rounded, true, lang);
      showToast(
        lt(
          `기본 리드타임에 '${label}' 알림이 추가되었습니다.`,
          `Added '${label}' to default lead times.`,
          `デフォルト通知に「${label}」を追加しました。`
        )
      );
    }
  };

  const handleToggleWebPush = async () => {
    if (isPushBusy) return;
    setPushError(null);

    if (activeWebPush) {
      await onDisableWebPush();
      showToast(
        lt(
          '앱 종료 상태 Web Push 구독이 해제되었습니다.',
          'Background Web Push unsubscribed.',
          'バックグラウンドWeb Pushの購読を解除しました。'
        )
      );
      return;
    }

    try {
      await onEnableWebPush();
      showToast(
        lt(
          '제로 지식 VAPID Web Push가 활성화되었습니다. 브라우저가 닫혀 있어도 정밀 알림이 동작합니다.',
          'Zero-knowledge VAPID Web Push enabled. Alerts will arrive even when the browser is closed.',
          'ゼロ知識VAPID Web Pushが有効になりました。ブラウザを閉じていても正確に通知されます。'
        )
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : lt(
              'Web Push 구독 중 오류가 발생했습니다. 독립 브라우저 탭 또는 설치된 PWA에서 다시 시도해 주세요.',
              'Failed to subscribe to Web Push. Retry in a standalone browser tab or installed PWA.',
              'Web Pushの購読に失敗しました。ブラウザの独立タブまたはインストール済みPWAで再試行してください。'
            );
      setPushError(msg);
    }
  };

  const handleRunTestAlert = async () => {
    if (isTestingAlert) return;
    setIsTestingAlert(true);
    setPushError(null);
    try {
      const channel = await onSendTestAlert();
      if (channel === 'web-push') {
        showToast(
          lt(
            '3초 후 VAPID Web Push 경로로 백그라운드 알림이 발송됩니다. 창을 최소화해 확인해 보세요.',
            'Background alert will be sent via VAPID Web Push in 3s. Minimize the window to test.',
            '3秒後にVAPID Web Push経由でバックグラウンド通知が送信されます。'
          )
        );
      } else if (channel === 'sw-local') {
        showToast(
          lt(
            '3초 후 PWA Service Worker 백그라운드 타이머로 로컬 알림이 발송됩니다.',
            'Local alert will fire via PWA Service Worker in 3s.',
            '3秒後にPWA Service Worker経由でローカル通知が送信されます。'
          )
        );
      } else {
        showToast(
          lt(
            '3초 후 브라우저 로컬 알림으로 테스트 알림이 표시됩니다.',
            'Test alert will appear via local browser notification in 3s.',
            '3秒後にブラウザのローカル通知としてテスト通知が表示されます。'
          )
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : lt(
              '테스트 알림 예약 중 오류가 발생했습니다.',
              'Failed to schedule test notification.',
              'テスト通知の予約中にエラーが発生しました。'
            );
      setPushError(msg);
    } finally {
      setIsTestingAlert(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[72] flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 select-none"
      role="dialog"
      aria-modal="true"
      aria-label={lt('고급 알림 및 백그라운드 동기화 설정', 'Advanced Notifications & Background Sync', '高度な通知とバックグラウンド同期設定')}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="luxury-glass-border luxury-popover-surface relative w-full max-w-2xl h-[580px] max-h-[90dvh] rounded-2xl border border-[var(--border-subtle)] backdrop-blur-xl shadow-[0_28px_72px_-16px_rgba(0,0,0,0.45)] flex flex-col overflow-hidden text-[var(--text-primary)]"
      >
        {/* 상단 헤더 */}
        <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Bell className="w-4 h-4 text-[var(--text-secondary)] shrink-0" strokeWidth={1.75} />
            <h2 className="text-sm font-semibold text-[var(--text-primary)] tracking-tight truncate">
              {lt('고급 알림 및 백그라운드 동기화 엔진', 'Advanced Notifications & Sync Engine', '高度な通知・バックグラウンド同期エンジン')}
            </h2>
            <HelpTooltip
              title={lt('고급 알림 및 백그라운드 동기화 엔진', 'Advanced Notifications & Sync Engine', '高度な通知・同期エンジン')}
              content={
                <div className="space-y-1">
                  <p>
                    {prefs.enabled
                      ? `${lt('알림 활성:', 'Alerts active:', '通知有効:')} ${summarizeLeadMinutesList(prefs.defaultLeadMinutes, lang)}`
                      : lt('현재 알림이 비활성화되어 있습니다.', 'Notifications are currently disabled.', '現在、通知は無効になっています。')}
                  </p>
                  <p className="text-[var(--text-secondary)]">
                    {lt('권한 상태:', 'Permission:', '権限状態:')} {permissionText} ·{' '}
                    {lt(`예약 대기 ${upcomingAlerts.length}건`, `${upcomingAlerts.length} scheduled`, `待機中 ${upcomingAlerts.length}件`)}
                  </p>
                </div>
              }
              align="left"
              placement="bottom"
            />
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={lt('닫기', 'Close', '閉じる')}
            className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 본문 스크롤 영역 */}
        <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-subtle)]">
          {/* 01. 마스터 알림 스위치 및 시스템 권한 */}
          <section className="px-6 py-5 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-1.5 min-w-0">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {lt('01. 로컬 알림 엔진 및 브라우저 권한', '01. Local Alert Engine & Browser Permission', '01. ローカル通知エンジンとブラウザ権限')}
                </h3>
                <HelpTooltip
                  title={lt('로컬 알림 스케줄러', 'Local Alert Scheduler', 'ローカル通知スケジューラー')}
                  content={lt(
                    '반복 일정과 글로벌 시차(DST 일광절약시간제 포함)를 자동 보정하여 향후 14일간의 정밀 알림 스케줄을 기기 내 IndexedDB에 유지합니다.',
                    'Automatically adjusts recurring schedules and global time zones (including DST) to keep an accurate 14-day alert schedule in device IndexedDB.',
                    '繰り返し予定や時差（DSTを含む）を自動補正し、今後14日間の精密な通知スケジュールをデバイス内のIndexedDBに保持します。'
                  )}
                  align="left"
                  placement="bottom"
                />
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={prefs.enabled}
                aria-label={lt('일정 알림 엔진 활성화', 'Enable event notification engine', '予定通知エンジンを有効化')}
                onClick={() => void handleToggleMasterSwitch()}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--border-strong)] ${
                  prefs.enabled
                    ? 'bg-[var(--text-primary)] border-[var(--text-primary)]'
                    : 'bg-[var(--bg-hover)] border-[var(--border-strong)] hover:opacity-90'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full transition-transform duration-150 ${
                    prefs.enabled
                      ? 'translate-x-[22px] bg-[var(--bg-canvas)]'
                      : 'translate-x-[3px] bg-[var(--text-muted)]'
                  }`}
                />
              </button>
            </div>

            {notificationPermission !== 'granted' && (
              <div className="pt-1 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="text-amber-300/90 leading-snug">
                  {notificationPermission === 'denied'
                    ? lt(
                        '브라우저 주소창 좌측의 사이트 권한 설정에서 알림(Notifications) 차단을 해제해 주세요.',
                        'Please unblock Notifications in your browser site settings to receive alerts.',
                        'ブラウザのアドレスバー横のサイト設定から通知のブロックを解除してください。'
                      )
                    : notificationPermission === 'unsupported'
                    ? lt(
                        '현재 환경에서는 시스템 알림 API가 제한되어 인앱 토스트 알림으로 대체 동작합니다.',
                        'System Notification API is unavailable here; in-app toast alerts will be used instead.',
                        'この環境ではシステム通知APIが利用できないため、アプリ内トースト通知で代替されます。'
                      )
                    : lt(
                        '운영체제 네이티브 배너로 알림을 받으려면 브라우저 알림 권한 허용이 필요합니다.',
                        'Allow browser notifications to receive native OS alert banners.',
                        'OSネイティブ通知を受け取るには、ブラウザ通知権限の許可が必要です。'
                      )}
                </span>

                {notificationPermission === 'default' && (
                  <button
                    type="button"
                    onClick={() => {
                      void onRequestPermission().then((perm) => {
                        if (perm === 'granted') {
                          showToast(
                            lt(
                              '브라우저 시스템 알림 권한이 허용되었습니다.',
                              'Browser notification permission granted.',
                              'ブラウザ通知権限が許可されました。'
                            )
                          );
                        }
                      });
                    }}
                    className="h-8 px-3.5 rounded-lg bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 text-xs font-semibold transition-opacity cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {lt('알림 권한 허용', 'Allow Notifications', '通知を許可')}
                  </button>
                )}
              </div>
            )}
          </section>

          {/* 02. 기본 리드타임 다중 조합 및 종일 일정 브리핑 */}
          <section className="px-6 py-5 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                {lt('02. 기본 리드타임 조합 및 종일 브리핑', '02. Default Lead Times & All-Day Briefing', '02. デフォルト通知タイミングと終日ブリーフィング')}
              </h3>
              <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                {lt(
                  `최대 ${MAX_LEAD_TIMES_PER_ITEM}개 동시 선택 · 개별 일정에서 덮어쓰기 가능`,
                  `Up to ${MAX_LEAD_TIMES_PER_ITEM} reminders · Per-event override available`,
                  `最大${MAX_LEAD_TIMES_PER_ITEM}件まで複数選択可能 · 個別予定で上書き可`
                )}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {localizedLeadPresetOptions.map((opt) => {
                const selected = prefs.defaultLeadMinutes.includes(opt.minutes);
                return (
                  <button
                    key={opt.minutes}
                    type="button"
                    onClick={() => void onToggleDefaultLeadMinute(opt.minutes)}
                    className={`h-8 px-3 rounded-lg border text-xs tabular-nums inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--border-strong)] ${
                      selected
                        ? 'bg-[var(--bg-active)] border-[var(--border-strong)] text-[var(--text-primary)] font-medium'
                        : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    {selected && <Check className="w-3 h-3 text-[var(--text-primary)] shrink-0" />}
                    <span>{opt.shortLabel}</span>
                  </button>
                );
              })}

              {customSelectedMinutes.map((min) => (
                <button
                  key={min}
                  type="button"
                  onClick={() => void onToggleDefaultLeadMinute(min)}
                  title={lt('클릭하여 기본 리드타임에서 제거', 'Click to remove from default lead times', 'クリックしてデフォルト通知から削除')}
                  className="h-8 px-3 rounded-lg border bg-[var(--bg-active)] border-[var(--border-strong)] text-[var(--text-primary)] text-xs font-medium tabular-nums inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap hover:bg-[var(--bg-hover)]"
                >
                  <Check className="w-3 h-3 text-[var(--text-primary)] shrink-0" />
                  <span>{formatLeadMinutesLabel(min, true, lang)}</span>
                  <X className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
                </button>
              ))}
            </div>

            <form onSubmit={(e) => void handleAddCustomMinute(e)} className="flex flex-wrap items-center gap-2">
              <div className="relative flex items-center">
                <input
                  type="number"
                  min={0}
                  max={MAX_CUSTOM_LEAD_MINUTES}
                  step={1}
                  value={customMinuteInput}
                  onChange={(e) => {
                    setCustomMinuteInput(e.target.value);
                    setCustomInputError(null);
                  }}
                  placeholder={lt('직접 입력 (예: 25, 45, 90)', 'Custom mins (e.g., 25, 45, 90)', '直接入力 (例: 25, 45, 90)')}
                  className="h-8 w-52 pl-3 pr-14 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] tabular-nums outline-none"
                />
                <span className="absolute right-3 text-[11px] text-[var(--text-muted)] pointer-events-none">
                  {lt('분 전', 'm before', '分前')}
                </span>
              </div>
              <button
                type="submit"
                className="h-8 px-3.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-hover)] hover:bg-[var(--bg-active)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{lt('리드타임 추가', 'Add Lead Time', 'タイミング追加')}</span>
              </button>
              <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                {lt('0분(정각) ~ 10,080분(7일 전)', '0m (on time) – 10,080m (7d before)', '0分(定刻) 〜 10,080分(7日前)')}
              </span>
            </form>

            {customInputError && (
              <p className="text-xs text-amber-500">{customInputError}</p>
            )}

            {/* 종일 일정 브리핑 시각 선택 */}
            <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {lt('종일 일정 당일 브리핑 시각', 'All-Day Event Briefing Time', '終日予定の当日ブリーフィング時刻')}
                </span>
                <HelpTooltip
                  title={lt('종일 일정 아침 브리핑', 'Morning Briefing for All-Day Events', '終日予定の朝ブリーフィング')}
                  content={lt(
                    "시각이 지정되지 않은 종일(All-Day) 행사가 있는 날, 아침 알림을 발송할 기준 시각입니다. '꺼짐' 선택 시 종일 일정은 알림에서 제외됩니다.",
                    "Reference morning time to trigger reminders on days with All-Day events. Selecting 'Off' disables reminders for all-day events.",
                    "時刻指定のない終日予定がある日に朝の通知を送る基準時刻です。「オフ」を選択すると終日予定は通知されません。"
                  )}
                  align="left"
                  placement="top"
                />
              </div>

              <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                {allDayHourOptions.map((opt) => {
                  const active = prefs.allDayNotifyHour === opt.value;
                  return (
                    <button
                      key={String(opt.value)}
                      type="button"
                      onClick={() => void onUpdatePrefs({ allDayNotifyHour: opt.value })}
                      className={`h-7 px-3 rounded-md text-xs tabular-nums transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-medium'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 03. 백그라운드 푸시(앱 종료 상태 동작) · Background Sync · 볼트 마스킹 */}
          <section className="px-6 py-5 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                {lt('03. 앱 종료 백그라운드 푸시 및 오프라인 동기화', '03. Background Push & Offline Sync', '03. バックグラウンドプッシュ・オフライン同期')}
              </h3>
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                <span>
                  SW{' '}
                  {capabilities.serviceWorker
                    ? lt('지원', 'Ready', '対応')
                    : lt('제한', 'Limited', '制限')}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Push{' '}
                  {capabilities.pushManager
                    ? lt('지원', 'Ready', '対応')
                    : lt('제한', 'Limited', '制限')}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  BG Sync{' '}
                  {capabilities.backgroundSync
                    ? lt('지원', 'Ready', '対応')
                    : lt('폴백', 'Fallback', 'フォールバック')}
                </span>
                {capabilities.osTimestampTrigger && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{lt('OS Trigger 활성', 'OS Trigger Active', 'OSトリガー有効')}</span>
                  </>
                )}
              </div>
            </div>

            {/* 3-A. 제로 지식 VAPID Web Push */}
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-xs font-medium text-[var(--text-primary)]">
                  {lt('앱 · 브라우저 종료 상태 알림 유지 (VAPID Web Push)', 'Deliver Alerts Even When Closed (VAPID Web Push)', 'アプリ・ブラウザ終了時の通知維持 (VAPID Web Push)')}
                </span>
                <HelpTooltip
                  title={lt('제로 지식(Zero-Knowledge) VAPID 푸시', 'Zero-Knowledge VAPID Push', 'ゼロ知識 (Zero-Knowledge) VAPIDプッシュ')}
                  content={lt(
                    '서버에는 일정 제목이나 장소 없이 익명 트리거 ID와 시각(Epoch)만 보관됩니다. 푸시 수신 시 기기 내 Service Worker가 로컬 볼트/IndexedDB에서 일정 원본을 복원하여 안전하게 표시합니다.',
                    'The server stores only anonymous trigger IDs and epoch timestamps—never event titles or locations. When a push arrives, your device Service Worker restores the event details locally from IndexedDB.',
                    'サーバーには予定タイトルや場所を含めず、匿名トリガーIDと時刻(Epoch)のみを保存します。プッシュ受信時、端末内のService WorkerがローカルIndexedDBから予定を安全に復元表示します。'
                  )}
                  align="left"
                  placement="top"
                />
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={activeWebPush}
                aria-label={lt('앱 종료 상태 Web Push 활성화', 'Enable background Web Push', 'バックグラウンド Web Push を有効化')}
                disabled={isPushBusy}
                onClick={() => void handleToggleWebPush()}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-150 cursor-pointer disabled:opacity-50 ${
                  activeWebPush
                    ? 'bg-[var(--text-primary)] border-[var(--text-primary)]'
                    : 'bg-[var(--bg-hover)] border-[var(--border-strong)] hover:opacity-90'
                }`}
              >
                {isPushBusy ? (
                  <Loader2
                    className={`w-3.5 h-3.5 mx-auto animate-spin ${
                      activeWebPush ? 'text-[var(--bg-canvas)]' : 'text-[var(--text-secondary)]'
                    }`}
                  />
                ) : (
                  <span
                    className={`inline-block h-4 w-4 rounded-full transition-transform duration-150 ${
                      activeWebPush
                        ? 'translate-x-[22px] bg-[var(--bg-canvas)]'
                        : 'translate-x-[3px] bg-[var(--text-muted)]'
                    }`}
                  />
                )}
              </button>
            </div>

            {/* 3-B. Background Sync & Periodic Sync */}
            <div className="flex items-center justify-between gap-4 pt-1">
              <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                <span className="text-xs font-medium text-[var(--text-primary)]">
                  {lt('Service Worker 백그라운드 동기화 (Background Sync)', 'Service Worker Background Sync', 'Service Worker バックグラウンド同期')}
                </span>
                {pendingOfflineSyncCount > 0 && (
                  <span className="text-[11px] font-mono text-amber-500 tabular-nums">
                    · {lt(`오프라인 대기 ${pendingOfflineSyncCount}건`, `${pendingOfflineSyncCount} queued offline`, `オフライン待機 ${pendingOfflineSyncCount}件`)}
                  </span>
                )}
                <HelpTooltip
                  title={lt('오프라인 대기열 & 백그라운드 스케줄 스윕', 'Offline Outbox & Background Schedule Sweep', 'オフライン待機キュー・バックグラウンド同期')}
                  content={lt(
                    '오프라인 상태에서 보류된 외부 캘린더 동기화 작업을 큐에 적재하고 네트워크 복구 즉시 자동 실행하며, 주기적으로 백그라운드 알림 대기열을 점검합니다.',
                    'Queues external calendar sync tasks while offline, executes them as soon as connectivity returns, and periodically reconciles background alert queues.',
                    'オフライン中に保留された外部カレンダー同期タスクをキューに保存し、回線復旧時に自動実行するとともに定期的にバックグラウンド通知を点検します。'
                  )}
                  align="left"
                  placement="top"
                />
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={prefs.backgroundSyncEnabled}
                aria-label={lt('Service Worker 백그라운드 동기화 활성화', 'Enable Service Worker Background Sync', 'Service Worker バックグラウンド同期を有効化')}
                onClick={() =>
                  void onUpdatePrefs({ backgroundSyncEnabled: !prefs.backgroundSyncEnabled })
                }
                className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-150 cursor-pointer ${
                  prefs.backgroundSyncEnabled
                    ? 'bg-[var(--text-primary)] border-[var(--text-primary)]'
                    : 'bg-[var(--bg-hover)] border-[var(--border-strong)] hover:opacity-90'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full transition-transform duration-150 ${
                    prefs.backgroundSyncEnabled
                      ? 'translate-x-[22px] bg-[var(--bg-canvas)]'
                      : 'translate-x-[3px] bg-[var(--text-muted)]'
                  }`}
                />
              </button>
            </div>

            {/* 3-C. AES-256-GCM 암호화 볼트 프라이버시 마스킹 */}
            <div className="flex items-start justify-between gap-4 pt-1">
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                  <span className="text-xs font-medium text-[var(--text-primary)]">
                    {lt('암호화 볼트 활성 시 알림 본문 프라이버시 마스킹', 'Privacy Masking When Vault Is Encrypted', '暗号化ボールト有効時の通知本文プライバシーマスキング')}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {isVaultEncrypted
                    ? lt(
                        '현재 AES-256-GCM 볼트가 활성화되어 있습니다. 잠금 화면 배너와 백그라운드 캐시에 민감한 제목·장소 대신 예정 시각만 노출합니다.',
                        'AES-256-GCM vault is active. Lock screen banners and background cache show only the scheduled time instead of sensitive titles or locations.',
                        '現在 AES-256-GCM ボールトが有効です。ロック画面バナーやバックグラウンドキャッシュにはタイトルや場所の代わりに予定時刻のみ表示します。'
                      )
                    : lt(
                        'PIN 암호화 볼트를 켜면 시스템 알림 배너와 IndexedDB에 일정 제목 대신 보안 안내 문구만 표시합니다.',
                        'When PIN encryption is enabled, system banners and IndexedDB display a masked notice instead of raw event titles.',
                        'PIN暗号化ボールトを有効にすると、システム通知やIndexedDBに予定タイトルの代わりにセキュリティ案内のみ表示します。'
                      )}
                </p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={prefs.privacyMaskWhenEncrypted}
                aria-label={lt('암호화 볼트 알림 프라이버시 마스킹', 'Toggle encrypted vault alert masking', '暗号化ボールト通知マスキングを切り替え')}
                onClick={() =>
                  void onUpdatePrefs({
                    privacyMaskWhenEncrypted: !prefs.privacyMaskWhenEncrypted,
                  })
                }
                className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-150 cursor-pointer ${
                  prefs.privacyMaskWhenEncrypted
                    ? 'bg-[var(--text-primary)] border-[var(--text-primary)]'
                    : 'bg-[var(--bg-hover)] border-[var(--border-strong)] hover:opacity-90'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full transition-transform duration-150 ${
                    prefs.privacyMaskWhenEncrypted
                      ? 'translate-x-[22px] bg-[var(--bg-canvas)]'
                      : 'translate-x-[3px] bg-[var(--text-muted)]'
                  }`}
                />
              </button>
            </div>

            {pushError && (
              <p className="text-xs text-amber-500 leading-relaxed select-text">{pushError}</p>
            )}

            <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
              <span className="text-[11px] text-[var(--text-muted)]">
                {lt(
                  '알림 배너에서 ‘10분 후 다시 알림’ 스누즈 및 ‘완료 처리’ 액션을 즉시 실행할 수 있습니다.',
                  'Run "Snooze 10m" or "Mark Complete" directly from notification banner actions.',
                  '通知バナーから「10分後に再通知」や「完了」アクションを直接実行できます。'
                )}
              </span>

              <button
                type="button"
                disabled={isTestingAlert}
                onClick={() => void handleRunTestAlert()}
                className="h-8 px-3.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-hover)] hover:bg-[var(--bg-active)] disabled:opacity-50 text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {isTestingAlert ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>{lt('3초 후 백그라운드 알림 검증', 'Test Alert in 3s', '3秒後に通知テスト')}</span>
              </button>
            </div>
          </section>

          {/* 04. 향후 14일 예약 알림 대기열 */}
          <section className="px-6 py-5 space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                {lt('04. 예약된 알림 대기열 (향후 14일)', '04. Scheduled Alert Queue (Next 14 Days)', '04. 予約済み通知キュー (今後14日間)')}
              </h3>
              <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                {lt(`총 ${upcomingAlerts.length}건`, `${upcomingAlerts.length} queued`, `計 ${upcomingAlerts.length}件`)}
              </span>
            </div>

            {!prefs.enabled ? (
              <p className="py-4 text-xs text-[var(--text-muted)]">
                {lt(
                  '알림 엔진이 비활성화되어 있습니다. 상단 스위치를 켜면 예정된 행사 일정이 자동으로 스케줄링됩니다.',
                  'The reminder engine is turned off. Enable the top switch to automatically schedule upcoming event alerts.',
                  '通知エンジンが無効です。上部のスイッチをオンにすると今後の予定が自動スケジュールされます。'
                )}
              </p>
            ) : upcomingAlerts.length === 0 ? (
              <p className="py-4 text-xs text-[var(--text-muted)]">
                {lt(
                  '향후 14일 이내에 발송 대기 중인 미완료 일정 알림이 없습니다.',
                  'No pending alerts for incomplete events within the next 14 days.',
                  '今後14日以内に送信待機中の未完了予定通知はありません。'
                )}
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)] max-h-56 overflow-y-auto">
                {upcomingAlerts.slice(0, 30).map((alert) => (
                  <div
                    key={alert.triggerId}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)] font-mono tabular-nums">
                        <Clock className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
                        <span className="text-[var(--text-secondary)]">
                          {formatTriggerStamp(alert.triggerAtMs)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatRelativeCountdown(alert.triggerAtMs)}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {alert.isSnoozed
                            ? lt('스누즈 연장', 'Snoozed', 'スヌーズ延長')
                            : formatLeadMinutesLabel(alert.leadMinutes, true, lang)}
                        </span>
                      </div>

                      {onSelectScheduledEvent ? (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onSelectScheduledEvent(
                              alert.masterEventId || alert.eventId,
                              alert.eventDate
                            );
                          }}
                          className="text-left text-xs font-medium text-[var(--text-primary)] hover:underline truncate block max-w-full cursor-pointer"
                        >
                          {alert.notificationBody}
                        </button>
                      ) : (
                        <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                          {alert.notificationBody}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          void onSnoozeAlert(alert, 10);
                          showToast(
                            lt(
                              '해당 알림을 지금으로부터 10분 뒤로 연장했습니다.',
                              'Snoozed this alert for 10 minutes.',
                              'この通知を今から10分後に延長しました。'
                            )
                          );
                        }}
                        className="h-7 px-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] tabular-nums transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {lt('+10분', '+10m', '+10分')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void onDismissAlert(alert.triggerId);
                          showToast(
                            lt(
                              '선택한 예정 알림을 대기열에서 제외했습니다.',
                              'Removed selected alert from the queue.',
                              '選択した予定通知をキューから除外しました。'
                            )
                          );
                        }}
                        aria-label={lt('예약 알림 제외', 'Dismiss scheduled alert', '予約通知を除外')}
                        title={lt('이 알림 제외', 'Dismiss this alert', 'この通知を除外')}
                        className="h-7 w-7 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* 하단 푸터 */}
        <div className="px-6 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:pb-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 flex items-center justify-between gap-3 shrink-0">
          <span className="text-[11px] text-[var(--text-muted)]">
            {lt('단축키 B로 언제든 알림 엔진 설정을 열 수 있습니다.', 'Press B anytime to open Alert Engine settings.', 'ショートカットキー B でいつでも通知エンジン設定を開けます。')}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-4 rounded-lg bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 text-xs font-semibold transition-opacity cursor-pointer whitespace-nowrap"
          >
            {lt('확인', 'Done', '確認')}
          </button>
        </div>
      </div>
    </div>
  );
};
