import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import {
  Calendar,
  CalendarDays,
  CalendarRange,
  ListChecks,
  PanelLeftOpen,
  Plus,
  RotateCcw,
} from 'lucide-react';
import { TitleBar } from './components/TitleBar';
import { TimeZoneControl } from './components/TimeZoneControl';
import { ProjectSelectorBar } from './components/ProjectSelectorBar';
import type { EventComposerSeed } from './components/EventComposerModal';
import type { ShareModalTarget } from './components/SharePassModal';
import { OfflineStatusBanner } from './components/PWAInstallButton';
import { VaultIntroGate } from './components/vault/VaultIntroGate';
import { VaultControlMenu } from './components/vault/VaultControlMenu';
import type { VaultIntroGateCreateParams } from './components/vault/VaultIntroGate';
import type { LegalDrawerTab } from './components/vault/LegalAndColophonDrawer';
import { WorkspaceSettingsPopover } from './components/WorkspaceSettingsPopover';
import { useMobileDrawerGesture } from './hooks/useMobileDrawerGesture';

import {
  AppModalHost,
  type ActiveCollabRoomState,
  type ActiveYjsWorkspaceState,
  type ApiSettingsModalState,
  type DeleteModalState,
  type LegalDrawerState,
} from './components/AppModalHost';
import { useGlobalKeyboardShortcuts } from './hooks/useGlobalKeyboardShortcuts';

// 온디맨드 비동기 청크 분할 (Code Splitting): 초기 진입 번들 경량화
const AiChatSidebar = React.lazy(() =>
  import('./components/AiChatSidebar').then((m) => ({ default: m.AiChatSidebar }))
);
const MonthGridView = React.lazy(() =>
  import('./components/MonthGridView').then((m) => ({ default: m.MonthGridView }))
);
const WeekGridView = React.lazy(() =>
  import('./components/WeekGridView').then((m) => ({ default: m.WeekGridView }))
);
const DayAgendaView = React.lazy(() =>
  import('./components/DayAgendaView').then((m) => ({ default: m.DayAgendaView }))
);
const GuestExitModal = React.lazy(() =>
  import('./components/vault/GuestExitModal').then((m) => ({ default: m.GuestExitModal }))
);
const OperationsRunsheetView = React.lazy(() =>
  import('./components/OperationsRunsheetView').then((m) => ({ default: m.OperationsRunsheetView }))
);
const SharedPassStandaloneView = React.lazy(() =>
  import('./components/SharedPassStandaloneView').then((m) => ({ default: m.SharedPassStandaloneView }))
);
const LiveCollabRoomView = React.lazy(() =>
  import('./components/collab/LiveCollabRoomView').then((m) => ({ default: m.LiveCollabRoomView }))
);
const SharePassCollaborativeWorkspace = React.lazy(() =>
  import('./components/collab/SharePassCollaborativeWorkspace').then((m) => ({
    default: m.SharePassCollaborativeWorkspace,
  }))
);
const LandingPageView = React.lazy(() =>
  import('./components/LandingPageView').then((m) => ({
    default: m.LandingPageView,
  }))
);

function isLandingPathname(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return clean === '/about' || clean === '/welcome' || clean === '/landing';
}
import { purgeAllNotificationIdbData } from './services/notifications/notificationIdb';
import {
  CLOUD_KEY_EXPIRED_MESSAGE,
  subscribeCloudKeyUnauthorized,
} from './utils/cloudApiKeyStorage';
import { useToast } from './hooks/useToast';
import { useCalendarEvents, VaultEventsSyncConfig } from './hooks/useCalendarEvents';
import {
  useExternalCalendarSync,
  VaultSyncStateConfig,
} from './hooks/useExternalCalendarSync';
import { EventHistoryProvider } from './hooks/useEventHistory';
import { useProjects, VaultProjectsSyncConfig } from './hooks/useProjects';
import {
  CalendarEventViewModelsProvider,
  useCalendarEventViewModels,
} from './hooks/useCalendarEventViewModels';
import { useTimeZonePreferences } from './hooks/useTimeZonePreferences';
import { usePublicHolidays } from './hooks/usePublicHolidays';
import {
  useEventReminders,
  VaultNotificationPrefsConfig,
} from './hooks/useEventReminders';
import {
  persistCollabProfile,
  readOrCreateCollabProfile,
  readPlaintextSavedRooms,
  useCollabWorkspace,
  VaultCollabRoomsConfig,
} from './hooks/useCollabWorkspace';
import { usePWAInstall } from './hooks/usePWAInstall';
import { LUXURY_PROJECT_COLORS } from './constants/projects';
import {
  CalendarEventItem,
  CalendarViewMode,
  NotificationEnginePreferences,
  ProjectItem,
  SavedCollabRoomItem,
  VaultExternalSyncState,
} from './types';
import { useLocaleText } from './i18n/useLocaleText';
import { addDays, formatLocalizedDate } from './shared/dateUtils';
import {
  parseOccurrenceIdentity,
  RECURRENCE_OCCURRENCE_SEP,
  resolveMasterEventId,
} from './shared/recurrenceUtils';
import { hasEventConflict, timeToMinutes } from './shared/scheduleUtils';
import { CollabProposalSlot, CollabRoomSnapshot } from './shared/collabSchema';
import { CollaborativeSharePassView } from './shared/yjsCollabProtocol';
import {
  extractCollabInviteFromLocation,
  ParsedCollabUrlInvite,
} from './utils/collabCrypto';
import {
  extractE2eeSharePassFromLocation,
  ParsedE2eeSharePassInvite,
} from './utils/yjsE2eeCrypto';
import {
  decodeSharePayload,
  extractShareTokenFromLocation,
  SharedPassPayload,
  SharedProposedSlot,
  sharedEventToCalendarItem,
} from './utils/shareCodec';
import { getEmptyCalendarGuideText } from './utils/emptyStateGuide';
import { resolveProjectFocusDate } from './utils/projectFocusDate';
import {
  downloadWorkspaceBackupFile,
  parseIcsContent,
  parseWorkspaceBackupJson,
} from './utils/icsImport';
import {
  createSampleWorkspaceDataset,
  isSampleEventItem,
  isSampleProjectItem,
} from './data/sampleEvents';
import {
  AutoLockMinutesOption,
  computeBundleDigest,
  PinLengthOption,
  readAutoLockMinutes,
  readLegalConsent,
  saveAutoLockMinutes,
  saveLegalConsent,
  VaultPlaintextBundle,
  zeroOutBytes,
} from './utils/vaultCrypto';
import {
  broadcastAccountSessionEvent,
  changeAccountPassphrase,
  clearGuestSession,
  clearLegacyWorkspaceStorage,
  createEmptyWorkspaceBundle,
  createLocalAccount,
  deleteLocalAccount,
  detectLegacyDataStatus,
  disableAccountBiometrics,
  enableAccountBiometrics,
  getLocalAccountMeta,
  isGuestSessionActive,
  listLocalAccounts,
  LocalAccountMeta,
  persistAccountVaultData,
  persistGuestSessionBundle,
  readLegacyPlaintextBundleForMigration,
  recoverAccountWithKey,
  removeAccountQuickPin,
  setOrChangeAccountQuickPin,
  signInWithPassphrase,
  startOrReadGuestSessionBundle,
  subscribeAccountSessionEvents,
  unlockAccountWithBiometrics,
  unlockAccountWithQuickPin,
  unlockLegacyVaultBundle,
} from './utils/localAccountStore';
import { isPlatformBiometricHardwareAvailable } from './utils/webauthnBiometrics';

interface ActiveVaultCryptoSession {
  accountId: string;
  username: string;
  hasQuickPin: boolean;
  quickPinLength?: PinLengthOption;
  dekKey: CryptoKey;
  rawDekBytes: Uint8Array;
}

type AppGateState =
  | {
      mode: 'accounts';
      initialMode: 'sign_in' | 'create';
      accountId?: string;
      guestMigrationOffer?: boolean;
    }
  | { mode: 'unlocked_account'; accountId: string; sessionId: number }
  | { mode: 'guest'; sessionId: number };

interface PendingSharedImport {
  payload: SharedPassPayload;
  selectedSlotIndex?: number;
}

type PendingCollabAction =
  | {
      kind: 'save_only';
      invite: ParsedCollabUrlInvite;
    }
  | {
      kind: 'import_proposal';
      invite: ParsedCollabUrlInvite;
      room: CollabRoomSnapshot;
      chosenSlot: CollabProposalSlot;
    }
  | {
      kind: 'import_runsheet';
      invite: ParsedCollabUrlInvite;
      room: CollabRoomSnapshot;
    }
  | {
      kind: 'save_sharepass_crdt';
      invite: ParsedE2eeSharePassInvite;
    }
  | {
      kind: 'sync_sharepass_crdt';
      invite: ParsedE2eeSharePassInvite;
      view: CollaborativeSharePassView;
    };

interface WorkspaceContentProps {
  isVaultEncrypted: boolean;
  isGuestMode: boolean;
  accountUsername?: string;
  hasQuickPin?: boolean;
  quickPinLength?: PinLengthOption;
  isBiometricEnabled: boolean;
  isBiometricHardwareAvailable: boolean;
  getInitialVaultBundle?: () => VaultPlaintextBundle | null;
  onConsumeInitialVaultBundle?: () => void;
  initialToastNotice?: string | null;
  onConsumeToastNotice?: () => void;
  pendingSharedImport?: PendingSharedImport | null;
  onConsumePendingSharedImport?: () => void;
  pendingCollabAction?: PendingCollabAction | null;
  onConsumePendingCollabAction?: () => void;
  autoLockMinutes: AutoLockMinutesOption;
  onChangeAutoLockMinutes: (minutes: AutoLockMinutesOption) => void;
  onToggleBiometrics: (enable: boolean) => Promise<void>;
  onPersistEncryptedBundle: (bundle: VaultPlaintextBundle) => void;
  onLockNow: () => void;
  onSignOut: () => void;
  onDeleteAccount: () => Promise<void>;
  onRequestExitGuest: () => void;
  onChangePassphrase: (newPassphrase: string) => Promise<void>;
  onSetOrChangeQuickPin: (pin: string, pinLength: PinLengthOption) => Promise<void>;
  onRemoveQuickPin: () => void;
  onOpenLandingPage?: () => void;
}

const WorkspaceContent: React.FC<WorkspaceContentProps> = ({
  isVaultEncrypted,
  isGuestMode,
  accountUsername,
  hasQuickPin,
  quickPinLength,
  isBiometricEnabled,
  isBiometricHardwareAvailable,
  getInitialVaultBundle,
  onConsumeInitialVaultBundle,
  initialToastNotice,
  onConsumeToastNotice,
  pendingSharedImport,
  onConsumePendingSharedImport,
  pendingCollabAction,
  onConsumePendingCollabAction,
  autoLockMinutes,
  onChangeAutoLockMinutes,
  onToggleBiometrics,
  onPersistEncryptedBundle,
  onLockNow,
  onSignOut,
  onDeleteAccount,
  onRequestExitGuest,
  onChangePassphrase,
  onSetOrChangeQuickPin,
  onRemoveQuickPin,
  onOpenLandingPage,
}) => {
  const { t, lang, lt } = useLocaleText();
  const { toastMessage, showToast, handleExecuteUndo, hasUndo } = useToast();
  const tzPrefs = useTimeZonePreferences();
  const pwaInstall = usePWAInstall();

  useEffect(() => {
    if (initialToastNotice) {
      showToast(initialToastNotice);
      onConsumeToastNotice?.();
    }
  }, [initialToastNotice, onConsumeToastNotice, showToast]);

  const [bootstrapReleased, setBootstrapReleased] = useState(false);
  const bootstrapBundle =
    !bootstrapReleased && isVaultEncrypted ? (getInitialVaultBundle?.() ?? null) : null;

  const latestBundleRef = useRef<VaultPlaintextBundle | null>(
    isVaultEncrypted
      ? {
          events: bootstrapBundle?.events ?? [],
          projects: bootstrapBundle?.projects ?? [],
          selectedProjectIds: bootstrapBundle?.selectedProjectIds ?? [],
          syncState: bootstrapBundle?.syncState,
          notificationPrefs: bootstrapBundle?.notificationPrefs,
          collabRooms: bootstrapBundle?.collabRooms,
        }
      : null
  );

  const handleEncryptedProjectsChange = useCallback(
    (nextProjects: ProjectItem[], nextSelectedIds: string[]) => {
      const nextBundle: VaultPlaintextBundle = {
        events: latestBundleRef.current?.events ?? [],
        projects: nextProjects,
        selectedProjectIds: nextSelectedIds,
        syncState: latestBundleRef.current?.syncState,
        notificationPrefs: latestBundleRef.current?.notificationPrefs,
        collabRooms: latestBundleRef.current?.collabRooms,
      };
      latestBundleRef.current = nextBundle;
      onPersistEncryptedBundle(nextBundle);
    },
    [onPersistEncryptedBundle]
  );

  const handleEncryptedEventsChange = useCallback(
    (nextEvents: CalendarEventItem[]) => {
      const nextBundle: VaultPlaintextBundle = {
        events: nextEvents,
        projects: latestBundleRef.current?.projects ?? [],
        selectedProjectIds: latestBundleRef.current?.selectedProjectIds ?? [],
        syncState: latestBundleRef.current?.syncState,
        notificationPrefs: latestBundleRef.current?.notificationPrefs,
        collabRooms: latestBundleRef.current?.collabRooms,
      };
      latestBundleRef.current = nextBundle;
      onPersistEncryptedBundle(nextBundle);
    },
    [onPersistEncryptedBundle]
  );

  const handleEncryptedSyncStateChange = useCallback(
    (nextSyncState: VaultExternalSyncState) => {
      const nextBundle: VaultPlaintextBundle = {
        events: latestBundleRef.current?.events ?? [],
        projects: latestBundleRef.current?.projects ?? [],
        selectedProjectIds: latestBundleRef.current?.selectedProjectIds ?? [],
        syncState: nextSyncState,
        notificationPrefs: latestBundleRef.current?.notificationPrefs,
        collabRooms: latestBundleRef.current?.collabRooms,
      };
      latestBundleRef.current = nextBundle;
      onPersistEncryptedBundle(nextBundle);
    },
    [onPersistEncryptedBundle]
  );

  const handleEncryptedNotificationPrefsChange = useCallback(
    (nextNotificationPrefs: NotificationEnginePreferences) => {
      const nextBundle: VaultPlaintextBundle = {
        events: latestBundleRef.current?.events ?? [],
        projects: latestBundleRef.current?.projects ?? [],
        selectedProjectIds: latestBundleRef.current?.selectedProjectIds ?? [],
        syncState: latestBundleRef.current?.syncState,
        notificationPrefs: nextNotificationPrefs,
        collabRooms: latestBundleRef.current?.collabRooms,
      };
      latestBundleRef.current = nextBundle;
      onPersistEncryptedBundle(nextBundle);
    },
    [onPersistEncryptedBundle]
  );

  const handleEncryptedCollabRoomsChange = useCallback(
    (nextCollabRooms: SavedCollabRoomItem[]) => {
      const nextBundle: VaultPlaintextBundle = {
        events: latestBundleRef.current?.events ?? [],
        projects: latestBundleRef.current?.projects ?? [],
        selectedProjectIds: latestBundleRef.current?.selectedProjectIds ?? [],
        syncState: latestBundleRef.current?.syncState,
        notificationPrefs: latestBundleRef.current?.notificationPrefs,
        collabRooms: nextCollabRooms,
      };
      latestBundleRef.current = nextBundle;
      onPersistEncryptedBundle(nextBundle);
    },
    [onPersistEncryptedBundle]
  );

  const vaultProjectsConfig = useMemo<VaultProjectsSyncConfig | undefined>(() => {
    if (!isVaultEncrypted) return undefined;
    const initialBundle = bootstrapReleased ? null : (getInitialVaultBundle?.() ?? null);
    return {
      isEncrypted: true,
      initialProjects: initialBundle?.projects ?? [],
      initialSelectedProjectIds: initialBundle?.selectedProjectIds ?? [],
      onEncryptedProjectsChange: handleEncryptedProjectsChange,
    };
  }, [bootstrapReleased, getInitialVaultBundle, handleEncryptedProjectsChange, isVaultEncrypted]);

  const vaultEventsConfig = useMemo<VaultEventsSyncConfig | undefined>(() => {
    if (!isVaultEncrypted) return undefined;
    const initialBundle = bootstrapReleased ? null : (getInitialVaultBundle?.() ?? null);
    return {
      isEncrypted: true,
      initialEvents: initialBundle?.events ?? [],
      onEncryptedEventsChange: handleEncryptedEventsChange,
    };
  }, [bootstrapReleased, getInitialVaultBundle, handleEncryptedEventsChange, isVaultEncrypted]);

  const vaultSyncConfig = useMemo<VaultSyncStateConfig | undefined>(() => {
    if (!isVaultEncrypted) return undefined;
    const initialBundle = bootstrapReleased ? null : (getInitialVaultBundle?.() ?? null);
    return {
      isEncrypted: true,
      initialSyncState: initialBundle?.syncState,
      onEncryptedSyncStateChange: handleEncryptedSyncStateChange,
    };
  }, [
    bootstrapReleased,
    getInitialVaultBundle,
    handleEncryptedSyncStateChange,
    isVaultEncrypted,
  ]);

  const vaultNotificationPrefsConfig = useMemo<VaultNotificationPrefsConfig | undefined>(() => {
    if (!isVaultEncrypted) return undefined;
    const initialBundle = bootstrapReleased ? null : (getInitialVaultBundle?.() ?? null);
    return {
      isEncrypted: true,
      initialPrefs: initialBundle?.notificationPrefs,
      onEncryptedPrefsChange: handleEncryptedNotificationPrefsChange,
    };
  }, [
    bootstrapReleased,
    getInitialVaultBundle,
    handleEncryptedNotificationPrefsChange,
    isVaultEncrypted,
  ]);

  const vaultCollabRoomsConfig = useMemo<VaultCollabRoomsConfig | undefined>(() => {
    if (!isVaultEncrypted) return undefined;
    const initialBundle = bootstrapReleased ? null : (getInitialVaultBundle?.() ?? null);
    return {
      isEncrypted: true,
      initialRooms: initialBundle?.collabRooms,
      onEncryptedRoomsChange: handleEncryptedCollabRoomsChange,
    };
  }, [
    bootstrapReleased,
    getInitialVaultBundle,
    handleEncryptedCollabRoomsChange,
    isVaultEncrypted,
  ]);

  const {
    projects,
    setProjects,
    selectedProjectId,
    setSelectedProjectId,
    selectedProjectIds,
    setSelectedProjectIds,
    isCompareMode,
    handleProjectClick,
    toggleProjectInComparison,
    toggleCompareMode,
    createProject,
    updateProject,
    deleteProject,
  } = useProjects(showToast, vaultProjectsConfig);

  const onExternalSyncedEventDeletedRef = useRef<((ev: CalendarEventItem) => void) | null>(null);
  const handleBeforeDeleteEvent = useCallback((ev: CalendarEventItem) => {
    onExternalSyncedEventDeletedRef.current?.(ev);
  }, []);

  const {
    events,
    setEvents,
    filteredEvents,
    selectedDateEvents,
    currentYear,
    currentMonth,
    selectedDate,
    selectedCategory,
    selectedEvent,
    setCurrentYear,
    setCurrentMonth,
    setSelectedDate,
    setSelectedCategory,
    setSelectedEvent,
    handlePrevMonth,
    handleNextMonth,
    handleToday,
    jumpToDate,
    handleMoveEventDate,
    handleUpdateTimeSlot,
    handleUpdateEventTimeZone,
    handleUpdateEventProject,
    handleUpdateEventLocation,
    handleCreateManualEvent,
    handleUpdateEventFields,
    handleImportEvents,
    handlePatchEventsLocations,
    clearProjectAssociation,
    handleDeleteEvent,
    handleToggleComplete,
    handleToggleChecklistItem,
    handleAddChecklistItem,
    handleUpdateChecklistItemText,
    handleDeleteChecklistItem,
    handleApplyAgentResponse,
    handleCreateEventFromVenue,
    handleCreateEventFromGroundedSuggestion,
    handleAutoRebalanceSchedule,
    applyEventsWithHistory,
    eventHistory,
  } = useCalendarEvents({
    showToast,
    selectedProjectId,
    selectedProjectIds,
    viewerTimeZone: tzPrefs.viewerTimeZone,
    vaultEventsConfig,
    onBeforeDeleteEvent: handleBeforeDeleteEvent,
  });

  const holidayPrefs = usePublicHolidays(
    tzPrefs.viewerTimeZone,
    currentYear,
    currentMonth,
    lang
  );

  const externalSync = useExternalCalendarSync({
    events,
    viewerTimeZone: tzPrefs.viewerTimeZone,
    applyEventsWithHistory,
    showToast,
    vaultSyncConfig,
  });
  onExternalSyncedEventDeletedRef.current = externalSync.recordLocalSyncedDeletion;

  const handleFocusEventFromNotification = useCallback(
    (targetEventId: string, targetDate?: string) => {
      const { masterId, occurrenceDate } = parseOccurrenceIdentity(targetEventId);
      const found = events.find((e) => e.id === targetEventId || e.id === masterId);
      const effectiveDate =
        targetDate && /^\d{4}-\d{2}-\d{2}$/.test(targetDate)
          ? targetDate
          : occurrenceDate || found?.date;

      if (effectiveDate) {
        jumpToDate(effectiveDate);
      }
      if (found) {
        setSelectedEvent(found);
      }
    },
    [events, jumpToDate, setSelectedEvent]
  );

  const handleCompleteEventFromNotification = useCallback(
    (targetEventId: string) => {
      const { masterId, occurrenceDate } = parseOccurrenceIdentity(targetEventId);
      const master = events.find((e) => e.id === masterId);
      if (!master) return;

      if (master.recurrence) {
        const occDate = occurrenceDate || master.date;
        const completedSet = new Set(
          master.completedDates || (master.isCompleted ? [master.date] : [])
        );
        if (completedSet.has(occDate)) return;
      } else if (master.isCompleted) {
        return;
      }

      handleToggleComplete(targetEventId);
    },
    [events, handleToggleComplete]
  );

  const reminders = useEventReminders({
    events,
    viewerTimeZone: tzPrefs.viewerTimeZone,
    vaultPrefsConfig: vaultNotificationPrefsConfig,
    onInAppReminder: (msg) => showToast(msg),
    onFocusEvent: handleFocusEventFromNotification,
    onCompleteEvent: handleCompleteEventFromNotification,
    onExecuteBackgroundSync: async () => {
      if (externalSync.stats.accountCount > 0) {
        await externalSync.syncAccounts();
      }
    },
  });
  const { reminderLeadMinutes, setReminderLeadMinutes } = reminders;

  // 앱 종료 상태에서 시스템 알림 클릭으로 진입한 딥링크(?focusEvent=...&date=...) 처리
  const handledUrlDeepLinkRef = useRef(false);
  useEffect(() => {
    if (handledUrlDeepLinkRef.current || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const focusEventId = params.get('focusEvent');
    if (!focusEventId) return;

    const focusDate = params.get('date') || undefined;
    const { masterId } = parseOccurrenceIdentity(focusEventId);
    const matched = events.find((e) => e.id === focusEventId || e.id === masterId);
    if (!matched && events.length === 0) {
      return;
    }

    handledUrlDeepLinkRef.current = true;
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete('focusEvent');
    cleanUrl.searchParams.delete('date');
    window.history.replaceState({}, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);

    handleFocusEventFromNotification(focusEventId, focusDate);
  }, [events, handleFocusEventFromNotification]);

  const handleImportSharedPassPayload = useCallback(
    (payload: SharedPassPayload, selectedSlotIndex?: number) => {
      const prevProjects = projects;
      const prevEvents = events;
      const prevSelectedIds = selectedProjectIds;
      const nowStamp = Date.now();

      if (payload.kind === 'event' && payload.event) {
        const baseItem = sharedEventToCalendarItem(payload.event);
        const chosenSlot =
          selectedSlotIndex !== undefined
            ? payload.event.proposedSlots?.[selectedSlotIndex]
            : undefined;

        let targetProjectId: string | undefined;
        let createdProject: ProjectItem | null = null;
        const projNameTrimmed = payload.event.projectName?.trim();
        if (projNameTrimmed) {
          const existingProj = projects.find(
            (p) => p.name.trim().toLowerCase() === projNameTrimmed.toLowerCase()
          );
          if (existingProj) {
            targetProjectId = existingProj.id;
          } else {
            const palette =
              LUXURY_PROJECT_COLORS[projects.length % LUXURY_PROJECT_COLORS.length];
            createdProject = {
              id: `proj-pass-${nowStamp}`,
              name: projNameTrimmed,
              color: palette.hex,
              status: 'active',
              createdAt: new Date().toISOString(),
            };
            targetProjectId = createdProject.id;
          }
        }

        const importedEvent: CalendarEventItem = {
          ...baseItem,
          id: `pass-evt-${nowStamp}-${Math.random().toString(36).slice(2, 6)}`,
          projectId: targetProjectId,
          ...(chosenSlot
            ? {
                date: chosenSlot.date,
                endDate: undefined,
                startTime: chosenSlot.startTime,
                endTime: chosenSlot.endTime,
                isAllDay: false,
              }
            : {}),
          checklist: baseItem.checklist?.map((chk, idx) => ({
            ...chk,
            id: `chk-pass-${nowStamp}-${idx}`,
          })),
        };

        if (createdProject) {
          setProjects((curr) => [...curr, createdProject!]);
        }
        const didRecord = applyEventsWithHistory((curr) => [...curr, importedEvent], {
          kind: 'import',
          label: lt(
            `브리핑 패스 일정 '${importedEvent.title}' 반영`,
            `Imported shared event '${importedEvent.title}'`,
            `ブリーフィングパスの予定「${importedEvent.title}」を反映`
          ),
          detail: `${importedEvent.date.slice(5)} ${
            importedEvent.isAllDay
              ? lt('종일', 'All Day', '終日')
              : `${importedEvent.startTime}~${importedEvent.endTime}`
          }`,
          targetEventId: importedEvent.id,
          targetEventTitle: importedEvent.title,
          focusDate: importedEvent.date,
        });
        setSelectedEvent(importedEvent);
        jumpToDate(importedEvent.date);

        const slotNote = chosenSlot
          ? lt(
              ` (${chosenSlot.date.slice(5)} ${chosenSlot.startTime} 확정 슬롯)`,
              ` (Confirmed ${chosenSlot.date.slice(5)} ${chosenSlot.startTime})`,
              `（${chosenSlot.date.slice(5)} ${chosenSlot.startTime} 確定枠）`
            )
          : '';
        showToast(
          lt(
            `브리핑 패스 일정 '${importedEvent.title}'${slotNote}을(를) 내 워크스페이스에 반영했습니다.`,
            `Added '${importedEvent.title}'${slotNote} from briefing pass to your workspace.`,
            `ブリーフィングパスの予定「${importedEvent.title}」${slotNote}をワークスペースに反映しました。`
          ),
          () => {
            setProjects(prevProjects);
            setSelectedProjectIds(prevSelectedIds);
            if (didRecord) {
              eventHistory.undoStep();
            } else {
              setEvents(prevEvents);
            }
          }
        );
        return;
      }

      if (payload.kind === 'project' && payload.project) {
        const pr = payload.project;
        const existingProj = projects.find(
          (p) =>
            p.name.trim().toLowerCase() === pr.name.trim().toLowerCase() ||
            (pr.code && p.code && p.code.trim().toLowerCase() === pr.code.trim().toLowerCase())
        );

        const palette =
          LUXURY_PROJECT_COLORS[projects.length % LUXURY_PROJECT_COLORS.length];
        const targetProject: ProjectItem = existingProj || {
          id: `proj-pass-${nowStamp}`,
          name: pr.name,
          code: pr.code,
          clientOrOrg: pr.clientOrOrg,
          description: pr.description,
          startDate: pr.startDate,
          endDate: pr.endDate,
          color: palette.hex,
          status: 'active',
          createdAt: new Date().toISOString(),
        };

        const importedEvents: CalendarEventItem[] = pr.events.map((ev, idx) => {
          const item = sharedEventToCalendarItem(ev);
          return {
            ...item,
            id: `pass-evt-${nowStamp}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
            projectId: targetProject.id,
            checklist: item.checklist?.map((chk, cIdx) => ({
              ...chk,
              id: `chk-pass-${nowStamp}-${idx}-${cIdx}`,
            })),
          };
        });

        if (!existingProj) {
          setProjects((curr) => [...curr, targetProject]);
        }
        let didRecord = false;
        if (importedEvents.length > 0) {
          didRecord = applyEventsWithHistory((curr) => [...curr, ...importedEvents], {
            kind: 'import',
            label: lt(
              `공유 프로젝트 '${pr.name}' 일정 반영 (${importedEvents.length}건)`,
              `Imported shared project '${pr.name}' (${importedEvents.length} events)`,
              `共有プロジェクト「${pr.name}」を反映（${importedEvents.length}件）`
            ),
            detail: importedEvents[0]
              ? lt(
                  `'${importedEvents[0].title}' 외`,
                  `'${importedEvents[0].title}' and more`,
                  `「${importedEvents[0].title}」ほか`
                )
              : undefined,
            focusDate: importedEvents[0]?.date || pr.startDate,
          });
        }
        setSelectedProjectId(targetProject.id);
        setSelectedCategory('전체');
        const anchorDate = importedEvents[0]?.date || pr.startDate;
        if (anchorDate) {
          jumpToDate(anchorDate);
        }
        if (importedEvents[0]) {
          setSelectedEvent(importedEvents[0]);
        }

        showToast(
          lt(
            `공유 프로젝트 '${pr.name}' 및 런시트 일정 ${importedEvents.length}건을 내 워크스페이스에 반영했습니다.`,
            `Added shared project '${pr.name}' with ${importedEvents.length} runsheet events.`,
            `共有プロジェクト「${pr.name}」と工程表${importedEvents.length}件をワークスペースに反映しました。`
          ),
          () => {
            setProjects(prevProjects);
            setSelectedProjectIds(prevSelectedIds);
            if (didRecord) {
              eventHistory.undoStep();
            } else {
              setEvents(prevEvents);
            }
          }
        );
      }
    },
    [
      applyEventsWithHistory,
      eventHistory,
      events,
      jumpToDate,
      lt,
      projects,
      selectedProjectIds,
      setEvents,
      setProjects,
      setSelectedCategory,
      setSelectedEvent,
      setSelectedProjectId,
      setSelectedProjectIds,
      showToast,
    ]
  );

  useEffect(() => {
    if (!pendingSharedImport) return;
    const queued = pendingSharedImport;
    onConsumePendingSharedImport?.();
    handleImportSharedPassPayload(queued.payload, queued.selectedSlotIndex);
  }, [handleImportSharedPassPayload, onConsumePendingSharedImport, pendingSharedImport]);

  const collab = useCollabWorkspace(tzPrefs.viewerTimeZone, vaultCollabRoomsConfig);

  const handleApplyProposalToWorkspace = useCallback(
    (params: {
      room: CollabRoomSnapshot;
      chosenSlot: CollabProposalSlot;
      linkedEventId?: string;
    }) => {
      const { room, chosenSlot, linkedEventId } = params;
      const savedEntry = collab.savedRooms.find((r) => r.roomId === room.roomId);
      const effectiveLinkedId = linkedEventId || savedEntry?.linkedEventId;
      const matchedLocalEvent = effectiveLinkedId
        ? events.find((e) => e.id === effectiveLinkedId)
        : undefined;

      if (matchedLocalEvent) {
        handleUpdateEventFields(
          matchedLocalEvent.id,
          {
            date: chosenSlot.date,
            endDate: undefined,
            startTime: chosenSlot.startTime,
            endTime: chosenSlot.endTime,
            timeZone: chosenSlot.timeZone,
            isAllDay: false,
          },
          lt(
            `협업 확정 시간대(${chosenSlot.date.slice(5)} ${chosenSlot.startTime})가 '${matchedLocalEvent.title}' 일정에 반영되었습니다.`,
            `Applied confirmed time (${chosenSlot.date.slice(5)} ${chosenSlot.startTime}) to '${matchedLocalEvent.title}'.`,
            `共同調整の確定時間（${chosenSlot.date.slice(5)} ${chosenSlot.startTime}）を「${matchedLocalEvent.title}」に反映しました。`
          )
        );
        jumpToDate(chosenSlot.date);
        return;
      }

      const nowStamp = Date.now();
      const targetProjId =
        selectedProjectId && selectedProjectId !== 'all'
          ? selectedProjectId
          : selectedProjectIds.length === 1
          ? selectedProjectIds[0]
          : undefined;

      const createdEvent: CalendarEventItem = {
        id: `collab-evt-${nowStamp}-${Math.random().toString(36).slice(2, 6)}`,
        title: room.title,
        date: chosenSlot.date,
        startTime: chosenSlot.startTime,
        endTime: chosenSlot.endTime,
        timeZone: chosenSlot.timeZone,
        isAllDay: false,
        category: room.category || '업무',
        location: room.location,
        content: room.subtitle,
        projectId: targetProjId,
      };

      const prevEvents = events;
      const didRecord = applyEventsWithHistory((curr) => [...curr, createdEvent], {
        kind: 'import',
        label: lt(
          `라이브 조율 확정 일정 '${createdEvent.title}' 반영`,
          `Added confirmed collab event '${createdEvent.title}'`,
          `共同調整確定予定「${createdEvent.title}」を反映`
        ),
        detail: `${chosenSlot.date.slice(5)} ${chosenSlot.startTime}~${chosenSlot.endTime}`,
        targetEventId: createdEvent.id,
        targetEventTitle: createdEvent.title,
        focusDate: createdEvent.date,
      });

      collab.upsertSavedRoom({
        roomId: room.roomId,
        kind: 'proposal',
        localTitle: room.title,
        isE2ee: room.isE2ee,
        linkedEventId: createdEvent.id,
        createdAt: room.createdAt,
        lastOpenedAt: new Date().toISOString(),
      });

      setSelectedEvent(createdEvent);
      jumpToDate(createdEvent.date);
      showToast(
        lt(
          `확정 일정 '${createdEvent.title}'(${chosenSlot.date.slice(5)} ${chosenSlot.startTime})이 내 캘린더에 등록되었습니다.`,
          `Confirmed event '${createdEvent.title}' (${chosenSlot.date.slice(5)} ${chosenSlot.startTime}) added to your calendar.`,
          `確定予定「${createdEvent.title}」（${chosenSlot.date.slice(5)} ${chosenSlot.startTime}）をカレンダーに登録しました。`
        ),
        () => {
          if (didRecord) {
            eventHistory.undoStep();
          } else {
            setEvents(prevEvents);
          }
        }
      );
    },
    [
      applyEventsWithHistory,
      collab,
      eventHistory,
      events,
      handleUpdateEventFields,
      jumpToDate,
      lt,
      selectedProjectId,
      selectedProjectIds,
      setEvents,
      setSelectedEvent,
      showToast,
    ]
  );

  const handlePullRunsheetToWorkspace = useCallback(
    (params: { room: CollabRoomSnapshot; linkedProjectId?: string }) => {
      const { room, linkedProjectId } = params;
      if (room.events.length === 0) {
        showToast(
          lt(
            '공동 런시트에 반영할 일정 항목이 없습니다.',
            'No events in this shared runsheet to import.',
            '共同工程表に反映できる予定がありません。'
          )
        );
        return;
      }

      const prevProjects = projects;
      const prevEvents = events;
      const prevSelectedIds = selectedProjectIds;
      const nowStamp = Date.now();

      const savedEntry = collab.savedRooms.find((r) => r.roomId === room.roomId);
      const effectiveProjId = linkedProjectId || savedEntry?.linkedProjectId;

      let targetProject =
        (effectiveProjId ? projects.find((p) => p.id === effectiveProjId) : undefined) ||
        projects.find(
          (p) => p.name.trim().toLowerCase() === room.title.trim().toLowerCase()
        );

      let createdNewProject = false;
      if (!targetProject) {
        const palette =
          LUXURY_PROJECT_COLORS[projects.length % LUXURY_PROJECT_COLORS.length];
        targetProject = {
          id: `proj-collab-${nowStamp}`,
          name: room.title,
          description: room.subtitle,
          color: palette.hex,
          status: 'active',
          createdAt: new Date().toISOString(),
        };
        createdNewProject = true;
      }

      const finalProjId = targetProject.id;
      let updatedCount = 0;
      let addedCount = 0;

      const didRecord = applyEventsWithHistory(
        (curr) => {
          const nextList = [...curr];
          for (let idx = 0; idx < room.events.length; idx++) {
            const sharedEv = room.events[idx];
            const existingIndex = nextList.findIndex(
              (localEv) =>
                (sharedEv.sourceLocalEventId && localEv.id === sharedEv.sourceLocalEventId) ||
                localEv.id === sharedEv.id
            );

            if (existingIndex >= 0) {
              const prevLocal = nextList[existingIndex];
              nextList[existingIndex] = {
                ...prevLocal,
                title: sharedEv.title,
                date: sharedEv.date,
                endDate: sharedEv.endDate,
                startTime: sharedEv.startTime,
                endTime: sharedEv.endTime,
                timeZone: sharedEv.timeZone,
                isAllDay: sharedEv.isAllDay,
                category: sharedEv.category,
                location: sharedEv.location ?? prevLocal.location,
                content: sharedEv.content ?? prevLocal.content,
                isCompleted: sharedEv.isCompleted,
                checklist: sharedEv.checklist.map((c) => ({
                  id: c.id,
                  text: c.text,
                  done: c.done,
                })),
              };
              updatedCount += 1;
            } else {
              nextList.push({
                id:
                  sharedEv.sourceLocalEventId &&
                  !nextList.some((item) => item.id === sharedEv.sourceLocalEventId)
                    ? sharedEv.sourceLocalEventId
                    : `collab-run-${nowStamp}-${idx}`,
                title: sharedEv.title,
                date: sharedEv.date,
                endDate: sharedEv.endDate,
                startTime: sharedEv.startTime,
                endTime: sharedEv.endTime,
                timeZone: sharedEv.timeZone,
                isAllDay: sharedEv.isAllDay,
                category: sharedEv.category,
                location: sharedEv.location,
                content: sharedEv.content,
                projectId: finalProjId,
                isCompleted: sharedEv.isCompleted,
                checklist: sharedEv.checklist.map((c) => ({
                  id: c.id,
                  text: c.text,
                  done: c.done,
                })),
              });
              addedCount += 1;
            }
          }
          return nextList;
        },
        {
          kind: 'import',
          label: lt(
            `라이브 공동 런시트 '${room.title}' 동기화`,
            `Synced live runsheet '${room.title}'`,
            `ライブ共同工程表「${room.title}」を同期`
          ),
          detail: lt(
            `갱신 ${updatedCount}건 · 신규 ${addedCount}건`,
            `${updatedCount} updated · ${addedCount} added`,
            `更新 ${updatedCount}件・新規 ${addedCount}件`
          ),
          focusDate: room.events[0]?.date,
        }
      );

      if (createdNewProject) {
        setProjects((curr) => [...curr, targetProject!]);
      }

      collab.upsertSavedRoom({
        roomId: room.roomId,
        kind: 'runsheet',
        localTitle: room.title,
        isE2ee: room.isE2ee,
        linkedProjectId: finalProjId,
        createdAt: room.createdAt,
        lastOpenedAt: new Date().toISOString(),
      });

      setSelectedProjectId(finalProjId);
      if (room.events[0]?.date) {
        jumpToDate(room.events[0].date);
      }

      showToast(
        lt(
          `공동 런시트 '${room.title}' 변경분(체크리스트·완료 상태)이 내 워크스페이스에 반영되었습니다.`,
          `Synced updates from shared runsheet '${room.title}' to your workspace.`,
          `共同工程表「${room.title}」の変更内容をワークスペースに反映しました。`
        ),
        () => {
          setProjects(prevProjects);
          setSelectedProjectIds(prevSelectedIds);
          if (didRecord) {
            eventHistory.undoStep();
          } else {
            setEvents(prevEvents);
          }
        }
      );
    },
    [
      applyEventsWithHistory,
      collab,
      eventHistory,
      events,
      jumpToDate,
      lt,
      projects,
      selectedProjectIds,
      setEvents,
      setProjects,
      setSelectedProjectId,
      setSelectedProjectIds,
      showToast,
    ]
  );

  const handleSyncYjsWorkspaceToLocalVault = useCallback(
    (params: {
      docId: string;
      view: CollaborativeSharePassView;
      linkedEventId?: string;
      linkedProjectId?: string;
      silent?: boolean;
    }) => {
      const { docId, view, linkedEventId, linkedProjectId, silent = false } = params;
      if (view.events.length === 0) {
        if (!silent) {
          showToast(
            lt(
              '공동편집 워크스페이스에 반영할 일정 항목이 없습니다.',
              'No events in collaborative workspace to sync.',
              '共同編集ワークスペースに反映できる予定がありません。'
            )
          );
        }
        return;
      }

      const savedEntry = collab.savedRooms.find((r) => r.roomId === docId);
      const effectiveLinkedEventId = linkedEventId || savedEntry?.linkedEventId;
      const effectiveLinkedProjectId = linkedProjectId || savedEntry?.linkedProjectId;

      let resolvedProjectId: string | undefined = effectiveLinkedProjectId;
      let createdNewProject: ProjectItem | null = null;

      if (view.kind === 'project') {
        const matchedProj =
          (effectiveLinkedProjectId
            ? projects.find((p) => p.id === effectiveLinkedProjectId)
            : undefined) ||
          projects.find(
            (p) => p.name.trim().toLowerCase() === view.title.trim().toLowerCase()
          );

        if (matchedProj) {
          resolvedProjectId = matchedProj.id;
        } else {
          const deterministicProjId = `proj-sp-${docId}`;
          const alreadyCreated = projects.find((p) => p.id === deterministicProjId);
          if (alreadyCreated) {
            resolvedProjectId = alreadyCreated.id;
          } else {
            const palette =
              LUXURY_PROJECT_COLORS[projects.length % LUXURY_PROJECT_COLORS.length];
            createdNewProject = {
              id: deterministicProjId,
              name: view.title,
              code: view.projectCode,
              clientOrOrg: view.clientOrOrg,
              description: view.subtitle || undefined,
              startDate: view.startDate,
              endDate: view.endDate,
              color: palette.hex,
              status: 'active',
              createdAt: new Date().toISOString(),
            };
            resolvedProjectId = createdNewProject.id;
          }
        }
      } else if (!resolvedProjectId) {
        resolvedProjectId =
          selectedProjectId && selectedProjectId !== 'all'
            ? selectedProjectId
            : selectedProjectIds.length === 1
            ? selectedProjectIds[0]
            : undefined;
      }

      const reconcileEventsList = (
        curr: CalendarEventItem[]
      ): { nextList: CalendarEventItem[]; updatedCount: number; addedCount: number } => {
        let updatedCount = 0;
        let addedCount = 0;
        let mutated = false;
        const nextList = [...curr];

        for (let idx = 0; idx < view.events.length; idx++) {
          const sharedEv = view.events[idx];
          const deterministicId = `sp-sync-${docId}-${sharedEv.id}`;
          const existingIndex = nextList.findIndex(
            (localEv) =>
              (idx === 0 && effectiveLinkedEventId && localEv.id === effectiveLinkedEventId) ||
              (sharedEv.sourceLocalEventId && localEv.id === sharedEv.sourceLocalEventId) ||
              localEv.id === deterministicId ||
              localEv.id === sharedEv.id
          );

          const nextChecklist = sharedEv.checklist.map((c) => ({
            id: c.id,
            text: c.text,
            done: c.done,
          }));

          if (existingIndex >= 0) {
            const prevLocal = nextList[existingIndex];
            const prevChkJson = JSON.stringify(prevLocal.checklist || []);
            const nextChkJson = JSON.stringify(nextChecklist);
            const nextLoc = sharedEv.location || prevLocal.location;
            const nextAddr = sharedEv.locationAddress || prevLocal.locationAddress;
            const nextContent =
              sharedEv.content !== undefined && sharedEv.content !== ''
                ? sharedEv.content
                : prevLocal.content;

            const hasDiff =
              prevLocal.title !== sharedEv.title ||
              prevLocal.date !== sharedEv.date ||
              (prevLocal.endDate || undefined) !== (sharedEv.endDate || undefined) ||
              prevLocal.startTime !== sharedEv.startTime ||
              prevLocal.endTime !== sharedEv.endTime ||
              prevLocal.timeZone !== sharedEv.timeZone ||
              Boolean(prevLocal.isAllDay) !== Boolean(sharedEv.isAllDay) ||
              prevLocal.category !== sharedEv.category ||
              prevLocal.location !== nextLoc ||
              prevLocal.locationAddress !== nextAddr ||
              prevLocal.content !== nextContent ||
              Boolean(prevLocal.isCompleted) !== Boolean(sharedEv.isCompleted) ||
              prevChkJson !== nextChkJson;

            if (hasDiff) {
              nextList[existingIndex] = {
                ...prevLocal,
                title: sharedEv.title,
                date: sharedEv.date,
                endDate: sharedEv.endDate,
                startTime: sharedEv.startTime,
                endTime: sharedEv.endTime,
                timeZone: sharedEv.timeZone,
                isAllDay: sharedEv.isAllDay,
                category: sharedEv.category,
                location: nextLoc,
                locationAddress: nextAddr,
                locationLat: sharedEv.locationLat ?? prevLocal.locationLat,
                locationLng: sharedEv.locationLng ?? prevLocal.locationLng,
                content: nextContent,
                isCompleted: sharedEv.isCompleted,
                checklist: nextChecklist,
              };
              updatedCount += 1;
              mutated = true;
            }
          } else {
            const preferredNewId =
              sharedEv.sourceLocalEventId &&
              !nextList.some((item) => item.id === sharedEv.sourceLocalEventId)
                ? sharedEv.sourceLocalEventId
                : deterministicId;
            nextList.push({
              id: preferredNewId,
              title: sharedEv.title,
              date: sharedEv.date,
              endDate: sharedEv.endDate,
              startTime: sharedEv.startTime,
              endTime: sharedEv.endTime,
              timeZone: sharedEv.timeZone,
              isAllDay: sharedEv.isAllDay,
              category: sharedEv.category,
              location: sharedEv.location,
              locationAddress: sharedEv.locationAddress,
              locationLat: sharedEv.locationLat,
              locationLng: sharedEv.locationLng,
              content: sharedEv.content || undefined,
              projectId: resolvedProjectId,
              isCompleted: sharedEv.isCompleted,
              checklist: nextChecklist,
            });
            addedCount += 1;
            mutated = true;
          }
        }

        return {
          nextList: mutated ? nextList : curr,
          updatedCount,
          addedCount,
        };
      };

      if (silent) {
        if (createdNewProject) {
          setProjects((curr) =>
            curr.some((p) => p.id === createdNewProject!.id)
              ? curr
              : [...curr, createdNewProject!]
          );
        }
        setEvents((curr) => reconcileEventsList(curr).nextList);
        return;
      }

      const prevProjects = projects;
      const prevEvents = events;
      const prevSelectedIds = selectedProjectIds;

      if (createdNewProject) {
        setProjects((curr) =>
          curr.some((p) => p.id === createdNewProject!.id)
            ? curr
            : [...curr, createdNewProject!]
        );
      }

      let summaryUpdated = 0;
      let summaryAdded = 0;
      const didRecord = applyEventsWithHistory(
        (curr) => {
          const res = reconcileEventsList(curr);
          summaryUpdated = res.updatedCount;
          summaryAdded = res.addedCount;
          return res.nextList;
        },
        {
          kind: 'import',
          label: lt(
            `E2EE 공동편집 '${view.title}' 캘린더 반영`,
            `Synced E2EE SharePass '${view.title}'`,
            `E2EE共同編集「${view.title}」をカレンダーに反映`
          ),
          detail: lt(
            `갱신 ${summaryUpdated}건 · 신규 ${summaryAdded}건`,
            `${summaryUpdated} updated · ${summaryAdded} added`,
            `更新 ${summaryUpdated}件・新規 ${summaryAdded}件`
          ),
          focusDate: view.events[0]?.date,
        }
      );

      if (savedEntry) {
        collab.upsertSavedRoom({
          ...savedEntry,
          localTitle: view.title || savedEntry.localTitle,
          linkedEventId: effectiveLinkedEventId,
          linkedProjectId:
            view.kind === 'project' ? resolvedProjectId : effectiveLinkedProjectId,
          lastOpenedAt: new Date().toISOString(),
        });
      }

      if (view.kind === 'project' && resolvedProjectId) {
        setSelectedProjectId(resolvedProjectId);
      }
      if (view.events[0]?.date) {
        jumpToDate(view.events[0].date);
      }

      showToast(
        lt(
          `E2EE 공동편집 '${view.title}' 변경분이 내 암호화 워크스페이스에 반영되었습니다.`,
          `Synced E2EE updates for '${view.title}' to your encrypted workspace.`,
          `E2EE共同編集「${view.title}」の変更内容をワークスペースに反映しました。`
        ),
        () => {
          setProjects(prevProjects);
          setSelectedProjectIds(prevSelectedIds);
          if (didRecord) {
            eventHistory.undoStep();
          } else {
            setEvents(prevEvents);
          }
        }
      );
    },
    [
      applyEventsWithHistory,
      collab,
      eventHistory,
      events,
      jumpToDate,
      lt,
      projects,
      selectedProjectId,
      selectedProjectIds,
      setEvents,
      setProjects,
      setSelectedProjectId,
      setSelectedProjectIds,
      showToast,
    ]
  );

  useEffect(() => {
    if (!pendingCollabAction) return;
    const action = pendingCollabAction;
    onConsumePendingCollabAction?.();

    const nowIso = new Date().toISOString();
    if (action.kind === 'save_only') {
      collab.upsertSavedRoom({
        roomId: action.invite.roomId,
        kind: 'proposal',
        localTitle: lt(
          `협업 룸 (${action.invite.roomId.slice(-6)})`,
          `Collab Room (${action.invite.roomId.slice(-6)})`,
          `コラボルーム (${action.invite.roomId.slice(-6)})`
        ),
        isE2ee: Boolean(action.invite.roomKeyBase64Url),
        roomKeyBase64Url: action.invite.roomKeyBase64Url,
        createdAt: nowIso,
        lastOpenedAt: nowIso,
      });
      return;
    }

    if (action.kind === 'save_sharepass_crdt') {
      const existing = collab.savedRooms.find((r) => r.roomId === action.invite.docId);
      collab.upsertSavedRoom({
        roomId: action.invite.docId,
        kind: 'sharepass-crdt',
        shareKind: existing?.shareKind || 'event',
        localTitle:
          existing?.localTitle ||
          lt(
            `E2EE 공동편집 패스 (${action.invite.docId.slice(-6)})`,
            `E2EE SharePass (${action.invite.docId.slice(-6)})`,
            `E2EE共同編集パス (${action.invite.docId.slice(-6)})`
          ),
        isE2ee: true,
        roomKeyBase64Url: action.invite.masterKeyB64u,
        linkedEventId: existing?.linkedEventId,
        linkedProjectId: existing?.linkedProjectId,
        autoSyncToVault: existing?.autoSyncToVault ?? false,
        createdAt: existing?.createdAt || nowIso,
        lastOpenedAt: nowIso,
      });
      return;
    }

    if (action.kind === 'sync_sharepass_crdt') {
      const existing = collab.savedRooms.find((r) => r.roomId === action.invite.docId);
      collab.upsertSavedRoom({
        roomId: action.invite.docId,
        kind: 'sharepass-crdt',
        shareKind: action.view.kind,
        localTitle:
          action.view.title || lt('E2EE 공동편집 패스', 'E2EE SharePass', 'E2EE共同編集パス'),
        isE2ee: true,
        roomKeyBase64Url: action.invite.masterKeyB64u,
        linkedEventId: existing?.linkedEventId,
        linkedProjectId: existing?.linkedProjectId,
        autoSyncToVault: existing?.autoSyncToVault ?? true,
        createdAt: existing?.createdAt || nowIso,
        lastOpenedAt: nowIso,
      });
      handleSyncYjsWorkspaceToLocalVault({
        docId: action.invite.docId,
        view: action.view,
        linkedEventId: existing?.linkedEventId,
        linkedProjectId: existing?.linkedProjectId,
        silent: false,
      });
      return;
    }

    if (action.kind === 'import_proposal') {
      collab.upsertSavedRoom({
        roomId: action.invite.roomId,
        kind: 'proposal',
        localTitle: action.room.title,
        isE2ee: action.room.isE2ee,
        roomKeyBase64Url: action.invite.roomKeyBase64Url,
        createdAt: action.room.createdAt,
        lastOpenedAt: nowIso,
      });
      handleApplyProposalToWorkspace({
        room: action.room,
        chosenSlot: action.chosenSlot,
      });
      return;
    }

    if (action.kind === 'import_runsheet') {
      collab.upsertSavedRoom({
        roomId: action.invite.roomId,
        kind: 'runsheet',
        localTitle: action.room.title,
        isE2ee: action.room.isE2ee,
        roomKeyBase64Url: action.invite.roomKeyBase64Url,
        createdAt: action.room.createdAt,
        lastOpenedAt: nowIso,
      });
      handlePullRunsheetToWorkspace({
        room: action.room,
      });
    }
  }, [
    collab,
    handleApplyProposalToWorkspace,
    handlePullRunsheetToWorkspace,
    handleSyncYjsWorkspaceToLocalVault,
    onConsumePendingCollabAction,
    pendingCollabAction,
  ]);

  const workspaceViewModels = useCalendarEventViewModels({
    events,
    projects,
    viewerTimeZone: tzPrefs.viewerTimeZone,
  });
  const workspaceViewModelsRef = useRef(workspaceViewModels);
  workspaceViewModelsRef.current = workspaceViewModels;

  const isWorkspaceEmpty = events.length === 0 && projects.length === 0;
  const hasSampleData = useMemo(
    () => projects.some(isSampleProjectItem) || events.some(isSampleEventItem),
    [projects, events]
  );

  const sampleSnapshotRef = useRef<{
    projects: ProjectItem[];
    events: CalendarEventItem[];
    selectedProjectIds: string[];
    selectedDate: string;
  } | null>(null);
  sampleSnapshotRef.current = { projects, events, selectedProjectIds, selectedDate };

  const handleLoadSampleData = useCallback(() => {
    const snap = sampleSnapshotRef.current;
    if (!snap) return;
    const prevProjects = snap.projects;
    const prevEvents = snap.events;
    const prevSelectedIds = snap.selectedProjectIds;
    const dataset = createSampleWorkspaceDataset(snap.selectedDate);

    setProjects((curr) => {
      const userOnly = curr.filter((p) => !isSampleProjectItem(p));
      return [...dataset.projects, ...userOnly];
    });
    const didRecord = applyEventsWithHistory(
      (curr) => {
        const userOnly = curr.filter((e) => !isSampleEventItem(e));
        return [...dataset.events, ...userOnly];
      },
      {
        kind: 'import',
        label: lt(
          `샘플 일정 불러오기 (${dataset.events.length}건)`,
          `Load sample events (${dataset.events.length})`,
          `サンプル予定を読み込み（${dataset.events.length}件）`
        ),
        detail: lt(
          '가상 장소 기반 샘플 일정 반영',
          'Sample schedule with mock venues applied',
          'サンプル予定を反映'
        ),
        focusDate: dataset.focusDate,
      }
    );
    setSelectedProjectId('all');
    setSelectedCategory('전체');
    jumpToDate(dataset.focusDate);

    showToast(
      lt(
        '가상 장소 기반 샘플 데이터를 불러왔습니다.',
        'Loaded sample schedule data.',
        'サンプル予定データを読み込みました。'
      ),
      () => {
        setProjects(prevProjects);
        setSelectedProjectIds(prevSelectedIds);
        if (didRecord) {
          eventHistory.undoStep();
        } else {
          setEvents(prevEvents);
        }
      }
    );
  }, [
    applyEventsWithHistory,
    eventHistory,
    setProjects,
    setEvents,
    setSelectedProjectId,
    setSelectedCategory,
    jumpToDate,
    lt,
    showToast,
    setSelectedProjectIds,
  ]);

  const handleClearSampleData = useCallback(() => {
    const prevProjects = projects;
    const prevEvents = events;
    const prevSelectedIds = selectedProjectIds;
    const sampleCount = prevEvents.filter(isSampleEventItem).length;

    setProjects((curr) => curr.filter((p) => !isSampleProjectItem(p)));
    const didRecord = applyEventsWithHistory((curr) => curr.filter((e) => !isSampleEventItem(e)), {
      kind: 'delete',
      label: lt('샘플 일정 일괄 비우기', 'Clear all sample events', 'サンプル予定を一括削除'),
      detail:
        sampleCount > 0
          ? lt(
              `샘플 일정 ${sampleCount}건 제거`,
              `Removed ${sampleCount} sample events`,
              `サンプル予定 ${sampleCount}件を削除`
            )
          : undefined,
    });
    setSelectedEvent((curr) => (curr && isSampleEventItem(curr) ? null : curr));

    showToast(
      lt(
        '샘플 데이터를 모두 비웠습니다.',
        'Cleared all sample data.',
        'サンプルデータをすべて削除しました。'
      ),
      () => {
        setProjects(prevProjects);
        setSelectedProjectIds(prevSelectedIds);
        if (didRecord) {
          eventHistory.undoStep();
        } else {
          setEvents(prevEvents);
        }
      }
    );
  }, [
    applyEventsWithHistory,
    eventHistory,
    projects,
    events,
    selectedProjectIds,
    setProjects,
    setEvents,
    setSelectedEvent,
    lt,
    showToast,
    setSelectedProjectIds,
  ]);

  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectItem | null>(null);
  const [isProjectManagementOpen, setIsProjectManagementOpen] = useState(false);

  const [shareTarget, setShareTarget] = useState<ShareModalTarget | null>(null);
  const [previewSharedPayload, setPreviewSharedPayload] = useState<SharedPassPayload | null>(null);

  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [hasOpenedSidebar, setHasOpenedSidebar] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  useEffect(() => {
    if (isSidebarOpen) {
      setHasOpenedSidebar(true);
    }
  }, [isSidebarOpen]);
  const mobileWorkspaceRef = useRef<HTMLDivElement>(null);
  const mobileDrawerRef = useRef<HTMLDivElement>(null);
  const mobileDrawerScrimRef = useRef<HTMLDivElement>(null);
  const mobileDrawerHandleRef = useRef<HTMLButtonElement>(null);

  useMobileDrawerGesture({
    isOpen: isSidebarOpen,
    onOpenChange: setIsSidebarOpen,
    workspaceRef: mobileWorkspaceRef,
    drawerRef: mobileDrawerRef,
    scrimRef: mobileDrawerScrimRef,
    handleRef: mobileDrawerHandleRef,
  });

  const [composerSeed, setComposerSeed] = useState<EventComposerSeed | null>(null);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isExternalSyncHubOpen, setIsExternalSyncHubOpen] = useState(false);
  const [isNotificationSettingsOpen, setIsNotificationSettingsOpen] = useState(false);
  const [isCollabHubOpen, setIsCollabHubOpen] = useState(false);
  const [activeCollabRoom, setActiveCollabRoom] = useState<ActiveCollabRoomState | null>(null);
  const [activeYjsWorkspace, setActiveYjsWorkspace] = useState<ActiveYjsWorkspaceState | null>(null);
  const [historyOpenTick, setHistoryOpenTick] = useState(0);
  const [externalPromptRequest, setExternalPromptRequest] = useState<{
    id: number;
    prompt: string;
    autoSend?: boolean;
  } | null>(null);
  const paletteIcsInputRef = useRef<HTMLInputElement>(null);

  const [legalDrawer, setLegalDrawer] = useState<LegalDrawerState>({
    isOpen: false,
    tab: 'disclaimer',
  });

  const [apiSettingsModal, setApiSettingsModal] = useState<ApiSettingsModalState>({
    isOpen: false,
    alertMessage: null,
  });

  useEffect(() => {
    return subscribeCloudKeyUnauthorized((evt) => {
      const displayMessage =
        evt.message === CLOUD_KEY_EXPIRED_MESSAGE
          ? lt(
              CLOUD_KEY_EXPIRED_MESSAGE,
              'Your API key has expired or lacks permission. Please enter a new key.',
              'APIキーの有効期限が切れているか権限がありません。再入力してください。'
            )
          : evt.message;
      setApiSettingsModal({
        isOpen: true,
        alertMessage: displayMessage,
      });
      showToast(displayMessage);
    });
  }, [lt, showToast]);

  const handleOpenCreateEvent = useCallback(
    (seedOverrides?: Partial<EventComposerSeed>) => {
      const defaultProjId =
        selectedProjectId && selectedProjectId !== 'all'
          ? selectedProjectId
          : selectedProjectIds.length === 1
          ? selectedProjectIds[0]
          : undefined;
      const defaultCat =
        selectedCategory && selectedCategory !== '전체' ? selectedCategory : undefined;

      setComposerSeed({
        date: selectedDate,
        projectId: defaultProjId,
        category: defaultCat,
        ...seedOverrides,
      });
    },
    [selectedDate, selectedProjectId, selectedProjectIds, selectedCategory]
  );

  const handleOpenCreateEventFromSlot = useCallback(
    (date: string, startTime?: string, endTime?: string) => {
      handleOpenCreateEvent({
        date,
        startTime,
        endTime,
        isAllDay: false,
      });
    },
    [handleOpenCreateEvent]
  );

  // 초기 마운트 완료 후 부트스트랩 평문 번들 참조 즉시 해제 및 언마운트(잠금/종료) 시 latestBundleRef 명시적 해제
  useEffect(() => {
    if (isVaultEncrypted && !latestBundleRef.current) {
      latestBundleRef.current = {
        events,
        projects,
        selectedProjectIds,
        syncState: externalSync.syncState,
        notificationPrefs: reminders.prefs,
        collabRooms: collab.savedRooms,
      };
    }

    const releaseTimerId = window.setTimeout(() => {
      setBootstrapReleased(true);
      onConsumeInitialVaultBundle?.();
    }, 0);

    return () => {
      window.clearTimeout(releaseTimerId);
      latestBundleRef.current = null;
      sampleSnapshotRef.current = null;
    };
  }, [isVaultEncrypted, onConsumeInitialVaultBundle]);

  // 자리 비움 자동 잠금 타이머 (로컬 계정 AES-256-GCM 활성 시에만 작동 — 게스트 모드 제외)
  useEffect(() => {
    if (isGuestMode || !isVaultEncrypted || autoLockMinutes <= 0) return;

    const timeoutMs = autoLockMinutes * 60 * 1000;
    let lastActivityAt = Date.now();
    let lastReset = lastActivityAt;
    let timerId: ReturnType<typeof setTimeout> = setTimeout(onLockNow, timeoutMs);

    const resetTimer = () => {
      const now = Date.now();
      lastActivityAt = now;
      if (now - lastReset < 2000) return;
      lastReset = now;
      clearTimeout(timerId);
      timerId = setTimeout(onLockNow, timeoutMs);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastActivityAt >= timeoutMs) {
        clearTimeout(timerId);
        onLockNow();
      }
    };

    window.addEventListener('pointerdown', resetTimer, { passive: true });
    window.addEventListener('keydown', resetTimer, { passive: true });
    window.addEventListener('mousemove', resetTimer, { passive: true });
    window.addEventListener('touchstart', resetTimer, { passive: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearTimeout(timerId);
      window.removeEventListener('pointerdown', resetTimer);
      window.removeEventListener('keydown', resetTimer);
      window.removeEventListener('mousemove', resetTimer);
      window.removeEventListener('touchstart', resetTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [autoLockMinutes, isGuestMode, isVaultEncrypted, onLockNow]);

  const selectedEventHasConflict = useMemo(() => {
    if (!selectedEvent) return false;
    const selectedVm =
      workspaceViewModels.byEventId.get(selectedEvent.id) ??
      workspaceViewModels.getViewModel(selectedEvent);
    return hasEventConflict(selectedVm.projectedEvent, workspaceViewModels.projectedEvents);
  }, [selectedEvent, workspaceViewModels]);

  const handleSelectCalendarEvent = useCallback(
    (ev: CalendarEventItem) => {
      setSelectedEvent(ev);
      const vm =
        workspaceViewModelsRef.current.byEventId.get(ev.id) ??
        workspaceViewModelsRef.current.getViewModel(ev);
      setSelectedDate(vm.timing.localDate);
    },
    [setSelectedEvent, setSelectedDate]
  );

  const handleSelectSingleProjectWithJump = useCallback(
    (projId: string | 'all') => {
      setSelectedProjectId(projId);
      if (projId !== 'all') {
        const targetDate = resolveProjectFocusDate({
          projectId: projId,
          projects,
          events,
          viewerTimeZone: tzPrefs.viewerTimeZone,
          viewMode,
          currentYear,
          currentMonth,
          selectedDate,
        });
        if (targetDate) {
          jumpToDate(targetDate);
        }
        setSelectedEvent((curr) => (curr && curr.projectId !== projId ? null : curr));
      }
    },
    [
      currentMonth,
      currentYear,
      events,
      jumpToDate,
      projects,
      selectedDate,
      setSelectedEvent,
      setSelectedProjectId,
      tzPrefs.viewerTimeZone,
      viewMode,
    ]
  );

  const handleSelectProjectTab = useCallback(
    (id: string, multiModifier = false) => {
      const isMulti = isCompareMode || multiModifier;
      if (!isMulti) {
        const isTogglingOff =
          selectedProjectIds.length === 1 && selectedProjectIds[0] === id;
        handleProjectClick(id, false);
        if (!isTogglingOff) {
          const targetDate = resolveProjectFocusDate({
            projectId: id,
            projects,
            events,
            viewerTimeZone: tzPrefs.viewerTimeZone,
            viewMode,
            currentYear,
            currentMonth,
            selectedDate,
          });
          if (targetDate) {
            jumpToDate(targetDate);
          }
          setSelectedEvent((curr) => (curr && curr.projectId !== id ? null : curr));
        }
        return;
      }

      const alreadySelected = selectedProjectIds.includes(id);
      handleProjectClick(id, multiModifier);
      if (!alreadySelected && selectedProjectIds.length === 0) {
        const targetDate = resolveProjectFocusDate({
          projectId: id,
          projects,
          events,
          viewerTimeZone: tzPrefs.viewerTimeZone,
          viewMode,
          currentYear,
          currentMonth,
          selectedDate,
        });
        if (targetDate) {
          jumpToDate(targetDate);
        }
      }
    },
    [
      currentMonth,
      currentYear,
      events,
      handleProjectClick,
      isCompareMode,
      jumpToDate,
      projects,
      selectedDate,
      selectedProjectIds,
      setSelectedEvent,
      tzPrefs.viewerTimeZone,
      viewMode,
    ]
  );

  const handleShareEvent = useCallback((ev: CalendarEventItem) => {
    setShareTarget({ kind: 'event', event: ev });
  }, []);

  const handleLaunchE2eeSharePass = useCallback(
    async (payload: SharedPassPayload, target: ShareModalTarget) => {
      try {
        const linkedEventId = target.kind === 'event' ? target.event.id : undefined;
        const linkedProjectId = target.kind === 'project' ? target.project.id : undefined;

        const { createE2eeSharePassWorkspace } = await import(
          './services/sharePassWorkspaceClient'
        );
        const { docId, masterKeyB64u, inviteUrl, record } =
          await createE2eeSharePassWorkspace({
            payload,
            host: {
              participantId: collab.profile.participantId,
              displayName: collab.profile.displayName,
              colorHex: collab.profile.colorHex,
              timeZone: tzPrefs.viewerTimeZone,
            },
            linkedEventId,
            linkedProjectId,
          });

        collab.upsertSavedRoom(record);
        try {
          await navigator.clipboard.writeText(inviteUrl);
        } catch {
          // ignore clipboard restrictions
        }

        setShareTarget(null);
        setIsCollabHubOpen(false);
        setActiveYjsWorkspace({
          docId,
          masterKeyB64u,
          linkedEventId,
          linkedProjectId,
        });
        showToast(
          lt(
            '실시간 E2EE 공동편집 스페이스가 개설되었으며 영지식 암호화 링크(#sk)가 복사되었습니다.',
            'Real-time E2EE collaborative workspace opened and encrypted link (#sk) copied.',
            'リアルタイムE2EE共同編集スペースを開設し、暗号化リンク(#sk)をコピーしました。'
          )
        );
      } catch (err: unknown) {
        showToast(
          err instanceof Error && err.message
            ? err.message
            : lt(
                '실시간 E2EE 공동편집 스페이스 개설 중 오류가 발생했습니다.',
                'Failed to create real-time E2EE collaborative workspace.',
                'E2EE共同編集スペースの作成中にエラーが発生しました。'
              )
        );
      }
    },
    [collab, lt, showToast, tzPrefs.viewerTimeZone]
  );

  const handleLaunchLiveCollabFromShareModal = useCallback(
    async (target: ShareModalTarget, proposedSlots: SharedProposedSlot[]) => {
      try {
        if (target.kind === 'event') {
          const ev = target.event;
          const startMin = timeToMinutes(ev.startTime || '10:00');
          const endMin = timeToMinutes(ev.endTime || '11:00');
          const durationMinutes = ev.isAllDay
            ? 60
            : Math.max(30, endMin > startMin ? endMin - startMin : 60);

          const { record, inviteUrl } = await collab.createProposalRoom({
            title: ev.title,
            subtitle: ev.content,
            location: ev.location,
            category: ev.category,
            durationMinutes,
            isE2ee: true,
            linkedEventId: ev.id,
            existingEvents: events,
            seedEvent: ev,
            customSlots:
              proposedSlots.length > 0
                ? proposedSlots.map((s) => ({
                    date: s.date,
                    startTime: s.startTime,
                    endTime: s.endTime,
                    label: s.label,
                  }))
                : undefined,
          });

          try {
            await navigator.clipboard.writeText(inviteUrl);
          } catch {
            // ignore clipboard permission errors
          }

          setShareTarget(null);
          setActiveCollabRoom({
            roomId: record.roomId,
            roomKeyBase64Url: record.roomKeyBase64Url,
            hostSecret: record.hostSecret,
            linkedEventId: record.linkedEventId,
          });
          showToast(
            lt(
              '종단간 암호화(E2EE) 시간대 조율 룸이 개설되어 초대 링크가 복사되었습니다.',
              'E2EE time proposal room opened and invite link copied.',
              'E2EE日程調整ルームを開設し、招待リンクをコピーしました。'
            )
          );
          return;
        }

        const proj = target.project;
        const projEvents = events.filter((e) => e.projectId === proj.id);
        const { record, inviteUrl } = await collab.createRunsheetRoom({
          title: proj.name,
          subtitle: proj.description,
          project: proj,
          events: projEvents.length > 0 ? projEvents : filteredEvents,
          isE2ee: true,
        });

        try {
          await navigator.clipboard.writeText(inviteUrl);
        } catch {
          // ignore
        }

        setShareTarget(null);
        setActiveCollabRoom({
          roomId: record.roomId,
          roomKeyBase64Url: record.roomKeyBase64Url,
          hostSecret: record.hostSecret,
          linkedProjectId: record.linkedProjectId,
        });
        showToast(
          lt(
            '실시간 공동 런시트 룸이 개설되어 초대 링크가 복사되었습니다.',
            'Live shared runsheet room opened and invite link copied.',
            'ライブ共同工程表ルームを開設し、招待リンクをコピーしました。'
          )
        );
      } catch (err: unknown) {
        showToast(
          err instanceof Error && err.message
            ? err.message
            : lt(
                '실시간 협업 룸 개설 중 오류가 발생했습니다.',
                'Failed to open live collaboration room.',
                'ライブ共同編集ルームの作成中にエラーが発生しました。'
              )
        );
      }
    },
    [collab, events, filteredEvents, lt, showToast]
  );

  const emptyGuideText = useMemo(
    () =>
      getEmptyCalendarGuideText({
        scope: viewMode === 'agenda' ? 'day' : viewMode,
        selectedProjectId,
        comparedProjectCount: selectedProjectIds.length,
        selectedCategory,
        totalFilteredCount: filteredEvents.length,
        locale: lang,
      }),
    [
      viewMode,
      selectedProjectId,
      selectedProjectIds.length,
      selectedCategory,
      filteredEvents.length,
      lang,
    ]
  );

  const syncYearMonthFromDate = useCallback(
    (dateStr: string) => {
      const [y, m] = dateStr.split('-').map(Number);
      if (!Number.isNaN(y) && !Number.isNaN(m)) {
        setCurrentYear(y);
        setCurrentMonth(m - 1);
      }
    },
    [setCurrentYear, setCurrentMonth]
  );

  const handlePrev = useCallback(() => {
    if (viewMode === 'month' || viewMode === 'ops') {
      handlePrevMonth();
      return;
    }
    const offset = viewMode === 'week' ? -7 : -1;
    const newDate = addDays(selectedDate, offset);
    setSelectedDate(newDate);
    syncYearMonthFromDate(newDate);
  }, [viewMode, handlePrevMonth, selectedDate, setSelectedDate, syncYearMonthFromDate]);

  const handleNext = useCallback(() => {
    if (viewMode === 'month' || viewMode === 'ops') {
      handleNextMonth();
      return;
    }
    const offset = viewMode === 'week' ? 7 : 1;
    const newDate = addDays(selectedDate, offset);
    setSelectedDate(newDate);
    syncYearMonthFromDate(newDate);
  }, [viewMode, handleNextMonth, selectedDate, setSelectedDate, syncYearMonthFromDate]);

  const handleImportIcsFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const defaultProjId =
          selectedProjectId && selectedProjectId !== 'all'
            ? selectedProjectId
            : selectedProjectIds.length === 1
            ? selectedProjectIds[0]
            : undefined;

        const parsed = parseIcsContent(text, {
          existingEvents: events,
          defaultProjectId: defaultProjId,
          viewerTimeZone: tzPrefs.viewerTimeZone,
        });

        if (parsed.events.length === 0) {
          showToast(
            parsed.skippedDuplicates > 0
              ? lt(
                  `중복 일정 ${parsed.skippedDuplicates}건을 제외하여 새로 추가할 일정이 없습니다.`,
                  `No new events added (${parsed.skippedDuplicates} duplicates skipped).`,
                  `重複予定 ${parsed.skippedDuplicates}件を除外したため、新規追加はありません。`
                )
              : lt(
                  '파일에서 가져올 수 있는 표준 일정(VEVENT)을 찾지 못했습니다.',
                  'No valid calendar events (VEVENT) found in the file.',
                  'ファイル内に読み込み可能な予定(VEVENT)が見つかりませんでした。'
                )
          );
          return;
        }

        const dupSuffix =
          parsed.skippedDuplicates > 0
            ? lt(
                ` (중복 ${parsed.skippedDuplicates}건 제외)`,
                ` (${parsed.skippedDuplicates} duplicates skipped)`,
                `（重複 ${parsed.skippedDuplicates}件除外）`
              )
            : '';
        handleImportEvents(
          parsed.events,
          lt(
            `'${file.name}'에서 일정 ${parsed.events.length}건을 가져왔습니다.${dupSuffix}`,
            `Imported ${parsed.events.length} events from '${file.name}'.${dupSuffix}`,
            `「${file.name}」から予定 ${parsed.events.length}件を読み込みました。${dupSuffix}`
          )
        );
      } catch (err: unknown) {
        showToast(
          err instanceof Error && err.message
            ? err.message
            : lt(
                'ICS 일정 파일을 읽는 중 오류가 발생했습니다.',
                'Failed to read ICS calendar file.',
                'ICSファイルの読み込み中にエラーが発生しました。'
              )
        );
      }
    },
    [events, handleImportEvents, lt, selectedProjectId, selectedProjectIds, showToast, tzPrefs.viewerTimeZone]
  );

  const handleExportWorkspaceJson = useCallback(() => {
    downloadWorkspaceBackupFile(events, projects);
    showToast(
      lt(
        `프로젝트 ${projects.length}개 · 일정 ${events.length}건 통합 백업(.json) 파일이 다운로드되었습니다.`,
        `Downloaded backup (.json) with ${projects.length} projects & ${events.length} events.`,
        `プロジェクト ${projects.length}件・予定 ${events.length}件のバックアップ(.json)をダウンロードしました。`
      )
    );
  }, [events, lt, projects, showToast]);

  const handleImportWorkspaceJsonFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const restored = parseWorkspaceBackupJson(text);
        const prevProjects = projects;
        const prevEvents = events;
        const prevSelectedIds = selectedProjectIds;

        if (restored.projects.length > 0) {
          setProjects(restored.projects);
        }
        const didRecord = applyEventsWithHistory(restored.events, {
          kind: 'import',
          label: lt(
            `백업 파일 복원 (${restored.events.length}건)`,
            `Restore backup (${restored.events.length} events)`,
            `バックアップ復元 (${restored.events.length}件)`
          ),
          detail: lt(
            `'${file.name}' 워크스페이스 복원`,
            `Restored from '${file.name}'`,
            `「${file.name}」から復元`
          ),
          focusDate: restored.events[0]?.date,
        });
        setSelectedProjectId('all');
        setSelectedCategory('전체');
        setSelectedEvent(restored.events[0] || null);
        if (restored.events[0]?.date) {
          jumpToDate(restored.events[0].date);
        }

        showToast(
          lt(
            `백업 파일에서 프로젝트 ${restored.projects.length}개 · 일정 ${restored.events.length}건을 복원했습니다.`,
            `Restored ${restored.projects.length} projects & ${restored.events.length} events from backup.`,
            `バックアップからプロジェクト ${restored.projects.length}件・予定 ${restored.events.length}件を復元しました。`
          ),
          () => {
            setProjects(prevProjects);
            setSelectedProjectIds(prevSelectedIds);
            if (didRecord) {
              eventHistory.undoStep();
            } else {
              setEvents(prevEvents);
            }
          }
        );
      } catch (err: unknown) {
        showToast(
          err instanceof Error && err.message
            ? err.message
            : lt(
                '백업 JSON 파일 복원 중 오류가 발생했습니다.',
                'Failed to restore workspace JSON backup.',
                'バックアップJSONの復元中にエラーが発生しました。'
              )
        );
      }
    },
    [
      applyEventsWithHistory,
      eventHistory,
      events,
      jumpToDate,
      lt,
      projects,
      selectedProjectIds,
      setEvents,
      setProjects,
      setSelectedCategory,
      setSelectedEvent,
      setSelectedProjectId,
      setSelectedProjectIds,
      showToast,
    ]
  );

  const handleRequestReverseMilestones = useCallback(
    (customPrompt?: string) => {
      const activeProj =
        selectedProjectId && selectedProjectId !== 'all'
          ? projects.find((p) => p.id === selectedProjectId)
          : selectedProjectIds.length === 1
          ? projects.find((p) => p.id === selectedProjectIds[0])
          : undefined;

      const anchorDate = activeProj?.endDate || activeProj?.startDate || selectedDate;
      const subjectLabel =
        activeProj?.name || lt('본 행사', 'Main Event', '本イベント');
      const resolvedPrompt =
        customPrompt ||
        lt(
          `'${subjectLabel}' 개최일(${anchorDate})을 D-Day로 잡고 D-30, D-14, D-7, D-3, D-1 핵심 역산 준비 공정 일정과 각 단계별 사전 체크리스트를 캘린더에 일괄 설계해서 등록해 줘.`,
          `Set '${subjectLabel}' on ${anchorDate} as D-Day and generate & add D-30, D-14, D-7, D-3, and D-1 reverse-scheduled milestone events with preparation checklists.`,
          `「${subjectLabel}」の開催日（${anchorDate}）をD-Dayとして、D-30・D-14・D-7・D-3・D-1の逆算準備工程とチェックリストを一括設計して登録してください。`
        );

      setIsSidebarOpen(true);
      setExternalPromptRequest({
        id: Date.now(),
        prompt: resolvedPrompt,
        autoSend: true,
      });
    },
    [lt, projects, selectedDate, selectedProjectId, selectedProjectIds]
  );

  const [deleteModalState, setDeleteModalState] = useState<DeleteModalState>({
    isOpen: false,
    title: '',
    itemName: '',
    itemType: '일정',
    onConfirm: () => {},
  });

  const requestDeleteEvent = useCallback(
    (eventId: string) => {
      const { masterId, occurrenceDate } = parseOccurrenceIdentity(eventId);
      const target = events.find((e) => e.id === masterId);
      if (!target) return;

      const isRecurring = Boolean(target.recurrence);
      const resolvedOccDate =
        occurrenceDate ||
        (selectedEvent && resolveMasterEventId(selectedEvent.id) === masterId
          ? selectedEvent.occurrenceDate || selectedEvent.date
          : undefined) ||
        target.date;

      setDeleteModalState({
        isOpen: true,
        title: isRecurring
          ? lt('반복 일정 삭제 확인', 'Delete Recurring Event', '繰り返し予定の削除')
          : lt('일정 삭제 확인', 'Delete Event', '予定の削除'),
        itemName: target.title,
        itemType: '일정',
        isRecurringSeries: isRecurring,
        occurrenceDateLabel: isRecurring ? resolvedOccDate : undefined,
        onConfirmSingleOccurrence: isRecurring
          ? () => {
              handleDeleteEvent(
                `${masterId}${RECURRENCE_OCCURRENCE_SEP}${resolvedOccDate}`,
                'single'
              );
            }
          : undefined,
        onConfirm: () => {
          handleDeleteEvent(masterId, 'all');
        },
      });
    },
    [events, handleDeleteEvent, lt, selectedEvent]
  );

  const requestDeleteProject = useCallback(
    (project: ProjectItem) => {
      setDeleteModalState({
        isOpen: true,
        title: lt('프로젝트 삭제 확인', 'Delete Project', 'プロジェクトの削除'),
        itemName: project.name,
        itemType: '프로젝트',
        isRecurringSeries: false,
        occurrenceDateLabel: undefined,
        onConfirmSingleOccurrence: undefined,
        onConfirm: () => {
          deleteProject(project.id);
          clearProjectAssociation(project.id);
        },
      });
    },
    [clearProjectAssociation, deleteProject, lt]
  );

  const handleQuickAiPromptForDate = useCallback(
    (dateStr: string) => {
      const m = parseInt(dateStr.slice(5, 7), 10);
      const d = parseInt(dateStr.slice(8, 10), 10);
      const localizedDay = formatLocalizedDate(dateStr, lang, { month: 'short', day: 'numeric' });
      setIsSidebarOpen(true);
      showToast(
        lt(
          `좌측 컨시어지 대화창에 "${m}월 ${d}일 오전 10시 일정"처럼 음성이나 텍스트로 지시해 보세요.`,
          `Try typing or speaking in the concierge panel, e.g. "${localizedDay} 10:00 AM meeting".`,
          `左側のコンシェルジュに「${m}月${d}日 午前10時の予定」のように音声やテキストで指示してみてください。`
        )
      );
    },
    [lang, lt, showToast]
  );

  const hasBlockingOverlay =
    Boolean(composerSeed) ||
    isCommandPaletteOpen ||
    isExternalSyncHubOpen ||
    isNotificationSettingsOpen ||
    isCollabHubOpen ||
    Boolean(activeCollabRoom) ||
    Boolean(activeYjsWorkspace) ||
    Boolean(externalSync.pendingOutboundPlan) ||
    Boolean(selectedEvent && viewMode !== 'agenda' && viewMode !== 'ops') ||
    isProjectModalOpen ||
    isProjectManagementOpen ||
    Boolean(shareTarget) ||
    Boolean(previewSharedPayload) ||
    legalDrawer.isOpen ||
    apiSettingsModal.isOpen ||
    deleteModalState.isOpen;

  useGlobalKeyboardShortcuts({
    isVaultEncrypted: !isGuestMode && isVaultEncrypted,
    onLockNow,
    onReturnToIntroGate: isGuestMode ? onRequestExitGuest : onSignOut,
    onUndo: eventHistory.undoStep,
    onRedo: eventHistory.redoStep,
    hasBlockingOverlay,
    setIsCommandPaletteOpen,
    onOpenCreateEvent: handleOpenCreateEvent,
    onToday: handleToday,
    setViewMode,
    setHistoryOpenTick,
    setIsExternalSyncHubOpen,
    setIsNotificationSettingsOpen,
    setIsCollabHubOpen,
  });

  return (
    <CalendarEventViewModelsProvider value={workspaceViewModels}>
      <EventHistoryProvider value={eventHistory}>
        <div className="flex flex-col h-[100dvh] w-full max-w-full overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)] font-sans antialiased transition-colors duration-150">
      <input
        ref={paletteIcsInputRef}
        type="file"
        accept=".ics,text/calendar"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) {
            void handleImportIcsFile(file);
          }
        }}
      />

      {/* 1. 최상단 네비게이션 헤더 */}
      <TitleBar
        currentYear={currentYear}
        currentMonth={currentMonth}
        selectedDate={selectedDate}
        isSidebarOpen={isSidebarOpen}
        onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
        onPrev={handlePrev}
        onNext={handleNext}
        onToday={handleToday}
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
        onOpenCreateEvent={() => handleOpenCreateEvent()}
        timeZoneSlot={
          <TimeZoneControl
            now={tzPrefs.now}
            viewerMeta={tzPrefs.viewerMeta}
            viewerClock={tzPrefs.viewerClock}
            secondaryMeta={tzPrefs.secondaryMeta}
            secondaryClock={tzPrefs.secondaryClock}
            secondaryDiffLabel={tzPrefs.secondaryDiffLabel}
            isManualPrimary={tzPrefs.isManualPrimary}
            onSelectSecondaryTimeZone={(tz) => {
              tzPrefs.setSecondaryTimeZone(tz);
              showToast(
                tz
                  ? lt(
                      '글로벌 보조 시간대(듀얼 타임라인 축)가 활성화되었습니다.',
                      'Dual time zone axis enabled.',
                      'デュアル時間帯軸を有効にしました。'
                    )
                  : lt(
                      '보조 시간대 표시가 해제되었습니다.',
                      'Secondary time zone cleared.',
                      '補助時間帯表示を解除しました。'
                    )
              );
            }}
            onSelectPrimaryTimeZone={(tz) => {
              tzPrefs.setManualViewerTimeZone(tz);
              if (tz) {
                showToast(
                  lt(
                    '기준 시간대가 수동 전환되었습니다.',
                    'Primary time zone updated.',
                    '基準時間帯を切り替えました。'
                  )
                );
              }
            }}
            onResetPrimaryToSystem={() => {
              tzPrefs.resetViewerTimeZoneToSystem();
              showToast(
                lt(
                  '기기 현재 위치 시간대 자동 감지로 복원되었습니다.',
                  'Restored automatic device time zone.',
                  '端末の自動時間帯検出に戻しました。'
                )
              );
            }}
            onSwapTimeZones={() => {
              tzPrefs.swapPrimaryAndSecondary();
              showToast(
                lt(
                  '기준 시간대와 보조 시간대를 맞바꿨습니다.',
                  'Swapped primary and secondary time zones.',
                  '基準時間帯と補助時間帯を入れ替えました。'
                )
              );
            }}
          />
        }
        settingsSlot={
          <WorkspaceSettingsPopover
            reminderLeadMinutes={reminderLeadMinutes}
            onChangeReminderLeadMinutes={(lead) => {
              void setReminderLeadMinutes(lead);
              showToast(
                lead === 0
                  ? lt(
                      '임박 일정 로컬 알림이 해제되었습니다.',
                      'Local event reminders turned off.',
                      '予定ローカル通知をオフにしました。'
                    )
                  : lt(
                      `일정 시작 ${lead}분 전 로컬 알림이 활성화되었습니다.`,
                      `Local reminder set for ${lead}m before events.`,
                      `予定開始 ${lead}分前のローカル通知を有効にしました。`
                    )
              );
            }}
            notificationSummaryLabel={reminders.summaryLabel}
            onOpenNotificationSettings={() => setIsNotificationSettingsOpen(true)}
            onOpenExternalSync={() => setIsExternalSyncHubOpen(true)}
            syncedAccountCount={externalSync.stats.accountCount}
            syncConflictCount={externalSync.stats.conflictCount}
            isExternalSyncing={externalSync.isSyncing}
            onOpenApiSettings={() =>
              setApiSettingsModal({ isOpen: true, alertMessage: null })
            }
            onOpenCollabHub={() => setIsCollabHubOpen(true)}
            collabRoomCount={collab.savedRooms.length}
            externalHistoryOpenRequest={historyOpenTick}
            currentYear={currentYear}
            currentMonth={currentMonth}
            selectedDate={selectedDate}
            viewMode={viewMode}
            events={filteredEvents}
            projects={projects}
            selectedProjectIds={selectedProjectIds}
            selectedCategory={selectedCategory}
            onImportIcsFile={(file) => void handleImportIcsFile(file)}
            onExportWorkspaceJson={handleExportWorkspaceJson}
            onImportWorkspaceJsonFile={(file) => void handleImportWorkspaceJsonFile(file)}
            onOpenLegalDrawer={(tab) => setLegalDrawer({ isOpen: true, tab })}
            onOpenLandingPage={onOpenLandingPage}
            holidayPrefs={holidayPrefs}
            onPwaInstalled={() =>
              showToast(
                lt(
                  '오프라인 현장 앱 설치가 완료되었습니다.',
                  'Offline field app installed.',
                  'オフラインアプリのインストールが完了しました。'
                )
              )
            }
            showToast={showToast}
          />
        }
        vaultSlot={
          <VaultControlMenu
            isGuestMode={isGuestMode}
            accountUsername={accountUsername}
            hasQuickPin={hasQuickPin}
            quickPinLength={quickPinLength}
            isBiometricEnabled={isBiometricEnabled}
            isBiometricHardwareAvailable={isBiometricHardwareAvailable}
            autoLockMinutes={autoLockMinutes}
            onChangeAutoLockMinutes={(mins) => {
              onChangeAutoLockMinutes(mins);
              showToast(
                mins === 0
                  ? lt('자동 잠금이 해제되었습니다.', 'Auto-lock disabled.', '自動ロックを解除しました。')
                  : lt(
                      `${mins}분 자리 비움 시 자동 잠금됩니다.`,
                      `Auto-locks after ${mins}m of inactivity.`,
                      `${mins}分間操作がないと自動ロックされます。`
                    )
              );
            }}
            onToggleBiometrics={async (enable) => {
              await onToggleBiometrics(enable);
              showToast(
                enable
                  ? lt(
                      '생체 인증(Face ID · Touch ID · 지문) 빠른 잠금 해제가 활성화되었습니다.',
                      'Biometric quick unlock enabled.',
                      '生体認証クイックロック解除を有効にしました。'
                    )
                  : lt(
                      '생체 인증 잠금 해제가 해제되었습니다.',
                      'Biometric quick unlock disabled.',
                      '生体認証ロック解除を無効にしました。'
                    )
              );
            }}
            onLockNow={onLockNow}
            onSignOut={onSignOut}
            onDeleteAccount={onDeleteAccount}
            onRequestExitGuest={onRequestExitGuest}
            onChangePassphrase={async (newPassphrase) => {
              await onChangePassphrase(newPassphrase);
              showToast(
                lt(
                  '마스터 암호가 안전하게 변경되었습니다.',
                  'Passphrase updated securely.',
                  'パスフレーズを安全に変更しました。'
                )
              );
            }}
            onSetOrChangeQuickPin={async (pin, pinLen) => {
              await onSetOrChangeQuickPin(pin, pinLen);
              showToast(
                lt(
                  '빠른 PIN이 안전하게 설정되었습니다.',
                  'Quick PIN updated securely.',
                  'クイックPINを安全に設定しました。'
                )
              );
            }}
            onRemoveQuickPin={() => {
              onRemoveQuickPin();
              showToast(
                lt('빠른 PIN이 해제되었습니다.', 'Quick PIN removed.', 'クイックPINを解除しました。')
              );
            }}
            hasSampleData={isGuestMode ? hasSampleData : false}
            onLoadSampleData={isGuestMode ? handleLoadSampleData : undefined}
            onClearSampleData={isGuestMode ? handleClearSampleData : undefined}
          />
        }
      />

      {/* 1-2. 프로젝트 및 분류 통합 헤어라인 바 (다중 비교 지원) */}
      <ProjectSelectorBar
        projects={projects}
        events={events}
        selectedProjectId={selectedProjectId}
        selectedProjectIds={selectedProjectIds}
        isCompareMode={isCompareMode}
        onSelectProject={setSelectedProjectId}
        onProjectClick={handleSelectProjectTab}
        onToggleProjectInComparison={toggleProjectInComparison}
        onToggleCompareMode={toggleCompareMode}
        onJumpToDate={jumpToDate}
        selectedCategory={selectedCategory}
        onSelectCategory={setSelectedCategory}
        onOpenCreateProject={() => {
          setEditingProject(null);
          setIsProjectModalOpen(true);
        }}
        onOpenManageProject={() => setIsProjectManagementOpen(true)}
        onShareProject={(proj) => setShareTarget({ kind: 'project', project: proj })}
      />

      {/* 2. 메인 워크스페이스 */}
      <div ref={mobileWorkspaceRef} className="flex-1 min-h-0 flex overflow-hidden relative">
        {/* 모바일(< md) 좌측 하단 엄지 영역 드로워 진입 그립 핸들 (탭 또는 우측 드래그로 열기) */}
        <button
          ref={mobileDrawerHandleRef}
          type="button"
          onClick={() => setIsSidebarOpen(true)}
          aria-label={lt('일정 컨시어지 대화창 열기', 'Open Schedule Concierge', 'コンシェルジュを開く')}
          title={lt(
            '일정 컨시어지 열기 (오른쪽으로 스와이프)',
            'Open Concierge (Swipe right)',
            'コンシェルジュを開く（右へスワイプ）'
          )}
          className={`md:hidden fixed left-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-[28] h-11 pl-1.5 pr-2 rounded-r-xl bg-[var(--bg-elevated)]/90 backdrop-blur-md border border-l-0 border-[var(--border-subtle)] shadow-[0_8px_24px_rgba(0,0,0,0.45)] flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] active:scale-95 transition-[transform,opacity,visibility] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer select-none touch-pan-y ${
            isSidebarOpen
              ? '-translate-x-full opacity-0 invisible pointer-events-none'
              : 'translate-x-0 opacity-100 visible pointer-events-auto'
          }`}
        >
          <span
            aria-hidden="true"
            className="w-[2.5px] h-4 rounded-full bg-[var(--text-muted)]/60"
          />
          <PanelLeftOpen className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
        </button>

        {/* 모바일(< md) 드로워 뒷배경 스크림 (페이드 인/아웃 + 스와이프 닫기 지원) */}
        <div
          ref={mobileDrawerScrimRef}
          onClick={() => setIsSidebarOpen(false)}
          aria-hidden="true"
          className={`md:hidden fixed inset-x-0 top-11 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-[35] bg-black/55 backdrop-blur-[2px] transition-[opacity,visibility] duration-[340ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isSidebarOpen
              ? 'opacity-100 visible pointer-events-auto'
              : 'opacity-0 invisible pointer-events-none'
          }`}
        />

        <div
          ref={mobileDrawerRef}
          inert={!isSidebarOpen ? true : undefined}
          aria-hidden={!isSidebarOpen}
          className={`shrink-0 flex overflow-hidden will-change-transform max-md:touch-pan-y max-md:fixed max-md:left-0 max-md:top-11 max-md:bottom-[calc(3.5rem+env(safe-area-inset-bottom))] max-md:z-40 max-md:w-[min(88vw,400px)] max-md:shadow-[20px_0_48px_-12px_rgba(0,0,0,0.72)] max-md:transition-[transform,visibility] max-md:duration-[340ms] max-md:ease-[cubic-bezier(0.22,1,0.36,1)] md:transition-[width] md:duration-[340ms] md:ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isSidebarOpen
              ? 'max-md:translate-x-0 max-md:visible max-md:pointer-events-auto md:w-[400px] lg:w-[440px]'
              : 'max-md:-translate-x-full max-md:invisible max-md:pointer-events-none md:w-0 md:pointer-events-none'
          }`}
        >
          <div
            className={`w-full md:w-[400px] lg:w-[440px] h-full shrink-0 md:transition-[transform,opacity] md:duration-[340ms] md:ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isSidebarOpen
                ? 'md:translate-x-0 md:opacity-100'
                : 'md:-translate-x-5 md:opacity-0'
            }`}
          >
            {hasOpenedSidebar && (
              <React.Suspense
                fallback={
                  <div className="w-full h-full bg-[var(--bg-surface)] flex items-center justify-center text-xs text-[var(--text-muted)]">
                    {lt('컨시어지 불러오는 중...', 'Loading concierge...', 'コンシェルジュを読み込み中...')}
                  </div>
                }
              >
                <AiChatSidebar
                  currentYear={currentYear}
                  selectedDate={selectedDate}
                  viewerTimeZone={tzPrefs.viewerTimeZone}
                  existingEvents={selectedProjectIds.length >= 2 ? filteredEvents : events}
                  selectedEvent={selectedEvent}
                  onApplyResponse={(res) => {
                    if (res.actionType === 'QUERY_EVENTS') {
                      setViewMode('agenda');
                      if (typeof window !== 'undefined' && window.innerWidth < 768) {
                        setIsSidebarOpen(false);
                      }
                    }
                    handleApplyAgentResponse(res);
                  }}
                  onPatchEventsLocations={handlePatchEventsLocations}
                  onCreateEventFromVenue={handleCreateEventFromVenue}
                  onAddGroundedSuggestion={handleCreateEventFromGroundedSuggestion}
                  onJumpToDate={(date) => {
                    jumpToDate(date);
                    if (typeof window !== 'undefined' && window.innerWidth < 768) {
                      setIsSidebarOpen(false);
                    }
                  }}
                  onUpdateTimeSlot={handleUpdateTimeSlot}
                  showToast={showToast}
                  projects={projects}
                  selectedProjectId={selectedProjectId}
                  selectedProjectIds={selectedProjectIds}
                  externalPromptRequest={externalPromptRequest}
                  onConsumeExternalPrompt={() => setExternalPromptRequest(null)}
                  onCloseMobile={() => setIsSidebarOpen(false)}
                />
              </React.Suspense>
            )}
          </div>
        </div>

        <main className="flex-1 min-w-0 h-full flex flex-col overflow-hidden bg-[var(--bg-surface)] transition-colors duration-150">
          {viewMode === 'month' && (
            <div className="flex-1 h-full overflow-hidden flex flex-col">
              <React.Suspense
                fallback={
                  <div className="flex-1 bg-[var(--bg-canvas)] flex items-center justify-center text-xs text-[var(--text-muted)]">
                    {lt('월간 캘린더 불러오는 중...', 'Loading month view...', '月間ビューを読み込み中...')}
                  </div>
                }
              >
                <MonthGridView
                  currentYear={currentYear}
                  currentMonth={currentMonth}
                  selectedDate={selectedDate}
                  selectedEvent={selectedEvent}
                  events={filteredEvents}
                  viewerTimeZone={tzPrefs.viewerTimeZone}
                  holidaysByDate={holidayPrefs.holidaysByDate}
                  showHolidayCountryCode={holidayPrefs.activeCountries.length > 1}
                  projects={projects}
                  comparedProjectIds={selectedProjectIds}
                  onSelectDate={setSelectedDate}
                  onSelectEvent={handleSelectCalendarEvent}
                  onMoveEventDate={handleMoveEventDate}
                  onOpenCreateEvent={(date) => handleOpenCreateEvent({ date })}
                />
              </React.Suspense>
            </div>
          )}

          {viewMode === 'week' && (
            <div className="flex-1 h-full overflow-hidden flex flex-col">
              <React.Suspense
                fallback={
                  <div className="flex-1 bg-[var(--bg-canvas)] flex items-center justify-center text-xs text-[var(--text-muted)]">
                    {lt('주간 캘린더 불러오는 중...', 'Loading week view...', '週間ビューを読み込み中...')}
                  </div>
                }
              >
                <WeekGridView
                  selectedDate={selectedDate}
                  events={filteredEvents}
                  selectedEvent={selectedEvent}
                  viewerTimeZone={tzPrefs.viewerTimeZone}
                  viewerShortCode={tzPrefs.viewerMeta.shortCode}
                  secondaryTimeZone={tzPrefs.secondaryTimeZone}
                  secondaryShortCode={tzPrefs.secondaryMeta?.shortCode}
                  holidaysByDate={holidayPrefs.holidaysByDate}
                  showHolidayCountryCode={holidayPrefs.activeCountries.length > 1}
                  projects={projects}
                  comparedProjectIds={selectedProjectIds}
                  onSelectDate={setSelectedDate}
                  onSelectEvent={handleSelectCalendarEvent}
                  onMoveEventDate={handleMoveEventDate}
                  onOpenCreateEvent={handleOpenCreateEventFromSlot}
                />
              </React.Suspense>
            </div>
          )}

          {viewMode === 'agenda' && (
            <div className="flex-1 h-full overflow-hidden flex flex-col">
              <React.Suspense
                fallback={
                  <div className="flex-1 bg-[var(--bg-canvas)] flex items-center justify-center text-xs text-[var(--text-muted)]">
                    {lt('일간 일정 불러오는 중...', 'Loading day agenda...', '日間ビューを読み込み中...')}
                  </div>
                }
              >
                <DayAgendaView
                  selectedDate={selectedDate}
                  events={selectedDateEvents}
                  selectedEvent={selectedEvent}
                  viewerTimeZone={tzPrefs.viewerTimeZone}
                  secondaryTimeZone={tzPrefs.secondaryTimeZone}
                  holidaysByDate={holidayPrefs.holidaysByDate}
                  showHolidayCountryCode={holidayPrefs.activeCountries.length > 1}
                  projects={projects}
                  comparedProjectIds={selectedProjectIds}
                  onUpdateProject={handleUpdateEventProject}
                  onUpdateTimeZone={handleUpdateEventTimeZone}
                  onUpdateLocation={handleUpdateEventLocation}
                  onUpdateEventFields={handleUpdateEventFields}
                  onAddChecklistItem={handleAddChecklistItem}
                  onUpdateChecklistItemText={handleUpdateChecklistItemText}
                  onDeleteChecklistItem={handleDeleteChecklistItem}
                  onOpenCreateEvent={handleOpenCreateEventFromSlot}
                  onSelectEvent={setSelectedEvent}
                  onDeleteEvent={requestDeleteEvent}
                  onToggleComplete={handleToggleComplete}
                  onToggleChecklistItem={handleToggleChecklistItem}
                  onMoveEventDate={handleMoveEventDate}
                  onQuickAiPromptForDate={handleQuickAiPromptForDate}
                  onShareEvent={handleShareEvent}
                  onAutoRebalanceDate={(date) => {
                    handleAutoRebalanceSchedule(date);
                  }}
                />
              </React.Suspense>
            </div>
          )}

          {viewMode === 'ops' && (
            <div className="flex-1 h-full overflow-hidden flex flex-col">
              <React.Suspense
                fallback={
                  <div className="flex-1 bg-[var(--bg-canvas)] flex items-center justify-center text-xs text-[var(--text-muted)]">
                    {lt(
                      '공정 런시트 불러오는 중...',
                      'Loading operations runsheet...',
                      '工程表を読み込み中...'
                    )}
                  </div>
                }
              >
                <OperationsRunsheetView
                  events={filteredEvents}
                  selectedDate={selectedDate}
                  selectedDateEvents={selectedDateEvents}
                  selectedEvent={selectedEvent}
                  viewerTimeZone={tzPrefs.viewerTimeZone}
                  projects={projects}
                  selectedProjectId={selectedProjectId}
                  comparedProjectIds={selectedProjectIds}
                  emptyGuideText={emptyGuideText}
                  isWorkspaceEmpty={isWorkspaceEmpty}
                  onLoadSampleData={isGuestMode ? handleLoadSampleData : undefined}
                  onSelectDate={(date) => {
                    setSelectedDate(date);
                    syncYearMonthFromDate(date);
                  }}
                  onSelectEvent={setSelectedEvent}
                  onDeleteEvent={requestDeleteEvent}
                  onToggleComplete={handleToggleComplete}
                  onToggleChecklistItem={handleToggleChecklistItem}
                  onUpdateProject={handleUpdateEventProject}
                  onUpdateTimeZone={handleUpdateEventTimeZone}
                  onUpdateLocation={handleUpdateEventLocation}
                  onUpdateEventFields={handleUpdateEventFields}
                  onAddChecklistItem={handleAddChecklistItem}
                  onUpdateChecklistItemText={handleUpdateChecklistItemText}
                  onDeleteChecklistItem={handleDeleteChecklistItem}
                  onOpenCreateEvent={(date) => handleOpenCreateEvent({ date })}
                  onShareEvent={handleShareEvent}
                  onQuickAiPromptForDate={handleQuickAiPromptForDate}
                  onRequestReverseMilestones={(prompt) => handleRequestReverseMilestones(prompt)}
                />
              </React.Suspense>
            </div>
          )}
        </main>
      </div>

      {/* 2-2. 모바일 엄지 영역 하단 고정 네비게이션 바 (< md) */}
      <nav
        aria-label={lt('모바일 캘린더 뷰 전환 및 일정 등록', 'Mobile Calendar Navigation', 'モバイルカレンダーナビゲーション')}
        className="md:hidden shrink-0 min-h-14 pb-[env(safe-area-inset-bottom)] bg-[var(--bg-surface)]/95 backdrop-blur-xl border-t border-[var(--border-subtle)] grid grid-cols-5 items-center px-1.5 z-30 select-none"
      >
        <button
          type="button"
          onClick={() => {
            setViewMode('month');
            setIsSidebarOpen(false);
          }}
          aria-pressed={viewMode === 'month'}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-lg transition-colors cursor-pointer ${
            viewMode === 'month' && !isSidebarOpen
              ? 'text-[var(--text-primary)] font-semibold'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] font-normal'
          }`}
        >
          <CalendarDays className="w-[18px] h-[18px]" strokeWidth={viewMode === 'month' ? 2 : 1.6} />
          <span className="text-[11px] leading-none tracking-tight">
            {t('calendar.viewMonth', '월')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setViewMode('week');
            setIsSidebarOpen(false);
          }}
          aria-pressed={viewMode === 'week'}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-lg transition-colors cursor-pointer ${
            viewMode === 'week' && !isSidebarOpen
              ? 'text-[var(--text-primary)] font-semibold'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] font-normal'
          }`}
        >
          <CalendarRange className="w-[18px] h-[18px]" strokeWidth={viewMode === 'week' ? 2 : 1.6} />
          <span className="text-[11px] leading-none tracking-tight">
            {t('calendar.viewWeek', '주')}
          </span>
        </button>

        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={() => handleOpenCreateEvent()}
            aria-label={t('common.newEvent', '새 일정 등록')}
            className="h-9 w-12 rounded-xl bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 active:scale-[0.97] shadow-sm flex items-center justify-center transition-all cursor-pointer"
          >
            <Plus className="w-[19px] h-[19px]" strokeWidth={2.2} />
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setViewMode('agenda');
            setIsSidebarOpen(false);
          }}
          aria-pressed={viewMode === 'agenda'}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-lg transition-colors cursor-pointer ${
            viewMode === 'agenda' && !isSidebarOpen
              ? 'text-[var(--text-primary)] font-semibold'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] font-normal'
          }`}
        >
          <Calendar className="w-[18px] h-[18px]" strokeWidth={viewMode === 'agenda' ? 2 : 1.6} />
          <span className="text-[11px] leading-none tracking-tight">
            {t('calendar.viewDay', '일')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setViewMode('ops');
            setIsSidebarOpen(false);
          }}
          aria-pressed={viewMode === 'ops'}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-lg transition-colors cursor-pointer ${
            viewMode === 'ops' && !isSidebarOpen
              ? 'text-[var(--text-primary)] font-semibold'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] font-normal'
          }`}
        >
          <ListChecks className="w-[18px] h-[18px]" strokeWidth={viewMode === 'ops' ? 2 : 1.6} />
          <span className="text-[11px] leading-none tracking-tight">
            {t('calendar.viewOps', '공정')}
          </span>
        </button>
      </nav>

      {/* 온디맨드 로딩 모달 클러스터: 필요 시에만 비동기 로드 */}
      <AppModalHost
        lt={lt}
        showToast={showToast}
        viewMode={viewMode}
        setViewMode={setViewMode}
        selectedDate={selectedDate}
        events={events}
        projects={projects}
        selectedProjectId={selectedProjectId}
        setSelectedProjectId={setSelectedProjectId}
        selectedProjectIds={selectedProjectIds}
        selectedEvent={selectedEvent}
        setSelectedEvent={setSelectedEvent}
        selectedEventHasConflict={selectedEventHasConflict}
        isSidebarOpen={isSidebarOpen}
        setIsSidebarOpen={setIsSidebarOpen}
        isVaultEncrypted={!isGuestMode && isVaultEncrypted}
        onLockNow={onLockNow}
        onReturnToIntroGate={isGuestMode ? onRequestExitGuest : onSignOut}
        tzPrefs={tzPrefs}
        pwaInstall={pwaInstall}
        externalSync={externalSync}
        reminders={reminders}
        collab={collab}
        reminderLeadMinutes={reminderLeadMinutes}
        setReminderLeadMinutes={setReminderLeadMinutes}
        deleteModalState={deleteModalState}
        setDeleteModalState={setDeleteModalState}
        requestDeleteEvent={requestDeleteEvent}
        requestDeleteProject={requestDeleteProject}
        composerSeed={composerSeed}
        setComposerSeed={setComposerSeed}
        handleCreateManualEvent={handleCreateManualEvent}
        isCommandPaletteOpen={isCommandPaletteOpen}
        setIsCommandPaletteOpen={setIsCommandPaletteOpen}
        setHistoryOpenTick={setHistoryOpenTick}
        paletteIcsInputRef={paletteIcsInputRef}
        isProjectModalOpen={isProjectModalOpen}
        setIsProjectModalOpen={setIsProjectModalOpen}
        editingProject={editingProject}
        setEditingProject={setEditingProject}
        isProjectManagementOpen={isProjectManagementOpen}
        setIsProjectManagementOpen={setIsProjectManagementOpen}
        createProject={createProject}
        updateProject={updateProject}
        toggleProjectInComparison={toggleProjectInComparison}
        shareTarget={shareTarget}
        setShareTarget={setShareTarget}
        previewSharedPayload={previewSharedPayload}
        setPreviewSharedPayload={setPreviewSharedPayload}
        legalDrawer={legalDrawer}
        setLegalDrawer={setLegalDrawer}
        apiSettingsModal={apiSettingsModal}
        setApiSettingsModal={setApiSettingsModal}
        isExternalSyncHubOpen={isExternalSyncHubOpen}
        setIsExternalSyncHubOpen={setIsExternalSyncHubOpen}
        isNotificationSettingsOpen={isNotificationSettingsOpen}
        setIsNotificationSettingsOpen={setIsNotificationSettingsOpen}
        isCollabHubOpen={isCollabHubOpen}
        setIsCollabHubOpen={setIsCollabHubOpen}
        activeCollabRoom={activeCollabRoom}
        setActiveCollabRoom={setActiveCollabRoom}
        activeYjsWorkspace={activeYjsWorkspace}
        setActiveYjsWorkspace={setActiveYjsWorkspace}
        jumpToDate={jumpToDate}
        handleToday={handleToday}
        handleOpenCreateEvent={handleOpenCreateEvent}
        handleSelectCalendarEvent={handleSelectCalendarEvent}
        handleSelectSingleProjectWithJump={handleSelectSingleProjectWithJump}
        handleUpdateEventProject={handleUpdateEventProject}
        handleUpdateEventTimeZone={handleUpdateEventTimeZone}
        handleUpdateEventLocation={handleUpdateEventLocation}
        handleUpdateEventFields={handleUpdateEventFields}
        handleAddChecklistItem={handleAddChecklistItem}
        handleUpdateChecklistItemText={handleUpdateChecklistItemText}
        handleDeleteChecklistItem={handleDeleteChecklistItem}
        handleToggleComplete={handleToggleComplete}
        handleToggleChecklistItem={handleToggleChecklistItem}
        handleRequestReverseMilestones={handleRequestReverseMilestones}
        handleExportWorkspaceJson={handleExportWorkspaceJson}
        handleAutoRebalanceSchedule={handleAutoRebalanceSchedule}
        handleImportSharedPassPayload={handleImportSharedPassPayload}
        handleLaunchE2eeSharePass={handleLaunchE2eeSharePass}
        handleLaunchLiveCollabFromShareModal={handleLaunchLiveCollabFromShareModal}
        handleFocusEventFromNotification={handleFocusEventFromNotification}
        handleApplyProposalToWorkspace={handleApplyProposalToWorkspace}
        handlePullRunsheetToWorkspace={handlePullRunsheetToWorkspace}
        handleSyncYjsWorkspaceToLocalVault={handleSyncYjsWorkspaceToLocalVault}
      />

      {/* 7. 하단 알림 토스트 & 실행 취소 배너 */}
      {toastMessage && (
        <div className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-6 right-4 md:right-6 max-w-[calc(100vw-2rem)] z-[80] flex items-center gap-3 bg-[var(--bg-elevated)] text-[var(--text-primary)] text-xs px-4 py-2.5 rounded-xl border border-[var(--border-strong)] shadow-2xl backdrop-blur-md">
          <span>{toastMessage}</span>
          {hasUndo && (
            <button
              type="button"
              onClick={handleExecuteUndo}
              className="min-h-8 sm:min-h-0 flex items-center gap-1 text-indigo-400 hover:text-indigo-300 font-semibold pl-2 border-l border-white/10 cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{lt('실행 취소', 'Undo', '元に戻す')}</span>
            </button>
          )}
        </div>
      )}
        </div>
      </EventHistoryProvider>
    </CalendarEventViewModelsProvider>
  );
};

interface StandaloneCollabScreenProps {
  invite: ParsedCollabUrlInvite;
  onExitToWorkspace: () => void;
  onImportProposal: (room: CollabRoomSnapshot, chosenSlot: CollabProposalSlot) => void;
  onImportRunsheet: (room: CollabRoomSnapshot) => void;
}

const StandaloneCollabScreen: React.FC<StandaloneCollabScreenProps> = ({
  invite,
  onExitToWorkspace,
  onImportProposal,
  onImportRunsheet,
}) => {
  const { toastMessage, showToast } = useToast();
  const [profile, setProfile] = useState(() => readOrCreateCollabProfile());
  const localHostRecord = useMemo(
    () => readPlaintextSavedRooms().find((r) => r.roomId === invite.roomId),
    [invite.roomId]
  );

  const handleUpdateDisplayName = useCallback((nextName: string) => {
    const clean = nextName.trim().slice(0, 40);
    if (!clean) return;
    setProfile((prev) => {
      const updated = { ...prev, displayName: clean };
      persistCollabProfile(updated);
      return updated;
    });
  }, []);

  return (
    <>
      <LiveCollabRoomView
        mode="standalone"
        roomId={invite.roomId}
        roomKeyBase64Url={invite.roomKeyBase64Url || localHostRecord?.roomKeyBase64Url}
        hostSecret={localHostRecord?.hostSecret}
        participantId={profile.participantId}
        displayName={profile.displayName}
        colorHex={profile.colorHex}
        onUpdateDisplayName={handleUpdateDisplayName}
        onClose={onExitToWorkspace}
        onApplyProposalToWorkspace={({ room, chosenSlot }) => onImportProposal(room, chosenSlot)}
        onPullRunsheetToWorkspace={({ room }) => onImportRunsheet(room)}
        showToast={showToast}
      />
      {toastMessage && (
        <div className="fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom))] sm:bottom-6 right-4 sm:right-6 max-w-[calc(100vw-2rem)] z-[80] flex items-center gap-3 bg-[var(--bg-elevated)] text-[var(--text-primary)] text-xs px-4 py-2.5 rounded-xl border border-[var(--border-strong)] shadow-2xl backdrop-blur-md">
          <span>{toastMessage}</span>
        </div>
      )}
    </>
  );
};

interface StandaloneYjsSharePassScreenProps {
  invite: ParsedE2eeSharePassInvite;
  onExitToWorkspace: () => void;
  onImportWorkspaceView: (view: CollaborativeSharePassView) => void;
}

const StandaloneYjsSharePassScreen: React.FC<StandaloneYjsSharePassScreenProps> = ({
  invite,
  onExitToWorkspace,
  onImportWorkspaceView,
}) => {
  const { toastMessage, showToast } = useToast();
  const [profile, setProfile] = useState(() => readOrCreateCollabProfile());

  const handleUpdateDisplayName = useCallback((nextName: string) => {
    const clean = nextName.trim().slice(0, 40);
    if (!clean) return;
    setProfile((prev) => {
      const updated = { ...prev, displayName: clean };
      persistCollabProfile(updated);
      return updated;
    });
  }, []);

  return (
    <>
      <SharePassCollaborativeWorkspace
        mode="standalone"
        docId={invite.docId}
        masterKeyB64u={invite.masterKeyB64u}
        participantId={profile.participantId}
        displayName={profile.displayName}
        colorHex={profile.colorHex}
        onUpdateDisplayName={handleUpdateDisplayName}
        onClose={onExitToWorkspace}
        onSyncWorkspaceToLocalVault={({ view }) => onImportWorkspaceView(view)}
        showToast={showToast}
      />
      {toastMessage && (
        <div className="fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom))] sm:bottom-6 right-4 sm:right-6 max-w-[calc(100vw-2rem)] z-[80] flex items-center gap-3 bg-[var(--bg-elevated)] text-[var(--text-primary)] text-xs px-4 py-2.5 rounded-xl border border-[var(--border-strong)] shadow-2xl backdrop-blur-md">
          <span>{toastMessage}</span>
        </div>
      )}
    </>
  );
};

export default function App() {
  const { lt } = useLocaleText();
  const [isLandingRoute, setIsLandingRoute] = useState<boolean>(() =>
    typeof window !== 'undefined' ? isLandingPathname(window.location.pathname) : false
  );
  const [urlE2eeSharePass, setUrlE2eeSharePass] =
    useState<ParsedE2eeSharePassInvite | null>(() => extractE2eeSharePassFromLocation());
  const [urlCollabInvite, setUrlCollabInvite] = useState<ParsedCollabUrlInvite | null>(() =>
    extractCollabInviteFromLocation()
  );
  const [pendingCollabAction, setPendingCollabAction] = useState<PendingCollabAction | null>(
    null
  );
  const [urlSharedPayload, setUrlSharedPayload] = useState<SharedPassPayload | null>(null);
  const [pendingSharedImport, setPendingSharedImport] = useState<PendingSharedImport | null>(
    null
  );
  const [isDecodingShareUrl, setIsDecodingShareUrl] = useState<boolean>(() =>
    Boolean(extractShareTokenFromLocation())
  );

  const activeVaultSessionRef = useRef<ActiveVaultCryptoSession | null>(null);
  const pendingCreatedSessionRef = useRef<{
    session: ActiveVaultCryptoSession;
    bundle: VaultPlaintextBundle;
    account: LocalAccountMeta;
  } | null>(null);
  const pendingGuestMigrationBundleRef = useRef<VaultPlaintextBundle | null>(null);
  const unlockedBootstrapBundleRef = useRef<VaultPlaintextBundle | null>(null);
  const pendingPersistBundleRef = useRef<VaultPlaintextBundle | null>(null);
  const lastEncryptedSignatureRef = useRef<string>('');
  const encryptionQueueRef = useRef<Promise<void>>(Promise.resolve());
  const activeSessionGenerationRef = useRef<number>(0);

  const [accounts, setAccounts] = useState<LocalAccountMeta[]>(() => listLocalAccounts());
  const [activeAccountMeta, setActiveAccountMeta] = useState<LocalAccountMeta | null>(null);
  const [isGuestExitModalOpen, setIsGuestExitModalOpen] = useState(false);

  const [autoLockMinutes, setAutoLockMinutes] = useState<AutoLockMinutesOption>(() =>
    readAutoLockMinutes()
  );
  const [isBiometricHardwareAvailable, setIsBiometricHardwareAvailable] =
    useState<boolean>(false);
  const [transitionNotice, setTransitionNotice] = useState<string | null>(null);

  const [gateState, setGateState] = useState<AppGateState>(() => {
    const storedAccounts = listLocalAccounts();
    if (isGuestSessionActive() && Boolean(readLegalConsent())) {
      unlockedBootstrapBundleRef.current = startOrReadGuestSessionBundle();
      return { mode: 'guest', sessionId: 1 };
    }
    if (storedAccounts.length > 0) {
      return {
        mode: 'accounts',
        initialMode: 'sign_in',
        accountId: storedAccounts[0].id,
      };
    }
    return {
      mode: 'accounts',
      initialMode: 'create',
    };
  });

  const gateStateRef = useRef<AppGateState>(gateState);
  gateStateRef.current = gateState;

  useEffect(() => {
    let mounted = true;
    void isPlatformBiometricHardwareAvailable().then((available) => {
      if (mounted) {
        setIsBiometricHardwareAvailable(available);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const refreshAccounts = useCallback(() => {
    const next = listLocalAccounts();
    setAccounts(next);
    return next;
  }, []);

  const clearActiveSessionMemory = useCallback(() => {
    activeSessionGenerationRef.current += 1;
    const existingSession = activeVaultSessionRef.current;
    if (existingSession) {
      zeroOutBytes(existingSession.rawDekBytes);
      (existingSession as Partial<ActiveVaultCryptoSession>).dekKey = undefined;
      (existingSession as Partial<ActiveVaultCryptoSession>).rawDekBytes = undefined;
    }
    activeVaultSessionRef.current = null;
    unlockedBootstrapBundleRef.current = null;
    pendingPersistBundleRef.current = null;
    lastEncryptedSignatureRef.current = '';
    encryptionQueueRef.current = Promise.resolve();
  }, []);

  const installActiveVaultSession = useCallback(
    (
      nextSession: ActiveVaultCryptoSession,
      bootstrapBundle: VaultPlaintextBundle,
      account: LocalAccountMeta
    ) => {
      clearActiveSessionMemory();
      activeSessionGenerationRef.current += 1;
      activeVaultSessionRef.current = nextSession;
      unlockedBootstrapBundleRef.current = bootstrapBundle;
      lastEncryptedSignatureRef.current = computeBundleDigest(bootstrapBundle);
      setActiveAccountMeta(account);
    },
    [clearActiveSessionMemory]
  );

  const clearPendingCreatedSession = useCallback(() => {
    const pending = pendingCreatedSessionRef.current;
    if (pending) {
      zeroOutBytes(pending.session.rawDekBytes);
      pendingCreatedSessionRef.current = null;
    }
  }, []);

  const getInitialVaultBundle = useCallback(() => unlockedBootstrapBundleRef.current, []);

  const handleConsumeInitialVaultBundle = useCallback(() => {
    unlockedBootstrapBundleRef.current = null;
  }, []);

  // Cross-tab sign-out / lock / account-deleted broadcast listener
  useEffect(() => {
    return subscribeAccountSessionEvents((payload) => {
      const nextAccounts = refreshAccounts();
      const current = gateStateRef.current;
      if (current.mode !== 'unlocked_account') return;
      if (payload.accountId && payload.accountId !== current.accountId) return;

      clearActiveSessionMemory();
      setActiveAccountMeta(null);
      setGateState({
        mode: 'accounts',
        initialMode: nextAccounts.length > 0 ? 'sign_in' : 'create',
        accountId: payload.action === 'account_deleted' ? nextAccounts[0]?.id : current.accountId,
      });
    });
  }, [clearActiveSessionMemory, refreshAccounts]);

  // Zero out DEK bytes on unmount or non-persisted pagehide
  useEffect(() => {
    const handlePageHide = (e: PageTransitionEvent) => {
      if (!e.persisted) {
        clearActiveSessionMemory();
        clearPendingCreatedSession();
      }
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      clearActiveSessionMemory();
      clearPendingCreatedSession();
    };
  }, [clearActiveSessionMemory, clearPendingCreatedSession]);

  // External briefing pass share URL detection
  useEffect(() => {
    let active = true;
    const syncFromLocation = async () => {
      const token = extractShareTokenFromLocation();
      if (!token) {
        if (active) {
          setUrlSharedPayload(null);
          setIsDecodingShareUrl(false);
        }
        return;
      }
      setIsDecodingShareUrl(true);
      const decoded = await decodeSharePayload(token);
      if (!active) return;
      setUrlSharedPayload(decoded);
      setIsDecodingShareUrl(false);
    };

    void syncFromLocation();
    window.addEventListener('popstate', syncFromLocation);
    return () => {
      active = false;
      window.removeEventListener('popstate', syncFromLocation);
    };
  }, []);

  // Real-time E2EE SharePass, collab & landing URL detection
  useEffect(() => {
    const syncCollabFromLocation = () => {
      setIsLandingRoute(isLandingPathname(window.location.pathname));
      setUrlE2eeSharePass(extractE2eeSharePassFromLocation());
      setUrlCollabInvite(extractCollabInviteFromLocation());
    };
    window.addEventListener('popstate', syncCollabFromLocation);
    window.addEventListener('hashchange', syncCollabFromLocation);
    return () => {
      window.removeEventListener('popstate', syncCollabFromLocation);
      window.removeEventListener('hashchange', syncCollabFromLocation);
    };
  }, []);

  const handleOpenLandingPage = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', '/about');
    }
    setIsLandingRoute(true);
  }, []);

  const handleLaunchFromLanding = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', '/');
    }
    setIsLandingRoute(false);
  }, []);

  const enterGuestModeSession = useCallback(() => {
    saveLegalConsent();
    clearActiveSessionMemory();
    setActiveAccountMeta(null);
    pendingGuestMigrationBundleRef.current = null;
    const guestBundle = startOrReadGuestSessionBundle();
    unlockedBootstrapBundleRef.current = guestBundle;
    lastEncryptedSignatureRef.current = computeBundleDigest(guestBundle);
    setGateState({
      mode: 'guest',
      sessionId: Date.now(),
    });
  }, [clearActiveSessionMemory]);

  const clearE2eeSharePassUrlParams = useCallback(() => {
    if (typeof window !== 'undefined') {
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete('spass');
      if (cleanUrl.hash.includes('sk=') || cleanUrl.hash.includes('spass=')) {
        cleanUrl.hash = '';
      }
      window.history.replaceState({}, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
    }
    setUrlE2eeSharePass(null);
  }, []);

  const handleExitUrlE2eeSharePassToWorkspace = useCallback(() => {
    const activeInvite = urlE2eeSharePass;
    clearE2eeSharePassUrlParams();
    if (activeInvite) {
      setPendingCollabAction({ kind: 'save_sharepass_crdt', invite: activeInvite });
    }
  }, [clearE2eeSharePassUrlParams, urlE2eeSharePass]);

  const handleImportFromStandaloneE2eeSharePass = useCallback(
    (view: CollaborativeSharePassView) => {
      const activeInvite = urlE2eeSharePass;
      clearE2eeSharePassUrlParams();
      if (activeInvite) {
        setPendingCollabAction({
          kind: 'sync_sharepass_crdt',
          invite: activeInvite,
          view,
        });
      }
      if (gateStateRef.current.mode === 'accounts') {
        enterGuestModeSession();
      }
    },
    [clearE2eeSharePassUrlParams, enterGuestModeSession, urlE2eeSharePass]
  );

  const clearCollabUrlParams = useCallback(() => {
    if (typeof window !== 'undefined') {
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete('collab');
      if (cleanUrl.hash.includes('rk=') || cleanUrl.hash.includes('collab=')) {
        cleanUrl.hash = '';
      }
      window.history.replaceState({}, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
    }
    setUrlCollabInvite(null);
  }, []);

  const handleExitUrlCollabToWorkspace = useCallback(() => {
    const activeInvite = urlCollabInvite;
    clearCollabUrlParams();
    if (activeInvite) {
      setPendingCollabAction({ kind: 'save_only', invite: activeInvite });
    }
  }, [clearCollabUrlParams, urlCollabInvite]);

  const handleImportProposalFromStandaloneCollab = useCallback(
    (room: CollabRoomSnapshot, chosenSlot: CollabProposalSlot) => {
      const activeInvite = urlCollabInvite || { roomId: room.roomId };
      clearCollabUrlParams();
      setPendingCollabAction({
        kind: 'import_proposal',
        invite: activeInvite,
        room,
        chosenSlot,
      });
      if (gateStateRef.current.mode === 'accounts') {
        enterGuestModeSession();
      }
    },
    [clearCollabUrlParams, enterGuestModeSession, urlCollabInvite]
  );

  const handleImportRunsheetFromStandaloneCollab = useCallback(
    (room: CollabRoomSnapshot) => {
      const activeInvite = urlCollabInvite || { roomId: room.roomId };
      clearCollabUrlParams();
      setPendingCollabAction({
        kind: 'import_runsheet',
        invite: activeInvite,
        room,
      });
      if (gateStateRef.current.mode === 'accounts') {
        enterGuestModeSession();
      }
    },
    [clearCollabUrlParams, enterGuestModeSession, urlCollabInvite]
  );

  const handleExitUrlShareMode = useCallback(() => {
    if (typeof window !== 'undefined') {
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete('pass');
      if (cleanUrl.hash.startsWith('#pass=')) {
        cleanUrl.hash = '';
      }
      window.history.replaceState({}, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
    }
    setUrlSharedPayload(null);
  }, []);

  const handleUpgradeUrlSharePassToLiveE2ee = useCallback(
    async (payload: SharedPassPayload) => {
      const profile = readOrCreateCollabProfile();
      const viewerZone =
        Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Seoul';
      const { createE2eeSharePassWorkspace } = await import(
        './services/sharePassWorkspaceClient'
      );
      const { docId, masterKeyB64u, inviteUrl } = await createE2eeSharePassWorkspace({
        payload,
        host: {
          participantId: profile.participantId,
          displayName: profile.displayName,
          colorHex: profile.colorHex,
          timeZone: viewerZone,
        },
      });

      try {
        await navigator.clipboard.writeText(inviteUrl);
      } catch {
        // ignore clipboard failure
      }

      if (typeof window !== 'undefined') {
        const nextUrl = new URL(inviteUrl);
        window.history.replaceState(
          {},
          '',
          nextUrl.pathname + nextUrl.search + nextUrl.hash
        );
      }
      setUrlSharedPayload(null);
      setUrlE2eeSharePass({ docId, masterKeyB64u });
    },
    []
  );

  const handleImportFromUrlSharePass = useCallback(
    (payload: SharedPassPayload, selectedSlotIndex?: number) => {
      handleExitUrlShareMode();
      setPendingSharedImport({ payload, selectedSlotIndex });
      if (gateStateRef.current.mode === 'accounts') {
        enterGuestModeSession();
      }
    },
    [enterGuestModeSession, handleExitUrlShareMode]
  );

  const handlePersistWorkspaceBundle = useCallback((bundle: VaultPlaintextBundle) => {
    if (gateStateRef.current.mode === 'guest') {
      persistGuestSessionBundle(bundle);
      return;
    }

    if (!activeVaultSessionRef.current) return;

    const digest = computeBundleDigest(bundle);
    if (digest === lastEncryptedSignatureRef.current) return;
    lastEncryptedSignatureRef.current = digest;

    const scheduledGeneration = activeSessionGenerationRef.current;
    pendingPersistBundleRef.current = bundle;
    let queuedBundle: VaultPlaintextBundle | null = bundle;

    encryptionQueueRef.current = encryptionQueueRef.current
      .then(async () => {
        if (activeSessionGenerationRef.current !== scheduledGeneration) return;
        const currentSession = activeVaultSessionRef.current;
        if (!currentSession || !queuedBundle) return;
        await persistAccountVaultData(
          currentSession.accountId,
          currentSession.dekKey,
          queuedBundle
        );
      })
      .catch((err) => {
        console.warn('Encrypted account save failed:', err);
      })
      .finally(() => {
        if (pendingPersistBundleRef.current === queuedBundle) {
          pendingPersistBundleRef.current = null;
        }
        queuedBundle = null;
      });
  }, []);

  const handleCreateAccountFromGate = useCallback(
    async (params: VaultIntroGateCreateParams): Promise<{ recoveryKey?: string }> => {
      saveLegalConsent();
      let initialBundle: VaultPlaintextBundle = createEmptyWorkspaceBundle();

      if (params.migrationMode === 'guest' && pendingGuestMigrationBundleRef.current) {
        initialBundle = pendingGuestMigrationBundleRef.current;
      } else if (params.migrationMode === 'legacy_plaintext') {
        initialBundle = readLegacyPlaintextBundleForMigration();
      } else if (params.migrationMode === 'legacy_vault' && params.legacyPin) {
        initialBundle = await unlockLegacyVaultBundle(params.legacyPin);
      }

      const created = await createLocalAccount({
        username: params.username,
        passphrase: params.passphrase,
        quickPin: params.quickPin,
        quickPinLength: params.quickPinLength,
        generateRecovery: params.generateRecovery,
        initialBundle,
      });

      if (params.migrationMode === 'legacy_plaintext' || params.migrationMode === 'legacy_vault') {
        clearLegacyWorkspaceStorage();
      }
      pendingGuestMigrationBundleRef.current = null;
      clearGuestSession();
      refreshAccounts();

      const nextSession: ActiveVaultCryptoSession = {
        accountId: created.account.id,
        username: created.account.username,
        hasQuickPin: created.account.hasQuickPin,
        quickPinLength: created.account.quickPinLength,
        dekKey: created.dekKey,
        rawDekBytes: created.rawDekBytes,
      };

      if (created.recoveryKey) {
        clearPendingCreatedSession();
        pendingCreatedSessionRef.current = {
          session: nextSession,
          bundle: created.bundle,
          account: created.account,
        };
        return { recoveryKey: created.recoveryKey };
      }

      installActiveVaultSession(nextSession, created.bundle, created.account);
      setTransitionNotice(
        lt(
          `'${created.account.username}' 계정이 생성되었습니다.`,
          `Account '${created.account.username}' created.`,
          `アカウント「${created.account.username}」を作成しました。`
        )
      );
      setGateState({
        mode: 'unlocked_account',
        accountId: created.account.id,
        sessionId: Date.now(),
      });
      return {};
    },
    [clearPendingCreatedSession, installActiveVaultSession, lt, refreshAccounts]
  );

  const handleFinishRecoveryAck = useCallback(() => {
    const pending = pendingCreatedSessionRef.current;
    if (!pending) return;
    pendingCreatedSessionRef.current = null;
    installActiveVaultSession(pending.session, pending.bundle, pending.account);
    setTransitionNotice(
      lt(
        `'${pending.account.username}' 계정이 생성되었습니다.`,
        `Account '${pending.account.username}' created.`,
        `アカウント「${pending.account.username}」を作成しました。`
      )
    );
    setGateState({
      mode: 'unlocked_account',
      accountId: pending.account.id,
      sessionId: Date.now(),
    });
  }, [installActiveVaultSession, lt]);

  const handleSignInWithPassphraseFromGate = useCallback(
    async (accountId: string, passphrase: string) => {
      saveLegalConsent();
      const unlocked = await signInWithPassphrase(accountId, passphrase);
      let transferred = false;
      try {
        clearGuestSession();
        refreshAccounts();
        installActiveVaultSession(
          {
            accountId: unlocked.account.id,
            username: unlocked.account.username,
            hasQuickPin: unlocked.account.hasQuickPin,
            quickPinLength: unlocked.account.quickPinLength,
            dekKey: unlocked.dekKey,
            rawDekBytes: unlocked.rawDekBytes,
          },
          unlocked.bundle,
          unlocked.account
        );
        transferred = true;
        setGateState({
          mode: 'unlocked_account',
          accountId: unlocked.account.id,
          sessionId: Date.now(),
        });
      } finally {
        if (!transferred) zeroOutBytes(unlocked.rawDekBytes);
      }
    },
    [installActiveVaultSession, refreshAccounts]
  );

  const handleUnlockWithQuickPinFromGate = useCallback(
    async (accountId: string, pin: string) => {
      saveLegalConsent();
      const unlocked = await unlockAccountWithQuickPin(accountId, pin);
      let transferred = false;
      try {
        clearGuestSession();
        refreshAccounts();
        installActiveVaultSession(
          {
            accountId: unlocked.account.id,
            username: unlocked.account.username,
            hasQuickPin: unlocked.account.hasQuickPin,
            quickPinLength: unlocked.account.quickPinLength,
            dekKey: unlocked.dekKey,
            rawDekBytes: unlocked.rawDekBytes,
          },
          unlocked.bundle,
          unlocked.account
        );
        transferred = true;
        setGateState({
          mode: 'unlocked_account',
          accountId: unlocked.account.id,
          sessionId: Date.now(),
        });
      } finally {
        if (!transferred) zeroOutBytes(unlocked.rawDekBytes);
      }
    },
    [installActiveVaultSession, refreshAccounts]
  );

  const handleRecoverAccountFromGate = useCallback(
    async (accountId: string, recoveryKey: string, newPassphrase: string) => {
      saveLegalConsent();
      const unlocked = await recoverAccountWithKey(accountId, recoveryKey, newPassphrase);
      let transferred = false;
      try {
        clearGuestSession();
        refreshAccounts();
        installActiveVaultSession(
          {
            accountId: unlocked.account.id,
            username: unlocked.account.username,
            hasQuickPin: unlocked.account.hasQuickPin,
            quickPinLength: unlocked.account.quickPinLength,
            dekKey: unlocked.dekKey,
            rawDekBytes: unlocked.rawDekBytes,
          },
          unlocked.bundle,
          unlocked.account
        );
        transferred = true;
        setTransitionNotice(
          lt(
            '마스터 암호가 복구 키로 재설정되었습니다.',
            'Your passphrase has been reset using the recovery key.',
            'リカバリーキーでパスフレーズを再設定しました。'
          )
        );
        setGateState({
          mode: 'unlocked_account',
          accountId: unlocked.account.id,
          sessionId: Date.now(),
        });
      } finally {
        if (!transferred) zeroOutBytes(unlocked.rawDekBytes);
      }
    },
    [installActiveVaultSession, lt, refreshAccounts]
  );

  const handleUnlockWithBiometricsFromGate = useCallback(
    async (accountId: string) => {
      saveLegalConsent();
      const unlocked = await unlockAccountWithBiometrics(accountId);
      let transferred = false;
      try {
        clearGuestSession();
        refreshAccounts();
        installActiveVaultSession(
          {
            accountId: unlocked.account.id,
            username: unlocked.account.username,
            hasQuickPin: unlocked.account.hasQuickPin,
            quickPinLength: unlocked.account.quickPinLength,
            dekKey: unlocked.dekKey,
            rawDekBytes: unlocked.rawDekBytes,
          },
          unlocked.bundle,
          unlocked.account
        );
        transferred = true;
        setGateState({
          mode: 'unlocked_account',
          accountId: unlocked.account.id,
          sessionId: Date.now(),
        });
      } finally {
        if (!transferred) zeroOutBytes(unlocked.rawDekBytes);
      }
    },
    [installActiveVaultSession, refreshAccounts]
  );

  const handleDeleteAccountById = useCallback(
    async (accountId: string) => {
      await deleteLocalAccount(accountId);
      void purgeAllNotificationIdbData();
      const remaining = refreshAccounts();
      if (gateStateRef.current.mode === 'unlocked_account' && gateStateRef.current.accountId === accountId) {
        clearActiveSessionMemory();
        setActiveAccountMeta(null);
        setGateState({
          mode: 'accounts',
          initialMode: remaining.length > 0 ? 'sign_in' : 'create',
          accountId: remaining[0]?.id,
        });
      }
    },
    [clearActiveSessionMemory, refreshAccounts]
  );

  const handleToggleBiometrics = useCallback(
    async (enable: boolean) => {
      const session = activeVaultSessionRef.current;
      if (!session) {
        throw new Error(
          lt(
            '활성화된 로컬 계정 세션이 없습니다.',
            'No active local account session.',
            'アクティブなローカルアカウントセッションがありません。'
          )
        );
      }
      if (!enable) {
        await disableAccountBiometrics(session.accountId);
      } else {
        await enableAccountBiometrics(session.accountId, session.rawDekBytes);
      }
      refreshAccounts();
      setActiveAccountMeta(getLocalAccountMeta(session.accountId));
    },
    [lt, refreshAccounts]
  );

  const handleChangePassphraseInWorkspace = useCallback(
    async (newPassphrase: string) => {
      const session = activeVaultSessionRef.current;
      if (!session) return;
      await changeAccountPassphrase(session.accountId, session.rawDekBytes, newPassphrase);
    },
    []
  );

  const handleSetOrChangeQuickPinInWorkspace = useCallback(
    async (pin: string, pinLength: PinLengthOption) => {
      const session = activeVaultSessionRef.current;
      if (!session) return;
      const updated = await setOrChangeAccountQuickPin(
        session.accountId,
        session.rawDekBytes,
        pin,
        pinLength
      );
      if (updated) {
        session.hasQuickPin = updated.hasQuickPin;
        session.quickPinLength = updated.quickPinLength;
        setActiveAccountMeta(updated);
      }
      refreshAccounts();
    },
    [refreshAccounts]
  );

  const handleRemoveQuickPinInWorkspace = useCallback(() => {
    const session = activeVaultSessionRef.current;
    if (!session) return;
    const updated = removeAccountQuickPin(session.accountId);
    if (updated) {
      session.hasQuickPin = false;
      session.quickPinLength = undefined;
      setActiveAccountMeta(updated);
    }
    refreshAccounts();
  }, [refreshAccounts]);

  const handleLockNow = useCallback(() => {
    const current = gateStateRef.current;
    if (current.mode !== 'unlocked_account') return;
    const accountId = current.accountId;
    clearActiveSessionMemory();
    setActiveAccountMeta(null);
    broadcastAccountSessionEvent('lock', accountId);
    refreshAccounts();
    setGateState({ mode: 'accounts', initialMode: 'sign_in', accountId });
  }, [clearActiveSessionMemory, refreshAccounts]);

  const handleSignOut = useCallback(() => {
    const current = gateStateRef.current;
    const accountId = current.mode === 'unlocked_account' ? current.accountId : undefined;
    clearActiveSessionMemory();
    setActiveAccountMeta(null);
    if (accountId) {
      broadcastAccountSessionEvent('sign_out', accountId);
    }
    const nextAccounts = refreshAccounts();
    setGateState({
      mode: 'accounts',
      initialMode: nextAccounts.length > 0 ? 'sign_in' : 'create',
      accountId: nextAccounts[0]?.id,
    });
  }, [clearActiveSessionMemory, refreshAccounts]);

  const handleDeleteActiveAccount = useCallback(async () => {
    const current = gateStateRef.current;
    if (current.mode !== 'unlocked_account') return;
    await handleDeleteAccountById(current.accountId);
  }, [handleDeleteAccountById]);

  const handleDiscardGuestAndExit = useCallback(() => {
    setIsGuestExitModalOpen(false);
    pendingGuestMigrationBundleRef.current = null;
    clearGuestSession();
    clearActiveSessionMemory();
    setActiveAccountMeta(null);
    const nextAccounts = refreshAccounts();
    setGateState({
      mode: 'accounts',
      initialMode: nextAccounts.length > 0 ? 'sign_in' : 'create',
      accountId: nextAccounts[0]?.id,
    });
  }, [clearActiveSessionMemory, refreshAccounts]);

  const handleCreateAccountFromGuest = useCallback(
    (migrateGuestData: boolean) => {
      setIsGuestExitModalOpen(false);
      pendingGuestMigrationBundleRef.current = migrateGuestData
        ? startOrReadGuestSessionBundle()
        : null;
      clearGuestSession();
      clearActiveSessionMemory();
      setActiveAccountMeta(null);
      refreshAccounts();
      setGateState({
        mode: 'accounts',
        initialMode: 'create',
        guestMigrationOffer: migrateGuestData,
      });
    },
    [clearActiveSessionMemory, refreshAccounts]
  );

  const handleChangeAutoLockMinutes = useCallback((mins: AutoLockMinutesOption) => {
    setAutoLockMinutes(mins);
    saveAutoLockMinutes(mins);
  }, []);

  if (isDecodingShareUrl) {
    return (
      <div className="h-dvh w-full bg-[var(--bg-canvas)] text-[var(--text-secondary)] flex items-center justify-center text-xs font-sans">
        {lt('브리핑 패스를 불러오는 중...', 'Loading briefing pass...', 'ブリーフィングパスを読み込み中...')}
      </div>
    );
  }

  if (urlE2eeSharePass) {
    return (
      <React.Suspense
        fallback={
          <div className="h-dvh w-full bg-[var(--bg-canvas)] text-[var(--text-secondary)] flex items-center justify-center text-xs font-sans">
            {lt('워크스페이스를 불러오는 중...', 'Loading workspace...', 'ワークスペースを読み込み中...')}
          </div>
        }
      >
        <StandaloneYjsSharePassScreen
          invite={urlE2eeSharePass}
          onExitToWorkspace={handleExitUrlE2eeSharePassToWorkspace}
          onImportWorkspaceView={handleImportFromStandaloneE2eeSharePass}
        />
        <OfflineStatusBanner />
      </React.Suspense>
    );
  }

  if (urlCollabInvite) {
    return (
      <React.Suspense
        fallback={
          <div className="h-dvh w-full bg-[var(--bg-canvas)] text-[var(--text-secondary)] flex items-center justify-center text-xs font-sans">
            {lt('협업 룸을 불러오는 중...', 'Loading collab room...', 'コラボルームを読み込み中...')}
          </div>
        }
      >
        <StandaloneCollabScreen
          invite={urlCollabInvite}
          onExitToWorkspace={handleExitUrlCollabToWorkspace}
          onImportProposal={handleImportProposalFromStandaloneCollab}
          onImportRunsheet={handleImportRunsheetFromStandaloneCollab}
        />
        <OfflineStatusBanner />
      </React.Suspense>
    );
  }

  if (urlSharedPayload) {
    return (
      <React.Suspense
        fallback={
          <div className="h-dvh w-full bg-[var(--bg-canvas)] text-[var(--text-secondary)] flex items-center justify-center text-xs font-sans">
            {lt('브리핑 패스 불러오는 중...', 'Loading briefing pass...', 'ブリーフィングパスを読み込み中...')}
          </div>
        }
      >
        <SharedPassStandaloneView
          payload={urlSharedPayload}
          isPreviewMode={false}
          onImportToWorkspace={handleImportFromUrlSharePass}
          onUpgradeToLiveE2eeWorkspace={handleUpgradeUrlSharePassToLiveE2ee}
          onExit={handleExitUrlShareMode}
        />
        <OfflineStatusBanner />
      </React.Suspense>
    );
  }

  if (isLandingRoute && !urlCollabInvite && !urlSharedPayload && !urlE2eeSharePass) {
    return (
      <React.Suspense
        fallback={
          <div className="min-h-dvh w-full bg-[var(--bg-canvas)] text-[var(--text-secondary)] flex items-center justify-center text-xs font-sans">
            {lt('소개 페이지를 불러오는 중...', 'Loading overview...', '紹介ページを読み込み中...')}
          </div>
        }
      >
        <LandingPageView onLaunchApp={handleLaunchFromLanding} />
      </React.Suspense>
    );
  }

  if (gateState.mode === 'accounts') {
    const legacyStatus = detectLegacyDataStatus();
    const hasPendingImportAction =
      Boolean(pendingSharedImport) ||
      Boolean(
        pendingCollabAction &&
          pendingCollabAction.kind !== 'save_only' &&
          pendingCollabAction.kind !== 'save_sharepass_crdt'
      );
    return (
      <>
        {hasPendingImportAction && accounts.length > 0 && (
          <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[80] px-4 py-2 rounded-xl bg-[var(--bg-elevated)]/95 border border-[var(--border-strong)] text-xs text-[var(--text-primary)] shadow-2xl backdrop-blur-md whitespace-nowrap">
            {pendingCollabAction
              ? lt(
                  '로컬 계정에 로그인하면 실시간 E2EE 공동편집 일정이 워크스페이스에 자동 반영됩니다.',
                  'Sign in to your local account to sync the real-time E2EE collaborative schedule.',
                  'ローカルアカウントにサインインすると、E2EE共同編集の予定が自動反映されます。'
                )
              : lt(
                  '로컬 계정에 로그인하면 공유 브리핑 패스가 워크스페이스에 자동 반영됩니다.',
                  'Sign in to your local account to import the shared briefing pass.',
                  'ローカルアカウントにサインインすると、共有ブリーフィングパスが自動反映されます。'
                )}
          </div>
        )}
        <VaultIntroGate
          accounts={accounts}
          initialMode={gateState.initialMode}
          initialAccountId={gateState.accountId}
          initialHasConsented={Boolean(readLegalConsent())}
          isBiometricHardwareAvailable={isBiometricHardwareAvailable}
          hasGuestMigrationData={Boolean(
            gateState.guestMigrationOffer && pendingGuestMigrationBundleRef.current
          )}
          legacyStatus={legacyStatus}
          onCreateAccount={handleCreateAccountFromGate}
          onFinishRecoveryAck={handleFinishRecoveryAck}
          onSignInWithPassphrase={handleSignInWithPassphraseFromGate}
          onUnlockWithQuickPin={handleUnlockWithQuickPinFromGate}
          onUnlockWithBiometrics={handleUnlockWithBiometricsFromGate}
          onRecoverAccount={handleRecoverAccountFromGate}
          onDeleteAccount={handleDeleteAccountById}
          onEnterGuestMode={enterGuestModeSession}
        />
        <OfflineStatusBanner />
      </>
    );
  }

  const isGuestMode = gateState.mode === 'guest';

  return (
    <>
      <WorkspaceContent
        key={
          isGuestMode
            ? `guest-${gateState.sessionId}`
            : `account-${gateState.accountId}-${gateState.sessionId}`
        }
        isVaultEncrypted={true}
        isGuestMode={isGuestMode}
        accountUsername={activeAccountMeta?.username}
        hasQuickPin={activeAccountMeta?.hasQuickPin}
        quickPinLength={activeAccountMeta?.quickPinLength}
        isBiometricEnabled={Boolean(activeAccountMeta?.hasBiometrics)}
        isBiometricHardwareAvailable={isBiometricHardwareAvailable}
        getInitialVaultBundle={getInitialVaultBundle}
        onConsumeInitialVaultBundle={handleConsumeInitialVaultBundle}
        initialToastNotice={transitionNotice}
        onConsumeToastNotice={() => setTransitionNotice(null)}
        pendingSharedImport={pendingSharedImport}
        onConsumePendingSharedImport={() => setPendingSharedImport(null)}
        pendingCollabAction={pendingCollabAction}
        onConsumePendingCollabAction={() => setPendingCollabAction(null)}
        autoLockMinutes={autoLockMinutes}
        onChangeAutoLockMinutes={handleChangeAutoLockMinutes}
        onToggleBiometrics={handleToggleBiometrics}
        onPersistEncryptedBundle={handlePersistWorkspaceBundle}
        onLockNow={handleLockNow}
        onSignOut={handleSignOut}
        onDeleteAccount={handleDeleteActiveAccount}
        onRequestExitGuest={() => setIsGuestExitModalOpen(true)}
        onChangePassphrase={handleChangePassphraseInWorkspace}
        onSetOrChangeQuickPin={handleSetOrChangeQuickPinInWorkspace}
        onRemoveQuickPin={handleRemoveQuickPinInWorkspace}
        onOpenLandingPage={handleOpenLandingPage}
      />
      {isGuestExitModalOpen && (
        <React.Suspense fallback={null}>
          <GuestExitModal
            isOpen={isGuestExitModalOpen}
            onClose={() => setIsGuestExitModalOpen(false)}
            onDiscardAndExit={handleDiscardGuestAndExit}
            onCreateAccountFromGuest={handleCreateAccountFromGuest}
          />
        </React.Suspense>
      )}
      <OfflineStatusBanner />
    </>
  );
}
