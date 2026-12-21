import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Calendar,
  CalendarClock,
  CornerDownLeft,
  Database,
  Download,
  FolderKanban,
  Globe2,
  History,
  ListChecks,
  Lock,
  MapPin,
  PanelLeft,
  Plus,
  Redo2,
  RefreshCw,
  Search,
  Undo2,
  Upload,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import { useLocaleText } from '../i18n/useLocaleText';
import { CalendarEventItem, CalendarViewMode, ProjectItem } from '../types';
import { useEventHistoryOptional } from '../hooks/useEventHistory';
import { ReminderLeadMinutes } from '../hooks/useEventReminders';
import { resolveEventLuxuryTheme } from '../utils/eventTheme';
import { formatLocalizedEventFields } from '../utils/eventLocalization';

interface CommandPaletteModalProps {
  isOpen: boolean;
  events: CalendarEventItem[];
  projects: ProjectItem[];
  selectedProjectId: string | 'all';
  viewMode: CalendarViewMode;
  isSidebarOpen: boolean;
  isVaultEncrypted: boolean;
  onClose: () => void;
  onSelectEvent: (event: CalendarEventItem) => void;
  onSelectProject: (projectId: string | 'all') => void;
  onOpenCreateEvent: (prefillTitle?: string) => void;
  onOpenCreateProject: () => void;
  onChangeViewMode: (mode: CalendarViewMode) => void;
  onToday: () => void;
  onToggleSidebar: () => void;
  onLockVault: () => void;
  onTriggerReverseMilestones?: () => void;
  onTriggerImportIcs?: () => void;
  onExportWorkspaceJson?: () => void;
  onAutoRebalance?: () => void;
  hasDualTimeZone?: boolean;
  onToggleDualTimeZone?: () => void;
  reminderLeadMinutes?: ReminderLeadMinutes;
  onChangeReminderLeadMinutes?: (lead: ReminderLeadMinutes) => void;
  notificationSummaryLabel?: string;
  onOpenNotificationSettings?: () => void;
  canInstallPwa?: boolean;
  onInstallPwa?: () => void;
  onOpenHistoryPopover?: () => void;
  onOpenExternalSync?: () => void;
  onSyncAllExternal?: () => void;
  syncedAccountCount?: number;
  onOpenCollabHub?: () => void;
  collabRoomCount?: number;
}

interface PaletteItem {
  id: string;
  section: 'action' | 'event' | 'project';
  title: string;
  subtitle?: string;
  shortcut?: string;
  dotClass?: string;
  icon?: React.ReactNode;
  onExecute: () => void;
}

interface HoveredTooltipState {
  id: string;
  section: PaletteItem['section'];
  text: string;
  x: number;
  y: number;
  placement: 'side' | 'above-modal';
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  isOpen,
  events,
  projects,
  selectedProjectId,
  viewMode,
  isSidebarOpen,
  isVaultEncrypted,
  onClose,
  onSelectEvent,
  onSelectProject,
  onOpenCreateEvent,
  onOpenCreateProject,
  onChangeViewMode,
  onToday,
  onToggleSidebar,
  onLockVault,
  onTriggerReverseMilestones,
  onTriggerImportIcs,
  onExportWorkspaceJson,
  onAutoRebalance,
  hasDualTimeZone = false,
  onToggleDualTimeZone,
  reminderLeadMinutes = 0,
  onChangeReminderLeadMinutes,
  notificationSummaryLabel,
  onOpenNotificationSettings,
  canInstallPwa = false,
  onInstallPwa,
  onOpenHistoryPopover,
  onOpenExternalSync,
  onSyncAllExternal,
  syncedAccountCount = 0,
  onOpenCollabHub,
  collabRoomCount = 0,
}) => {
  const { lt, lang } = useLocaleText();
  const historyApi = useEventHistoryOptional();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [hoveredTooltip, setHoveredTooltip] = useState<HoveredTooltipState | null>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) {
      setHoveredTooltip(null);
      return;
    }
    setQuery('');
    setActiveIndex(0);
    setHoveredTooltip(null);
    const t = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 25);
    return () => window.clearTimeout(t);
  }, [isOpen]);

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    const list: PaletteItem[] = [];

    if (q.length > 0) {
      list.push({
        id: 'act-quick-create-titled',
        section: 'action',
        title: lt(
          `'${query.trim()}' 제목으로 새 일정 등록`,
          `Create event "${query.trim()}"`,
          `「${query.trim()}」で予定を新規作成`
        ),
        subtitle: lt('현재 선택된 날짜로 즉시 작성', 'Create on currently selected date', '現在選択中の日付で即座に作成'),
        icon: <Plus className="w-3.5 h-3.5 text-white shrink-0" />,
        onExecute: () => {
          onClose();
          onOpenCreateEvent(query.trim());
        },
      });
    }

    const baseActions: Array<PaletteItem & { keywords: string }> = [
      {
        id: 'act-new-event',
        section: 'action',
        title: lt('새 일정 등록', 'Create New Event', '新規予定を登録'),
        subtitle: lt('수동 일정 작성 모달 열기', 'Open event composer', '予定作成モーダルを開く'),
        shortcut: 'N',
        keywords: '새 일정 추가 등록 생성 new create event 予定 作成',
        icon: <Plus className="w-3.5 h-3.5 text-neutral-300 shrink-0" />,
        onExecute: () => {
          onClose();
          onOpenCreateEvent();
        },
      },
      ...(historyApi?.canUndo
        ? [
            {
              id: 'act-history-undo',
              section: 'action' as const,
              title: lt('직전 일정 변경 되돌리기', 'Undo Last Event Change', '直前の予定変更を元に戻す'),
              subtitle: lt(
                `${historyApi.past[historyApi.past.length - 1]?.label || '최근 변경'} · 스택 ${historyApi.past.length}단계`,
                `${historyApi.past[historyApi.past.length - 1]?.label || 'Recent change'} · ${historyApi.past.length} steps`,
                `${historyApi.past[historyApi.past.length - 1]?.label || '直近の変更'} · ${historyApi.past.length}段階`
              ),
              shortcut: '⌘Z',
              keywords: '실행 취소 되돌리기 히스토리 복원 undo revert history 元に戻す 履歴',
              icon: <Undo2 className="w-3.5 h-3.5 text-neutral-300 shrink-0" />,
              onExecute: () => {
                onClose();
                historyApi.undoStep();
              },
            },
          ]
        : []),
      ...(historyApi?.canRedo
        ? [
            {
              id: 'act-history-redo',
              section: 'action' as const,
              title: lt('되돌린 일정 변경 다시 실행', 'Redo Event Change', '取り消した予定変更をやり直す'),
              subtitle: lt(
                `${historyApi.future[historyApi.future.length - 1]?.label || '다시 실행'} · 대기 ${historyApi.future.length}단계`,
                `${historyApi.future[historyApi.future.length - 1]?.label || 'Redo'} · ${historyApi.future.length} pending`,
                `${historyApi.future[historyApi.future.length - 1]?.label || 'やり直し'} · 待機${historyApi.future.length}段階`
              ),
              shortcut: '⌘⇧Z',
              keywords: '다시 실행 복구 히스토리 redo history やり直し',
              icon: <Redo2 className="w-3.5 h-3.5 text-neutral-300 shrink-0" />,
              onExecute: () => {
                onClose();
                historyApi.redoStep();
              },
            },
          ]
        : []),
      ...(onOpenHistoryPopover
        ? [
            {
              id: 'act-open-history',
              section: 'action' as const,
              title: lt('일정 수정 히스토리 열기', 'Open Event Edit History', '予定の変更履歴を開く'),
              subtitle: historyApi?.past.length
                ? lt(
                    `기록된 변경 ${historyApi.past.length}단계 확인 및 특정 시점으로 롤백`,
                    `Inspect ${historyApi.past.length} recorded changes & roll back`,
                    `記録された変更${historyApi.past.length}段階を確認・ロールバック`
                  )
                : lt(
                    '단계별 변경 스택 확인 및 선택 복원',
                    'Inspect step-by-step history & restore',
                    '段階別の変更履歴を確認・復元'
                  ),
              shortcut: 'H',
              keywords: '수정 히스토리 내역 로그 스택 되돌리기 복원 history log stack 履歴',
              icon: <History className="w-3.5 h-3.5 text-neutral-300 shrink-0" />,
              onExecute: () => {
                onClose();
                onOpenHistoryPopover();
              },
            },
          ]
        : []),
      {
        id: 'act-today',
        section: 'action',
        title: lt('오늘 날짜로 이동', 'Go to Today', '今日へ移動'),
        subtitle: lt('현재 시각 기준 오늘 셀로 이동', 'Jump to today’s date cell', '現在の基準で今日の日付へ移動'),
        shortcut: 'T',
        keywords: '오늘 today 이동 날짜 今日',
        icon: <Calendar className="w-3.5 h-3.5 text-neutral-300 shrink-0" />,
        onExecute: () => {
          onClose();
          onToday();
        },
      },
      {
        id: 'act-view-month',
        section: 'action',
        title: lt('월간 그리드 뷰 전환', 'Switch to Month View', '月間グリッド表示へ切替'),
        subtitle: viewMode === 'month' ? lt('현재 활성 뷰', 'Current active view', '現在表示中') : lt('한 달 전체 공정 확인', 'Overview of full month', '1ヶ月全体を確認'),
        shortcut: 'M',
        keywords: '월간 달력 뷰 month view 月間',
        icon: <Calendar className="w-3.5 h-3.5 text-neutral-300 shrink-0" />,
        onExecute: () => {
          onClose();
          onChangeViewMode('month');
        },
      },
      {
        id: 'act-view-week',
        section: 'action',
        title: lt('주간 타임테이블 뷰 전환', 'Switch to Week View', '週間タイムテーブル表示へ切替'),
        subtitle: viewMode === 'week' ? lt('현재 활성 뷰', 'Current active view', '現在表示中') : lt('7일 시간대 그리드 확인', '7-day hourly grid', '7日間の時間グリッド'),
        shortcut: 'W',
        keywords: '주간 뷰 week 타임테이블 週間',
        icon: <Calendar className="w-3.5 h-3.5 text-neutral-300 shrink-0" />,
        onExecute: () => {
          onClose();
          onChangeViewMode('week');
        },
      },
      {
        id: 'act-view-day',
        section: 'action',
        title: lt('일간 타임라인 · 인스펙터 뷰 전환', 'Switch to Day Inspector View', '日間タイムライン表示へ切替'),
        subtitle: viewMode === 'agenda' ? lt('현재 활성 뷰', 'Current active view', '現在表示中') : lt('15분 단위 정밀 일정 편집', '15-minute precision timeline', '15分単位の精密スケジュール編集'),
        shortcut: 'D',
        keywords: '일간 아젠다 뷰 day agenda inspector 日間',
        icon: <Calendar className="w-3.5 h-3.5 text-neutral-300 shrink-0" />,
        onExecute: () => {
          onClose();
          onChangeViewMode('agenda');
        },
      },
      {
        id: 'act-view-ops',
        section: 'action',
        title: lt('공정 런시트 · 준비 보드 뷰 전환', 'Switch to Operations Runsheet View', 'ランシート・準備ボードへ切替'),
        subtitle: viewMode === 'ops' ? lt('현재 활성 뷰', 'Current active view', '現在表示中') : lt('D-Day 역산 · 기한 경과 · 체크리스트 총괄', 'D-Day countdown, overdue & checklists', 'D-Day逆算・期限超過・チェックリスト管理'),
        shortcut: 'O',
        keywords: '공정 런시트 보드 준비 ops runsheet kanban d-day ランシート',
        icon: <ListChecks className="w-3.5 h-3.5 text-neutral-300 shrink-0" />,
        onExecute: () => {
          onClose();
          onChangeViewMode('ops');
        },
      },
      ...(onAutoRebalance
        ? [
            {
              id: 'act-auto-rebalance',
              section: 'action' as const,
              title: lt('시간 충돌 · 지연 공정 자동 재배치', 'Auto-Rebalance Conflicts & Overdue', '重複・遅延タスクを自動再配置'),
              subtitle: lt(
                '겹치거나 기한이 지난 미완료 공정을 업무 시간 빈 슬롯으로 1클릭 정렬',
                '1-click slot alignment for overlapping or overdue tasks',
                '重複・期限切れの未完了タスクを空き枠へワンクリック整理'
              ),
              keywords: '자동 재배치 충돌 해결 지연 공정 리밸런싱 auto rebalance schedule conflict 自動再配置',
              icon: <Wand2 className="w-3.5 h-3.5 text-neutral-300 shrink-0" />,
              onExecute: () => {
                onClose();
                onAutoRebalance();
              },
            },
          ]
        : []),
      ...(onToggleDualTimeZone
        ? [
            {
              id: 'act-toggle-dual-tz',
              section: 'action' as const,
              title: hasDualTimeZone
                ? lt('글로벌 보조 시간대(듀얼 타임라인 축) 해제', 'Disable Secondary Timezone Axis', 'サブタイムゾーン軸を解除')
                : lt('글로벌 보조 시간대(듀얼 타임라인 축) 켜기', 'Enable Secondary Timezone Axis', 'サブタイムゾーン軸をオン'),
              subtitle: hasDualTimeZone
                ? lt('주간·일간 단일 로컬 시간축으로 복귀', 'Return to single local timeline axis', '単一ローカル時間軸に戻す')
                : lt('주간·일간 타임라인 좌측에 현지 + 글로벌 보조 시각 병렬 표시', 'Display secondary global zone alongside local time', 'ローカル時刻と海外タイムゾーンを並列表示'),
              keywords: '타임존 시간대 듀얼 글로벌 보조 timezone dual utc gmt タイムゾーン',
              icon: <Globe2 className="w-3.5 h-3.5 text-neutral-300 shrink-0" />,
              onExecute: () => {
                onClose();
                onToggleDualTimeZone();
              },
            },
          ]
        : []),
      ...(onTriggerReverseMilestones
        ? [
            {
              id: 'act-ai-reverse-milestones',
              section: 'action' as const,
              title: lt('D-Day 역산 공정 AI 자동 설계', 'AI D-Day Reverse Milestone Planner', 'AI D-Day逆算マイルストーン設計'),
              subtitle: lt(
                '개최일 기준으로 사전 준비 마일스톤과 체크리스트 일괄 생성',
                'Auto-generate preparation milestones & checklists before event date',
                '開催日を基準に事前準備マイルストーンとチェックリストを一括生成'
              ),
              keywords: 'd-day 역산 공정 설계 마일스톤 체크리스트 ai reverse milestone マイルストーン',
              icon: <CalendarClock className="w-3.5 h-3.5 text-neutral-300 shrink-0" />,
              onExecute: () => {
                onClose();
                onTriggerReverseMilestones();
              },
            },
          ]
        : []),
      {
        id: 'act-new-project',
        section: 'action',
        title: lt('새 행사 프로젝트 생성', 'Create New Project', '新規プロジェクト作成'),
        subtitle: lt('프로젝트 코드 · 컬러 · 기간 등록', 'Register project code, color & timeframe', 'コード・カラー・期間を登録'),
        keywords: '새 프로젝트 생성 행사 추가 project プロジェクト',
        icon: <FolderKanban className="w-3.5 h-3.5 text-neutral-300 shrink-0" />,
        onExecute: () => {
          onClose();
          onOpenCreateProject();
        },
      },
      ...(onOpenExternalSync
        ? [
            {
              id: 'act-open-external-sync',
              section: 'action' as const,
              title: lt('외부 캘린더 · CalDAV 동기화 허브 열기', 'Open External Calendar · CalDAV Sync', '外部カレンダー・CalDAV同期ハブ'),
              subtitle:
                syncedAccountCount > 0
                  ? lt(
                      `연결된 계정 ${syncedAccountCount}개 · 읽기 전용 마스킹 및 양방향 하이브리드 설정`,
                      `${syncedAccountCount} connected accounts · Masking & hybrid sync settings`,
                      `連携アカウント${syncedAccountCount}件 · マスキング・双方向設定`
                    )
                  : lt(
                      'Google Calendar · Microsoft Outlook · 표준 CalDAV 연결',
                      'Connect Google Calendar, Microsoft Outlook or CalDAV',
                      'Google Calendar・Microsoft Outlook・CalDAVを連携'
                    ),
              shortcut: 'S',
              keywords:
                '동기화 외부 캘린더 구글 아웃룩 애플 아이클라우드 caldav google microsoft outlook sync 同期',
              icon: <RefreshCw className="w-3.5 h-3.5 text-neutral-300 shrink-0" />,
              onExecute: () => {
                onClose();
                onOpenExternalSync();
              },
            },
          ]
        : []),
      ...(onSyncAllExternal && syncedAccountCount > 0
        ? [
            {
              id: 'act-sync-all-now',
              section: 'action' as const,
              title: lt('연결된 외부 캘린더 지금 동기화', 'Sync Connected Calendars Now', '連携済みカレンダーを今すぐ同期'),
              subtitle: lt(
                `활성 외부 계정 ${syncedAccountCount}개 증분 델타 동기화 즉시 실행`,
                `Run incremental delta sync across ${syncedAccountCount} active accounts`,
                `${syncedAccountCount}件の有効アカウントを差分同期`
              ),
              keywords: '지금 동기화 새로고침 외부 캘린더 sync now refresh pull push',
              icon: <RefreshCw className="w-3.5 h-3.5 text-neutral-300 shrink-0" />,
              onExecute: () => {
                onClose();
                onSyncAllExternal();
              },
            },
          ]
        : []),
      ...(onTriggerImportIcs
        ? [
            {
              id: 'act-import-ics',
              section: 'action' as const,
              title: lt('표준 캘린더(.ics) 파일 가져오기', 'Import Calendar (.ics) File', '標準カレンダー (.ics) を読み込む'),
              subtitle: lt('Google · Apple · Outlook 내보내기 일정 일괄 등록', 'Bulk import from Google, Apple or Outlook exports', 'Google・Apple・Outlook出力ファイルを一括読込'),
              keywords: 'ics ical 가져오기 import 캘린더 파일 업로드',
              icon: <Upload className="w-3.5 h-3.5 text-neutral-300 shrink-0" />,
              onExecute: () => {
                onClose();
                onTriggerImportIcs();
              },
            },
          ]
        : []),
      ...(onExportWorkspaceJson
        ? [
            {
              id: 'act-export-json',
              section: 'action' as const,
              title: lt('워크스페이스 백업(.json) 다운로드', 'Download Workspace Backup (.json)', 'ワークスペースバックアップ (.json) を保存'),
              subtitle: lt('프로젝트 및 전체 일정을 무손실 백업 파일로 저장', 'Export full projects & events as lossless JSON backup', 'プロジェクトと全予定をバックアップ保存'),
              keywords: '백업 json 저장 내보내기 backup export',
              icon: <Database className="w-3.5 h-3.5 text-neutral-300 shrink-0" />,
              onExecute: () => {
                onClose();
                onExportWorkspaceJson();
              },
            },
          ]
        : []),
      ...(onOpenCollabHub
        ? [
            {
              id: 'act-open-collab-hub',
              section: 'action' as const,
              title: lt('라이브 협업 룸 · 실시간 시간대 조율 허브 열기', 'Open Live Collab Room · Scheduling Hub', 'ライブコラボルーム・日程調整ハブ'),
              subtitle:
                collabRoomCount > 0
                  ? lt(
                      `저장된 협업 룸 ${collabRoomCount}개 · E2EE 실시간 투표 및 공동 런시트`,
                      `${collabRoomCount} saved rooms · E2EE live voting & shared runsheet`,
                      `保存済みルーム${collabRoomCount}件 · E2EEリアルタイム投票・共同ランシート`
                    )
                  : lt(
                      '종단간 암호화(E2EE) 다중 시간대 조율 · 공동 체크리스트 · 현장 피드',
                      'E2EE multi-timezone polling, shared checklist & live feed',
                      'E2EEマルチタイムゾーン調整・共同チェックリスト・現場フィード'
                    ),
              shortcut: 'R',
              keywords:
                '협업 라이브 조율 투표 런시트 댓글 공유방 collab room proposal runsheet timetree fantastical e2ee',
              icon: <Users className="w-3.5 h-3.5 text-neutral-300 shrink-0" />,
              onExecute: () => {
                onClose();
                onOpenCollabHub();
              },
            },
          ]
        : []),
      ...(onOpenNotificationSettings
        ? [
            {
              id: 'act-open-notification-settings',
              section: 'action' as const,
              title: lt('고급 알림 · 백그라운드 푸시 설정 열기', 'Open Notification & Push Settings', '通知・バックグラウンドPush設定'),
              subtitle: notificationSummaryLabel
                ? lt(
                    `현재 ${notificationSummaryLabel} · 다중 리드타임 조합 · 앱 종료 Web Push 관리`,
                    `Active: ${notificationSummaryLabel} · Multi-lead & Web Push settings`,
                    `現在: ${notificationSummaryLabel} · 複数リマインダー・Web Push管理`
                  )
                : lt(
                    '다중 리드타임 · 백그라운드 동기화 · VAPID Web Push 설정',
                    'Configure multi-lead alerts, background sync & Web Push',
                    '複数リマインダー・バックグラウンド同期・Web Push設定'
                  ),
              shortcut: 'B',
              keywords:
                '알림 리마인더 백그라운드 푸시 스누즈 리드타임 notification push reminder background sync vapid',
              icon: <Bell className="w-3.5 h-3.5 text-neutral-300 shrink-0" />,
              onExecute: () => {
                onClose();
                onOpenNotificationSettings();
              },
            },
          ]
        : []),
      ...(onChangeReminderLeadMinutes
        ? [
            {
              id: 'act-cycle-reminder',
              section: 'action' as const,
              title: lt('임박 일정 로컬 알림 빠른 전환', 'Cycle Quick Reminder Lead Time', 'ローカル通知タイミングを切替'),
              subtitle: lt(
                `현재 ${
                  notificationSummaryLabel ||
                  (reminderLeadMinutes === 0 ? '꺼짐' : `${reminderLeadMinutes}분 전 알림`)
                } · 실행 시 10분 / 15분 / 30분 / 꺼짐 순환`,
                `Current: ${
                  notificationSummaryLabel ||
                  (reminderLeadMinutes === 0 ? 'Off' : `${reminderLeadMinutes}m before`)
                } · Cycles 10m / 15m / 30m / Off`,
                `現在: ${
                  notificationSummaryLabel ||
                  (reminderLeadMinutes === 0 ? 'オフ' : `${reminderLeadMinutes}分前`)
                } · 10分 / 15分 / 30分 / オフを切替`
              ),
              keywords: '알림 리마인더 푸시 notification reminder alert 10분 15분 30분',
              icon: <Bell className="w-3.5 h-3.5 text-neutral-300 shrink-0" />,
              onExecute: () => {
                const order: ReminderLeadMinutes[] = [0, 10, 15, 30];
                const idx = order.indexOf(reminderLeadMinutes);
                const next = order[(idx + 1) % order.length];
                onClose();
                onChangeReminderLeadMinutes(next);
              },
            },
          ]
        : []),
      ...(canInstallPwa && onInstallPwa
        ? [
            {
              id: 'act-install-pwa',
              section: 'action' as const,
              title: lt('현장 오프라인 앱(PWA) 설치', 'Install Offline App (PWA)', 'オフラインアプリ (PWA) を導入'),
              subtitle: lt(
                '네트워크 단절 시에도 런시트와 암호화 볼트를 독립 앱으로 열람',
                'Access runsheets & encrypted vault offline as a standalone app',
                'オフライン時もランシートと金庫をスタンドアロン起動'
              ),
              keywords: 'pwa 앱 설치 오프라인 현장 install offline app',
              icon: <Download className="w-3.5 h-3.5 text-neutral-300 shrink-0" />,
              onExecute: () => {
                onClose();
                onInstallPwa();
              },
            },
          ]
        : []),
      {
        id: 'act-toggle-sidebar',
        section: 'action',
        title: isSidebarOpen
          ? lt('일정 컨시어지 패널 닫기', 'Close AI Concierge Panel', 'AIコンシェルジュパネルを閉じる')
          : lt('일정 컨시어지 패널 열기', 'Open AI Concierge Panel', 'AIコンシェルジュパネルを開く'),
        subtitle: lt('좌측 AI 대화 패널 토글', 'Toggle AI assistant drawer', 'AIチャットドロワーを開閉'),
        keywords: '컨시어지 사이드바 패널 ai chat sidebar',
        icon: <PanelLeft className="w-3.5 h-3.5 text-neutral-300 shrink-0" />,
        onExecute: () => {
          onClose();
          onToggleSidebar();
        },
      },
      {
        id: 'act-lock-vault',
        section: 'action',
        title: isVaultEncrypted
          ? lt('보안 볼트 즉시 잠금', 'Lock Security Vault Now', 'セキュリティ金庫を今すぐロック')
          : lt('보안 게이트 화면으로 전환', 'Show Security Gate Screen', 'セキュリティゲートへ切替'),
        subtitle: lt('화면 보호 및 암호화 세션 잠금', 'Protect screen & lock encrypted session', '画面を保護し暗号化セッションをロック'),
        shortcut: '⌘L',
        keywords: '볼트 잠금 보안 lock vault',
        icon: <Lock className="w-3.5 h-3.5 text-neutral-300 shrink-0" />,
        onExecute: () => {
          onClose();
          onLockVault();
        },
      },
    ];

    for (const act of baseActions) {
      if (!q || act.title.toLowerCase().includes(q) || act.keywords.toLowerCase().includes(q)) {
        list.push(act);
      }
    }

    const matchedEvents = events
      .filter((ev) => {
        if (!q) return true;
        const proj = ev.projectId ? projectMap.get(ev.projectId) : undefined;
        const localized = formatLocalizedEventFields(ev, { locale: lang });
        const haystack = [
          ev.title,
          localized.title,
          ev.date,
          ev.endDate || '',
          ev.category,
          localized.category,
          ev.location || '',
          ev.locationAddress || '',
          ev.content || '',
          proj?.name || '',
          proj?.code || '',
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => b.date.localeCompare(a.date) || a.startTime.localeCompare(b.startTime))
      .slice(0, q ? 16 : 6);

    for (const ev of matchedEvents) {
      const theme = resolveEventLuxuryTheme(ev, projects);
      const localized = formatLocalizedEventFields(ev, { locale: lang });
      const dateLabel = localized.endDateLabel
        ? `${localized.dateLabel} ~ ${localized.endDateLabel}`
        : localized.dateLabel;
      const metaParts = [dateLabel, localized.timeLabel, ev.location || localized.category].filter(
        Boolean
      );

      list.push({
        id: `evt-${ev.id}`,
        section: 'event',
        title: localized.title,
        subtitle: metaParts.join(' · '),
        dotClass: theme.dotClass,
        onExecute: () => {
          onClose();
          onSelectEvent(ev);
        },
      });
    }

    const matchedProjects = projects
      .filter((p) => {
        if (!q) return true;
        const haystack = [p.name, p.code || '', p.clientOrOrg || '', p.description || '']
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .slice(0, q ? 8 : 4);

    if (!q && selectedProjectId !== 'all') {
      list.push({
        id: 'proj-all',
        section: 'project',
        title: lt('전체 프로젝트 보기', 'Show All Projects', 'すべてのプロジェクトを表示'),
        subtitle: lt('프로젝트 필터 해제', 'Clear project filter', 'プロジェクトフィルター解除'),
        dotClass: 'bg-neutral-400',
        onExecute: () => {
          onClose();
          onSelectProject('all');
        },
      });
    }

    for (const proj of matchedProjects) {
      const pTheme = resolveEventLuxuryTheme({ projectId: proj.id, category: '기타' }, projects);
      list.push({
        id: `proj-${proj.id}`,
        section: 'project',
        title: proj.name,
        subtitle:
          [proj.code, proj.clientOrOrg, selectedProjectId === proj.id ? lt('선택됨', 'Selected', '選択中') : '']
            .filter(Boolean)
            .join(' · ') || lt('해당 프로젝트 일정만 필터링하여 보기', 'Filter calendar to this project', 'このプロジェクトの予定のみ表示'),
        dotClass: pTheme.dotClass,
        onExecute: () => {
          onClose();
          onSelectProject(proj.id);
        },
      });
    }

    return list;
  }, [
    lang,
    lt,
    query,
    events,
    projects,
    projectMap,
    selectedProjectId,
    viewMode,
    isSidebarOpen,
    isVaultEncrypted,
    onClose,
    onOpenCreateEvent,
    onOpenCreateProject,
    onChangeViewMode,
    onToday,
    onToggleSidebar,
    onLockVault,
    onSelectEvent,
    onSelectProject,
    onTriggerReverseMilestones,
    onTriggerImportIcs,
    onExportWorkspaceJson,
    onAutoRebalance,
    hasDualTimeZone,
    onToggleDualTimeZone,
    reminderLeadMinutes,
    onChangeReminderLeadMinutes,
    notificationSummaryLabel,
    onOpenNotificationSettings,
    onOpenCollabHub,
    collabRoomCount,
    canInstallPwa,
    onInstallPwa,
    historyApi,
    onOpenHistoryPopover,
    onOpenExternalSync,
    onSyncAllExternal,
    syncedAccountCount,
  ]);

  useEffect(() => {
    setActiveIndex(0);
    setHoveredTooltip(null);
  }, [query]);

  useEffect(() => {
    if (!listRef.current) return;
    const el = listRef.current.querySelector(`[data-palette-index="${activeIndex}"]`);
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex]);

  if (!isOpen) return null;

  const showItemTooltip = (item: PaletteItem, target: HTMLElement) => {
    if (!item.subtitle) {
      setHoveredTooltip(null);
      return;
    }
    const itemRect = target.getBoundingClientRect();
    const modalRect = modalRef.current?.getBoundingClientRect() ?? itemRect;
    const rightSpace = window.innerWidth - modalRect.right - 12;

    if (rightSpace >= 156) {
      const anchorX = modalRect.right + 10;
      const anchorY = Math.min(
        Math.max(36, itemRect.top + itemRect.height / 2),
        window.innerHeight - 36
      );
      setHoveredTooltip({
        id: item.id,
        section: item.section,
        text: item.subtitle,
        x: Math.round(anchorX),
        y: Math.round(anchorY),
        placement: 'side',
      });
    } else {
      setHoveredTooltip({
        id: item.id,
        section: item.section,
        text: item.subtitle,
        x: Math.round(modalRect.left),
        y: Math.round(Math.max(12, modalRect.top - 8)),
        placement: 'above-modal',
      });
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHoveredTooltip(null);
      setActiveIndex((prev) => (items.length > 0 ? (prev + 1) % items.length : 0));
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHoveredTooltip(null);
      setActiveIndex((prev) => (items.length > 0 ? (prev - 1 + items.length) % items.length : 0));
      return;
    }
    if (e.key === 'Enter' && items[activeIndex]) {
      e.preventDefault();
      items[activeIndex].onExecute();
    }
  };

  let lastSection: PaletteItem['section'] | null = null;
  const sectionLabels: Record<PaletteItem['section'], string> = {
    action: lt('빠른 실행', 'Quick Actions', 'クイックアクション'),
    event: lt('일정 검색', 'Events', '予定検索'),
    project: lt('프로젝트 전환', 'Switch Project', 'プロジェクト切替'),
  };

  return (
    <div
      onClick={onClose}
      onKeyDown={handleKeyDown}
      className="fixed inset-0 z-[55] flex items-start justify-center pt-[15dvh] px-4 bg-black/60 backdrop-blur-xs select-none"
      role="dialog"
      aria-modal="true"
      aria-label={lt('통합 검색 및 명령 팔레트', 'Search and Command Palette', '検索・コマンドパレット')}
    >
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="luxury-glass-border relative w-full max-w-[388px] bg-[var(--bg-surface)]/98 border border-[var(--border-subtle)] rounded-xl shadow-[0_24px_60px_-12px_rgba(0,0,0,0.85)] overflow-hidden flex flex-col max-h-[min(388px,50dvh)]"
      >
        {/* 검색 입력창 */}
        <div className="h-10 px-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center gap-2.5 shrink-0">
          <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={lt(
              '일정 · 장소 · 프로젝트 검색 및 명령...',
              'Search events, venues, projects or commands...',
              '予定・場所・プロジェクトを検索またはコマンド...'
            )}
            className="no-focus-outline flex-1 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="no-focus-outline min-h-8 min-w-8 sm:min-h-0 sm:min-w-0 p-2 sm:p-1 rounded inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              title={lt('검색어 지우기', 'Clear search', '検索語をクリア')}
            >
              <X className="w-3 h-3" />
            </button>
          ) : (
            <span className="text-[11px] font-mono text-[var(--text-muted)] px-1.5 py-0.5 rounded bg-[var(--bg-hover)] border border-[var(--border-subtle)] shrink-0">
              ESC
            </span>
          )}
        </div>

        {/* 결과 목록 */}
        <div
          ref={listRef}
          onScroll={() => setHoveredTooltip(null)}
          onMouseLeave={() => setHoveredTooltip(null)}
          className="flex-1 overflow-y-auto p-1.5 space-y-0.5"
        >
          {items.length === 0 ? (
            <div className="py-8 text-center text-xs text-[var(--text-muted)]">
              {lt('일치하는 일정이나 명령이 없습니다.', 'No matching events or commands.', '一致する予定またはコマンドがありません。')}
            </div>
          ) : (
            items.map((item, idx) => {
              const showHeader = item.section !== lastSection;
              lastSection = item.section;
              const isSelected = idx === activeIndex;
              const isTooltipTarget = hoveredTooltip?.id === item.id;

              return (
                <React.Fragment key={item.id}>
                  {showHeader && (
                    <div className="px-2.5 pt-2 pb-1 text-[10px] font-medium text-neutral-500 tracking-tight">
                      {sectionLabels[item.section]}
                    </div>
                  )}
                  <button
                    type="button"
                    data-palette-index={idx}
                    aria-label={item.subtitle ? `${item.title} — ${item.subtitle}` : item.title}
                    aria-describedby={isTooltipTarget ? 'command-palette-item-tooltip' : undefined}
                    onMouseEnter={(e) => {
                      setActiveIndex(idx);
                      showItemTooltip(item, e.currentTarget);
                    }}
                    onMouseLeave={() => {
                      setHoveredTooltip((prev) => (prev?.id === item.id ? null : prev));
                    }}
                    onFocus={(e) => {
                      if (e.currentTarget.matches(':focus-visible')) {
                        showItemTooltip(item, e.currentTarget);
                      }
                    }}
                    onBlur={() => {
                      setHoveredTooltip((prev) => (prev?.id === item.id ? null : prev));
                    }}
                    onClick={item.onExecute}
                    className={`no-focus-outline w-full h-9 px-2.5 rounded-lg flex items-center justify-between gap-2.5 text-left transition-colors duration-100 cursor-pointer ${
                      isSelected ? 'bg-white/[0.07] text-white' : 'text-neutral-300 hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      {item.icon ? (
                        item.icon
                      ) : (
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            item.dotClass || 'bg-neutral-400'
                          }`}
                        />
                      )}
                      <span
                        className={`text-[12px] font-medium tracking-[-0.01em] truncate ${
                          isSelected ? 'text-white' : 'text-neutral-200'
                        }`}
                      >
                        {item.title}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.shortcut && (
                        <span className="text-[10px] font-mono text-neutral-400 px-1.5 py-0.5 rounded-md bg-white/[0.04] border border-white/[0.07] leading-none whitespace-nowrap">
                          {item.shortcut}
                        </span>
                      )}
                      {isSelected && (
                        <CornerDownLeft className="w-3 h-3 text-neutral-400 shrink-0" />
                      )}
                    </div>
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>

        {/* 하단 단축키 안내 헤어라인 */}
        <div className="h-7 px-3.5 bg-[var(--bg-canvas)] border-t border-[var(--border-subtle)] flex items-center justify-between text-[11px] text-[var(--text-muted)] font-mono shrink-0">
          <span>{lt('↑↓ 이동 · ↵ 실행', '↑↓ Move · ↵ Run', '↑↓ 移動 · ↵ 実行')}</span>
          <span className="hidden sm:inline">{lt('N 새 일정 · T 오늘 · M/W/D/O 뷰', 'N New · T Today · M/W/D/O Views', 'N 新規 · T 今日 · M/W/D/O 表示')}</span>
        </div>
      </div>

      {/* 항목 설명 호버 툴팁 (모달 우측 외곽 플라이아웃 — 상·하 인접 메뉴 가림 원천 차단) */}
      {hoveredTooltip && (
        <div
          id="command-palette-item-tooltip"
          role="tooltip"
          style={{
            transform: `translate3d(${hoveredTooltip.x}px, ${hoveredTooltip.y}px, 0)`,
          }}
          className="pointer-events-none fixed top-0 left-0 z-[70]"
        >
          <div
            className={`relative ${
              hoveredTooltip.placement === 'side'
                ? '-translate-y-1/2 max-w-[156px] md:max-w-[184px] lg:max-w-[280px] xl:max-w-[340px]'
                : '-translate-y-full max-w-[min(388px,calc(100vw-32px))]'
            } px-2.5 py-1.5 rounded-lg bg-[var(--bg-elevated)]/96 backdrop-blur-md border border-[var(--border-strong)] shadow-[0_12px_32px_-6px_rgba(0,0,0,0.75)] flex items-start gap-1.5 text-[11px] leading-relaxed text-[var(--text-primary)] ${
              hoveredTooltip.section === 'event' ? 'font-mono tabular-nums' : 'tabular-nums'
            }`}
          >
            {hoveredTooltip.placement === 'side' && (
              <span
                aria-hidden="true"
                className="absolute -left-[4px] top-1/2 -translate-y-1/2 w-[7px] h-[7px] rotate-45 bg-[var(--bg-elevated)] border-l border-b border-[var(--border-strong)]"
              />
            )}
            {hoveredTooltip.section === 'event' && (
              <MapPin className="w-3 h-3 text-neutral-400 shrink-0 mt-0.5" />
            )}
            <span className="break-keep break-words">{hoveredTooltip.text}</span>
          </div>
        </div>
      )}
    </div>
  );
};
