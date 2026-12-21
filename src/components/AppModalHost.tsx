import React from 'react';
import type { EventComposerSeed } from './EventComposerModal';
import type { ShareModalTarget } from './SharePassModal';
import type { LegalDrawerTab } from './vault/LegalAndColophonDrawer';
import type { useExternalCalendarSync } from '../hooks/useExternalCalendarSync';
import type { useEventReminders } from '../hooks/useEventReminders';
import type { useCollabWorkspace } from '../hooks/useCollabWorkspace';
import type { useTimeZonePreferences } from '../hooks/useTimeZonePreferences';
import type { usePWAInstall } from '../hooks/usePWAInstall';
import type { ManualEventDraft } from '../hooks/useCalendarEvents';
import type { CalendarEventItem, CalendarViewMode, ProjectItem } from '../types';
import {
  buildProjectSharePayload,
  buildSingleEventSharePayload,
  type SharedPassPayload,
} from '../utils/shareCodec';

// 온디맨드 비동기 청크 분할 (Code Splitting): 모달 클러스터 필요 시에만 로드
const EventDetailModal = React.lazy(() =>
  import('./EventDetailModal').then((m) => ({ default: m.EventDetailModal }))
);
const EventComposerModal = React.lazy(() =>
  import('./EventComposerModal').then((m) => ({ default: m.EventComposerModal }))
);
const CommandPaletteModal = React.lazy(() =>
  import('./CommandPaletteModal').then((m) => ({ default: m.CommandPaletteModal }))
);
const DeleteConfirmationModal = React.lazy(() =>
  import('./DeleteConfirmationModal').then((m) => ({ default: m.DeleteConfirmationModal }))
);
const ProjectModal = React.lazy(() =>
  import('./ProjectModal').then((m) => ({ default: m.ProjectModal }))
);
const ProjectManagementModal = React.lazy(() =>
  import('./ProjectManagementModal').then((m) => ({ default: m.ProjectManagementModal }))
);
const SharePassModal = React.lazy(() =>
  import('./SharePassModal').then((m) => ({ default: m.SharePassModal }))
);
const SharedPassStandaloneView = React.lazy(() =>
  import('./SharedPassStandaloneView').then((m) => ({ default: m.SharedPassStandaloneView }))
);
const LegalAndColophonDrawer = React.lazy(() =>
  import('./vault/LegalAndColophonDrawer').then((m) => ({ default: m.LegalAndColophonDrawer }))
);
const ApiSettingsModal = React.lazy(() =>
  import('./ApiSettingsModal').then((m) => ({ default: m.ApiSettingsModal }))
);
const ExternalSyncHubModal = React.lazy(() =>
  import('./sync/ExternalSyncHubModal').then((m) => ({ default: m.ExternalSyncHubModal }))
);
const OutboundSyncConfirmModal = React.lazy(() =>
  import('./sync/OutboundSyncConfirmModal').then((m) => ({ default: m.OutboundSyncConfirmModal }))
);
const NotificationSettingsModal = React.lazy(() =>
  import('./notifications/NotificationSettingsModal').then((m) => ({
    default: m.NotificationSettingsModal,
  }))
);
const CollabHubModal = React.lazy(() =>
  import('./collab/CollabHubModal').then((m) => ({ default: m.CollabHubModal }))
);
const LiveCollabRoomView = React.lazy(() =>
  import('./collab/LiveCollabRoomView').then((m) => ({ default: m.LiveCollabRoomView }))
);
const SharePassCollaborativeWorkspace = React.lazy(() =>
  import('./collab/SharePassCollaborativeWorkspace').then((m) => ({
    default: m.SharePassCollaborativeWorkspace,
  }))
);

type EventDetailProps = React.ComponentProps<typeof import('./EventDetailModal').EventDetailModal>;
type CommandPaletteProps = React.ComponentProps<
  typeof import('./CommandPaletteModal').CommandPaletteModal
>;
type SharePassProps = React.ComponentProps<typeof import('./SharePassModal').SharePassModal>;
type SharedStandaloneProps = React.ComponentProps<
  typeof import('./SharedPassStandaloneView').SharedPassStandaloneView
>;
type ProjectModalProps = React.ComponentProps<typeof import('./ProjectModal').ProjectModal>;
type ProjectMgmtProps = React.ComponentProps<
  typeof import('./ProjectManagementModal').ProjectManagementModal
>;
type LiveCollabProps = React.ComponentProps<
  typeof import('./collab/LiveCollabRoomView').LiveCollabRoomView
>;
type YjsWorkspaceProps = React.ComponentProps<
  typeof import('./collab/SharePassCollaborativeWorkspace').SharePassCollaborativeWorkspace
>;

export interface DeleteModalState {
  isOpen: boolean;
  title: string;
  itemName: string;
  itemType: '일정' | '프로젝트';
  isRecurringSeries?: boolean;
  occurrenceDateLabel?: string;
  onConfirmSingleOccurrence?: () => void;
  onConfirm: () => void;
}

export interface ActiveCollabRoomState {
  roomId: string;
  roomKeyBase64Url?: string;
  hostSecret?: string;
  linkedEventId?: string;
  linkedProjectId?: string;
}

export interface ActiveYjsWorkspaceState {
  docId: string;
  masterKeyB64u?: string;
  linkedEventId?: string;
  linkedProjectId?: string;
}

export interface LegalDrawerState {
  isOpen: boolean;
  tab: LegalDrawerTab;
}

export interface ApiSettingsModalState {
  isOpen: boolean;
  alertMessage: string | null;
}

export interface AppModalHostProps {
  lt: (ko: string, en: string, ja?: string) => string;
  showToast: (message: string) => void;
  viewMode: CalendarViewMode;
  setViewMode: (mode: CalendarViewMode) => void;
  selectedDate: string;
  events: CalendarEventItem[];
  projects: ProjectItem[];
  selectedProjectId: string;
  setSelectedProjectId: (id: string) => void;
  selectedProjectIds: string[];
  selectedEvent: CalendarEventItem | null;
  setSelectedEvent: (ev: CalendarEventItem | null) => void;
  selectedEventHasConflict: boolean;
  isSidebarOpen: boolean;
  setIsSidebarOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isVaultEncrypted: boolean;
  onLockNow: () => void;
  onReturnToIntroGate: () => void;

  tzPrefs: ReturnType<typeof useTimeZonePreferences>;
  pwaInstall: ReturnType<typeof usePWAInstall>;
  externalSync: ReturnType<typeof useExternalCalendarSync>;
  reminders: ReturnType<typeof useEventReminders>;
  collab: ReturnType<typeof useCollabWorkspace>;
  reminderLeadMinutes: NonNullable<CommandPaletteProps['reminderLeadMinutes']>;
  setReminderLeadMinutes: NonNullable<CommandPaletteProps['onChangeReminderLeadMinutes']>;

  deleteModalState: DeleteModalState;
  setDeleteModalState: React.Dispatch<React.SetStateAction<DeleteModalState>>;
  requestDeleteEvent: (id: string) => void;
  requestDeleteProject: (project: ProjectItem) => void;

  composerSeed: EventComposerSeed | null;
  setComposerSeed: React.Dispatch<React.SetStateAction<EventComposerSeed | null>>;
  handleCreateManualEvent: (draft: ManualEventDraft) => void;

  isCommandPaletteOpen: boolean;
  setIsCommandPaletteOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setHistoryOpenTick: (tick: number) => void;
  paletteIcsInputRef: React.RefObject<HTMLInputElement | null>;

  isProjectModalOpen: boolean;
  setIsProjectModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  editingProject: ProjectItem | null;
  setEditingProject: React.Dispatch<React.SetStateAction<ProjectItem | null>>;
  isProjectManagementOpen: boolean;
  setIsProjectManagementOpen: React.Dispatch<React.SetStateAction<boolean>>;
  createProject: (data: Parameters<ProjectModalProps['onSubmit']>[0]) => ProjectItem;
  updateProject: NonNullable<ProjectMgmtProps['onUpdateProject']>;
  toggleProjectInComparison: (id: string) => void;

  shareTarget: ShareModalTarget | null;
  setShareTarget: React.Dispatch<React.SetStateAction<ShareModalTarget | null>>;
  previewSharedPayload: SharedPassPayload | null;
  setPreviewSharedPayload: React.Dispatch<React.SetStateAction<SharedPassPayload | null>>;

  legalDrawer: LegalDrawerState;
  setLegalDrawer: React.Dispatch<React.SetStateAction<LegalDrawerState>>;
  apiSettingsModal: ApiSettingsModalState;
  setApiSettingsModal: React.Dispatch<React.SetStateAction<ApiSettingsModalState>>;

  isExternalSyncHubOpen: boolean;
  setIsExternalSyncHubOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isNotificationSettingsOpen: boolean;
  setIsNotificationSettingsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isCollabHubOpen: boolean;
  setIsCollabHubOpen: React.Dispatch<React.SetStateAction<boolean>>;
  activeCollabRoom: ActiveCollabRoomState | null;
  setActiveCollabRoom: React.Dispatch<React.SetStateAction<ActiveCollabRoomState | null>>;
  activeYjsWorkspace: ActiveYjsWorkspaceState | null;
  setActiveYjsWorkspace: React.Dispatch<React.SetStateAction<ActiveYjsWorkspaceState | null>>;

  jumpToDate: (date: string) => void;
  handleToday: () => void;
  handleOpenCreateEvent: (seedOverrides?: Partial<EventComposerSeed>) => void;
  handleSelectCalendarEvent: (ev: CalendarEventItem) => void;
  handleSelectSingleProjectWithJump: (projectId: string) => void;
  handleUpdateEventProject: EventDetailProps['onUpdateProject'];
  handleUpdateEventTimeZone: EventDetailProps['onUpdateTimeZone'];
  handleUpdateEventLocation: EventDetailProps['onUpdateLocation'];
  handleUpdateEventFields: EventDetailProps['onUpdateEventFields'];
  handleAddChecklistItem: EventDetailProps['onAddChecklistItem'];
  handleUpdateChecklistItemText: EventDetailProps['onUpdateChecklistItemText'];
  handleDeleteChecklistItem: EventDetailProps['onDeleteChecklistItem'];
  handleToggleComplete: EventDetailProps['onToggleComplete'];
  handleToggleChecklistItem: EventDetailProps['onToggleChecklistItem'];
  handleRequestReverseMilestones: () => void;
  handleExportWorkspaceJson: () => void;
  handleAutoRebalanceSchedule: (targetDate?: string) => void;
  handleImportSharedPassPayload: NonNullable<SharedStandaloneProps['onImportToWorkspace']>;
  handleLaunchE2eeSharePass: NonNullable<SharePassProps['onLaunchE2eeSharePass']>;
  handleLaunchLiveCollabFromShareModal: NonNullable<SharePassProps['onLaunchLiveCollab']>;
  handleFocusEventFromNotification: (evId: string, evDate?: string) => void;
  handleApplyProposalToWorkspace: LiveCollabProps['onApplyProposalToWorkspace'];
  handlePullRunsheetToWorkspace: LiveCollabProps['onPullRunsheetToWorkspace'];
  handleSyncYjsWorkspaceToLocalVault: YjsWorkspaceProps['onSyncWorkspaceToLocalVault'];
}

export const AppModalHost: React.FC<AppModalHostProps> = ({
  lt,
  showToast,
  viewMode,
  setViewMode,
  selectedDate,
  events,
  projects,
  selectedProjectId,
  setSelectedProjectId,
  selectedProjectIds,
  selectedEvent,
  setSelectedEvent,
  selectedEventHasConflict,
  isSidebarOpen,
  setIsSidebarOpen,
  isVaultEncrypted,
  onLockNow,
  onReturnToIntroGate,
  tzPrefs,
  pwaInstall,
  externalSync,
  reminders,
  collab,
  reminderLeadMinutes,
  setReminderLeadMinutes,
  deleteModalState,
  setDeleteModalState,
  requestDeleteEvent,
  requestDeleteProject,
  composerSeed,
  setComposerSeed,
  handleCreateManualEvent,
  isCommandPaletteOpen,
  setIsCommandPaletteOpen,
  setHistoryOpenTick,
  paletteIcsInputRef,
  isProjectModalOpen,
  setIsProjectModalOpen,
  editingProject,
  setEditingProject,
  isProjectManagementOpen,
  setIsProjectManagementOpen,
  createProject,
  updateProject,
  toggleProjectInComparison,
  shareTarget,
  setShareTarget,
  previewSharedPayload,
  setPreviewSharedPayload,
  legalDrawer,
  setLegalDrawer,
  apiSettingsModal,
  setApiSettingsModal,
  isExternalSyncHubOpen,
  setIsExternalSyncHubOpen,
  isNotificationSettingsOpen,
  setIsNotificationSettingsOpen,
  isCollabHubOpen,
  setIsCollabHubOpen,
  activeCollabRoom,
  setActiveCollabRoom,
  activeYjsWorkspace,
  setActiveYjsWorkspace,
  jumpToDate,
  handleToday,
  handleOpenCreateEvent,
  handleSelectCalendarEvent,
  handleSelectSingleProjectWithJump,
  handleUpdateEventProject,
  handleUpdateEventTimeZone,
  handleUpdateEventLocation,
  handleUpdateEventFields,
  handleAddChecklistItem,
  handleUpdateChecklistItemText,
  handleDeleteChecklistItem,
  handleToggleComplete,
  handleToggleChecklistItem,
  handleRequestReverseMilestones,
  handleExportWorkspaceJson,
  handleAutoRebalanceSchedule,
  handleImportSharedPassPayload,
  handleLaunchE2eeSharePass,
  handleLaunchLiveCollabFromShareModal,
  handleFocusEventFromNotification,
  handleApplyProposalToWorkspace,
  handlePullRunsheetToWorkspace,
  handleSyncYjsWorkspaceToLocalVault,
}) => {
  return (
    <React.Suspense fallback={null}>
      {/* 3. 삭제 확인 모달 (일정 & 프로젝트 공용) */}
      <DeleteConfirmationModal
        isOpen={deleteModalState.isOpen}
        title={deleteModalState.title}
        itemName={deleteModalState.itemName}
        itemType={deleteModalState.itemType}
        isRecurringSeries={deleteModalState.isRecurringSeries}
        occurrenceDateLabel={deleteModalState.occurrenceDateLabel}
        onConfirmSingleOccurrence={deleteModalState.onConfirmSingleOccurrence}
        onConfirm={deleteModalState.onConfirm}
        onClose={() => setDeleteModalState((prev) => ({ ...prev, isOpen: false }))}
      />

      {/* 4. 일정 상세 모달 (데스크톱은 월·주 뷰 / 모바일 < lg는 일간 뷰에서도 바텀 시트로 노출) */}
      {(viewMode === 'month' || viewMode === 'week' || viewMode === 'agenda') && (
        <div className={viewMode === 'agenda' ? 'lg:hidden' : undefined}>
          <EventDetailModal
            event={selectedEvent}
            viewerTimeZone={tzPrefs.viewerTimeZone}
            projects={projects}
            onUpdateProject={handleUpdateEventProject}
            onUpdateTimeZone={handleUpdateEventTimeZone}
            onUpdateLocation={handleUpdateEventLocation}
            onUpdateEventFields={handleUpdateEventFields}
            onAddChecklistItem={handleAddChecklistItem}
            onUpdateChecklistItemText={handleUpdateChecklistItemText}
            onDeleteChecklistItem={handleDeleteChecklistItem}
            hasConflict={selectedEventHasConflict}
            onClose={() => setSelectedEvent(null)}
            onDelete={(id) => {
              setSelectedEvent(null);
              requestDeleteEvent(id);
            }}
            onToggleComplete={handleToggleComplete}
            onToggleChecklistItem={handleToggleChecklistItem}
            onShare={(ev) => {
              setSelectedEvent(null);
              setShareTarget({ kind: 'event', event: ev });
            }}
          />
        </div>
      )}

      {/* 4-2. 수동 새 일정 빠른 등록 모달 */}
      {composerSeed && (
        <EventComposerModal
          isOpen={Boolean(composerSeed)}
          seed={composerSeed}
          viewerTimeZone={tzPrefs.viewerTimeZone}
          existingEvents={events}
          projects={projects}
          onClose={() => setComposerSeed(null)}
          onSubmit={(draft) => {
            handleCreateManualEvent(draft);
            setComposerSeed(null);
          }}
        />
      )}

      {/* 4-3. 통합 검색 및 빠른 명령 팔레트 (Cmd/Ctrl + K) */}
      <CommandPaletteModal
        isOpen={isCommandPaletteOpen}
        events={events}
        projects={projects}
        selectedProjectId={selectedProjectId}
        viewMode={viewMode}
        isSidebarOpen={isSidebarOpen}
        isVaultEncrypted={isVaultEncrypted}
        onClose={() => setIsCommandPaletteOpen(false)}
        onSelectEvent={(ev) => {
          jumpToDate(ev.date);
          handleSelectCalendarEvent(ev);
        }}
        onSelectProject={handleSelectSingleProjectWithJump}
        onOpenCreateEvent={(prefillTitle) => {
          handleOpenCreateEvent(prefillTitle ? { title: prefillTitle } : undefined);
        }}
        onOpenCreateProject={() => {
          setEditingProject(null);
          setIsProjectModalOpen(true);
        }}
        onChangeViewMode={setViewMode}
        onToday={handleToday}
        onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
        onLockVault={() => {
          if (isVaultEncrypted) {
            onLockNow();
          } else {
            onReturnToIntroGate();
          }
        }}
        onTriggerReverseMilestones={() => handleRequestReverseMilestones()}
        onTriggerImportIcs={() => paletteIcsInputRef.current?.click()}
        onExportWorkspaceJson={handleExportWorkspaceJson}
        onAutoRebalance={() => {
          handleAutoRebalanceSchedule(viewMode === 'agenda' ? selectedDate : undefined);
        }}
        hasDualTimeZone={Boolean(tzPrefs.secondaryTimeZone)}
        onToggleDualTimeZone={() => {
          if (tzPrefs.secondaryTimeZone) {
            tzPrefs.setSecondaryTimeZone(null);
            showToast(
              lt(
                '보조 시간대 표시가 해제되었습니다.',
                'Secondary time zone cleared.',
                '補助時間帯表示を解除しました。'
              )
            );
          } else {
            const fallbackSecondary =
              tzPrefs.viewerTimeZone === 'UTC' ? 'Asia/Seoul' : 'UTC';
            tzPrefs.setSecondaryTimeZone(fallbackSecondary);
            showToast(
              lt(
                `글로벌 보조 시간대(${fallbackSecondary === 'UTC' ? 'UTC' : 'KST'}) 듀얼 축이 활성화되었습니다.`,
                `Dual time zone axis (${fallbackSecondary === 'UTC' ? 'UTC' : 'KST'}) enabled.`,
                `デュアル時間帯軸（${fallbackSecondary === 'UTC' ? 'UTC' : 'KST'}）を有効にしました。`
              )
            );
          }
        }}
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
        canInstallPwa={!pwaInstall.isInstalled && pwaInstall.isInstallable}
        onInstallPwa={() => {
          void pwaInstall.install().then((accepted) => {
            if (accepted) {
              showToast(
                lt(
                  '오프라인 현장 앱 설치가 완료되었습니다.',
                  'Offline field app installed.',
                  'オフラインアプリのインストールが完了しました。'
                )
              );
            }
          });
        }}
        onOpenHistoryPopover={() => setHistoryOpenTick(Date.now())}
        onOpenExternalSync={() => setIsExternalSyncHubOpen(true)}
        onSyncAllExternal={() => {
          void externalSync.syncAccounts();
        }}
        syncedAccountCount={externalSync.stats.accountCount}
        onOpenCollabHub={() => setIsCollabHubOpen(true)}
        collabRoomCount={collab.savedRooms.length}
      />

      {/* 5. 프로젝트 등록/수정 모달 */}
      <ProjectModal
        isOpen={isProjectModalOpen}
        onClose={() => {
          setIsProjectModalOpen(false);
          setEditingProject(null);
        }}
        initialProject={editingProject}
        onSubmit={(data) => {
          if (editingProject) {
            updateProject(editingProject.id, data);
          } else {
            const created = createProject(data);
            setSelectedProjectId(created.id);
            if (created.startDate) {
              jumpToDate(created.startDate);
            }
          }
        }}
      />

      {/* 6. 프로젝트 관리 모달 */}
      <ProjectManagementModal
        isOpen={isProjectManagementOpen}
        onClose={() => setIsProjectManagementOpen(false)}
        projects={projects}
        events={events}
        selectedProjectId={selectedProjectId}
        selectedProjectIds={selectedProjectIds}
        onSelectProject={handleSelectSingleProjectWithJump}
        onToggleCompareProject={toggleProjectInComparison}
        onOpenCreateModal={() => {
          setEditingProject(null);
          setIsProjectModalOpen(true);
        }}
        onEditProject={(proj) => {
          setEditingProject(proj);
          setIsProjectModalOpen(true);
        }}
        onRequestDeleteProject={requestDeleteProject}
        onUpdateProject={updateProject}
        onShareProject={(proj) => setShareTarget({ kind: 'project', project: proj })}
      />

      {/* 6-2. 일정·프로젝트 브리핑 패스 공유 모달 (정적 스냅샷 + 실시간 Yjs E2EE 공동편집) */}
      <SharePassModal
        target={shareTarget}
        events={events}
        projects={projects}
        viewerTimeZone={tzPrefs.viewerTimeZone}
        onClose={() => setShareTarget(null)}
        onPreviewStandalone={(payload) => setPreviewSharedPayload(payload)}
        onLaunchE2eeSharePass={handleLaunchE2eeSharePass}
        onLaunchLiveCollab={handleLaunchLiveCollabFromShareModal}
        showToast={showToast}
      />

      {/* 6-3. 발신자용 수신자 전용 화면 미리보기 오버레이 */}
      {previewSharedPayload && (
        <div className="fixed inset-0 z-[60] overflow-y-auto">
          <SharedPassStandaloneView
            payload={previewSharedPayload}
            isPreviewMode={true}
            onImportToWorkspace={(pl, slotIdx) => {
              setPreviewSharedPayload(null);
              handleImportSharedPassPayload(pl, slotIdx);
            }}
            onExit={() => setPreviewSharedPayload(null)}
          />
        </div>
      )}

      {/* 6-4. 법적 고지 · 개인정보처리방침 · 제작 노트 슬라이드오버 */}
      <LegalAndColophonDrawer
        isOpen={legalDrawer.isOpen}
        initialTab={legalDrawer.tab}
        onClose={() => setLegalDrawer((prev) => ({ ...prev, isOpen: false }))}
        onCopySuccess={showToast}
      />

      {/* 6-5. Cloud API 설정 모달 (저장된 키 401 만료·권한 오류 시 자동 오픈) */}
      <ApiSettingsModal
        isOpen={apiSettingsModal.isOpen}
        alertMessage={apiSettingsModal.alertMessage}
        onClose={() => setApiSettingsModal({ isOpen: false, alertMessage: null })}
        showToast={showToast}
      />

      {/* 6-6. 외부 캘린더 & CalDAV 통합 동기화 허브 모달 */}
      <ExternalSyncHubModal
        isOpen={isExternalSyncHubOpen}
        onClose={() => setIsExternalSyncHubOpen(false)}
        isVaultEncrypted={isVaultEncrypted}
        projects={projects}
        syncState={externalSync.syncState}
        googleConfigured={externalSync.stats.googleConfigured}
        hasGoogleSessionToken={externalSync.stats.hasGoogleSessionToken}
        microsoftStatus={externalSync.microsoftStatus}
        isSyncing={externalSync.isSyncing}
        syncingAccountId={externalSync.syncingAccountId}
        hasCalDavPasswordInMemory={externalSync.hasCalDavPasswordInMemory}
        onConnectGoogle={externalSync.connectGoogleAccount}
        onConnectMicrosoft={externalSync.connectMicrosoftAccount}
        onConnectCalDav={externalSync.connectCalDavAccount}
        onDisconnectAccount={externalSync.disconnectAccount}
        onUpdateCalendar={externalSync.updateSubscribedCalendar}
        onSetSessionCalDavPassword={externalSync.setSessionCalDavPassword}
        onSyncAll={() => externalSync.syncAccounts()}
        onSyncAccount={(accId) => externalSync.syncAccounts(accId)}
        onResolveConflict={externalSync.resolveSyncConflict}
      />

      {/* 6-7. 외부 클라우드 캘린더 원격 반영(생성·수정·삭제) 사전 승인 확인 모달 */}
      <OutboundSyncConfirmModal
        plan={externalSync.pendingOutboundPlan}
        isExecuting={externalSync.isExecutingOutbound}
        onConfirm={() => {
          void externalSync.confirmAndExecuteOutboundPlan();
        }}
        onCancel={externalSync.cancelOutboundPlan}
      />

      {/* 6-8. 고급 알림 엔진 · 커스텀 리드타임 · 백그라운드 푸시 설정 모달 */}
      <NotificationSettingsModal
        isOpen={isNotificationSettingsOpen}
        onClose={() => setIsNotificationSettingsOpen(false)}
        isVaultEncrypted={isVaultEncrypted}
        prefs={reminders.prefs}
        notificationPermission={reminders.notificationPermission}
        capabilities={reminders.capabilities}
        upcomingAlerts={reminders.upcomingAlerts}
        isWebPushSubscribed={reminders.isWebPushSubscribed}
        isPushBusy={reminders.isPushBusy}
        pendingOfflineSyncCount={reminders.pendingOfflineSyncCount}
        onUpdatePrefs={reminders.updateNotificationPrefs}
        onToggleDefaultLeadMinute={reminders.toggleDefaultLeadMinute}
        onAddCustomDefaultLeadMinute={reminders.addCustomDefaultLeadMinute}
        onRequestPermission={reminders.requestBrowserNotificationPermission}
        onEnableWebPush={reminders.enableWebPushSubscription}
        onDisableWebPush={reminders.disableWebPushSubscription}
        onSendTestAlert={reminders.sendTestBackgroundNotification}
        onSnoozeAlert={reminders.snoozeScheduledAlert}
        onDismissAlert={reminders.dismissScheduledAlert}
        onSelectScheduledEvent={(evId, evDate) => {
          handleFocusEventFromNotification(evId, evDate);
        }}
        showToast={showToast}
      />

      {/* 6-9. 실시간 다자간 협업 룸 허브 (E2EE SharePass CRDT · Proposals · 공동 런시트) */}
      <CollabHubModal
        isOpen={isCollabHubOpen}
        onClose={() => setIsCollabHubOpen(false)}
        events={events}
        projects={projects}
        selectedDate={selectedDate}
        selectedProjectId={selectedProjectId}
        profile={collab.profile}
        onUpdateDisplayName={collab.updateDisplayName}
        savedRooms={collab.savedRooms}
        isCreatingRoom={collab.isCreatingRoom}
        onOpenRoom={(rm) => {
          const existing = collab.savedRooms.find((s) => s.roomId === rm.roomId);
          const resolvedKind = rm.kind || existing?.kind || 'proposal';
          collab.upsertSavedRoom({
            roomId: rm.roomId,
            kind: resolvedKind,
            shareKind: existing?.shareKind,
            localTitle:
              existing?.localTitle ||
              lt(
                `협업 룸 (${rm.roomId.slice(-6)})`,
                `Collab Room (${rm.roomId.slice(-6)})`,
                `コラボルーム (${rm.roomId.slice(-6)})`
              ),
            isE2ee: Boolean(rm.roomKeyBase64Url || existing?.isE2ee),
            roomKeyBase64Url: rm.roomKeyBase64Url || existing?.roomKeyBase64Url,
            hostSecret: rm.hostSecret || existing?.hostSecret,
            linkedEventId: rm.linkedEventId || existing?.linkedEventId,
            linkedProjectId: rm.linkedProjectId || existing?.linkedProjectId,
            autoSyncToVault: existing?.autoSyncToVault,
            createdAt: existing?.createdAt || new Date().toISOString(),
            lastOpenedAt: new Date().toISOString(),
          });
          setIsCollabHubOpen(false);
          if (resolvedKind === 'sharepass-crdt') {
            setActiveYjsWorkspace({
              docId: rm.roomId,
              masterKeyB64u: rm.roomKeyBase64Url || existing?.roomKeyBase64Url,
              linkedEventId: rm.linkedEventId || existing?.linkedEventId,
              linkedProjectId: rm.linkedProjectId || existing?.linkedProjectId,
            });
          } else {
            setActiveCollabRoom(rm);
          }
        }}
        onJoinRoomByInvite={(roomId, roomKeyBase64Url) => {
          const existing = collab.savedRooms.find((s) => s.roomId === roomId);
          const nowIso = new Date().toISOString();
          collab.upsertSavedRoom({
            roomId,
            kind: existing?.kind || 'proposal',
            localTitle:
              existing?.localTitle ||
              lt(
                `참여 협업 룸 (${roomId.slice(-6)})`,
                `Joined Collab Room (${roomId.slice(-6)})`,
                `参加コラボルーム (${roomId.slice(-6)})`
              ),
            isE2ee: Boolean(roomKeyBase64Url || existing?.isE2ee),
            roomKeyBase64Url: roomKeyBase64Url || existing?.roomKeyBase64Url,
            hostSecret: existing?.hostSecret,
            linkedEventId: existing?.linkedEventId,
            linkedProjectId: existing?.linkedProjectId,
            createdAt: existing?.createdAt || nowIso,
            lastOpenedAt: nowIso,
          });
          setIsCollabHubOpen(false);
          setActiveCollabRoom({
            roomId,
            roomKeyBase64Url: roomKeyBase64Url || existing?.roomKeyBase64Url,
            hostSecret: existing?.hostSecret,
            linkedEventId: existing?.linkedEventId,
            linkedProjectId: existing?.linkedProjectId,
          });
        }}
        onJoinSharePassByInvite={(docId, masterKeyB64u) => {
          const existing = collab.savedRooms.find((s) => s.roomId === docId);
          const nowIso = new Date().toISOString();
          collab.upsertSavedRoom({
            roomId: docId,
            kind: 'sharepass-crdt',
            shareKind: existing?.shareKind || 'event',
            localTitle:
              existing?.localTitle ||
              lt(
                `E2EE 공동편집 (${docId.slice(-6)})`,
                `E2EE Co-Edit (${docId.slice(-6)})`,
                `E2EE共同編集 (${docId.slice(-6)})`
              ),
            isE2ee: true,
            roomKeyBase64Url: masterKeyB64u,
            linkedEventId: existing?.linkedEventId,
            linkedProjectId: existing?.linkedProjectId,
            autoSyncToVault: existing?.autoSyncToVault ?? false,
            createdAt: existing?.createdAt || nowIso,
            lastOpenedAt: nowIso,
          });
          setIsCollabHubOpen(false);
          setActiveYjsWorkspace({
            docId,
            masterKeyB64u,
            linkedEventId: existing?.linkedEventId,
            linkedProjectId: existing?.linkedProjectId,
          });
        }}
        onCreateSharePassWorkspace={async ({ scope, event, project }) => {
          if (scope === 'event' && event) {
            const projName = event.projectId
              ? projects.find((p) => p.id === event.projectId)?.name
              : undefined;
            const payload = buildSingleEventSharePayload({
              event,
              viewerTimeZone: tzPrefs.viewerTimeZone,
              projectName: projName,
              theme: 'obsidian',
              includeMemo: true,
              includeChecklist: true,
            });
            await handleLaunchE2eeSharePass(payload, { kind: 'event', event });
            return;
          }
          if (scope === 'project' && project) {
            const payload = buildProjectSharePayload({
              project,
              events,
              viewerTimeZone: tzPrefs.viewerTimeZone,
              theme: 'obsidian',
              includeMemo: true,
              includeCompleted: true,
            });
            await handleLaunchE2eeSharePass(payload, { kind: 'project', project });
          }
        }}
        onRemoveSavedRoom={collab.removeSavedRoom}
        onCreateProposalRoom={(params) =>
          collab.createProposalRoom({
            ...params,
            existingEvents: events,
            linkedEventId: params.seedEvent?.id,
          })
        }
        onCreateRunsheetRoom={(params) => collab.createRunsheetRoom(params)}
        showToast={showToast}
      />

      {/* 6-10. 실시간 라이브 협업 스튜디오 모달 (WebSocket + E2EE Proposals / Runsheet) */}
      {activeCollabRoom && (
        <LiveCollabRoomView
          mode="modal"
          roomId={activeCollabRoom.roomId}
          roomKeyBase64Url={activeCollabRoom.roomKeyBase64Url}
          hostSecret={activeCollabRoom.hostSecret}
          linkedEventId={activeCollabRoom.linkedEventId}
          linkedProjectId={activeCollabRoom.linkedProjectId}
          linkedProjectEvents={
            activeCollabRoom.linkedProjectId
              ? events.filter((e) => e.projectId === activeCollabRoom.linkedProjectId)
              : undefined
          }
          participantId={collab.profile.participantId}
          displayName={collab.profile.displayName}
          colorHex={collab.profile.colorHex}
          viewerTimeZone={tzPrefs.viewerTimeZone}
          onUpdateDisplayName={collab.updateDisplayName}
          onClose={() => setActiveCollabRoom(null)}
          onApplyProposalToWorkspace={handleApplyProposalToWorkspace}
          onPullRunsheetToWorkspace={handlePullRunsheetToWorkspace}
          showToast={showToast}
        />
      )}

      {/* 6-11. 실시간 E2EE 공동편집 SharePass 워크스페이스 모달 (Yjs CRDT + AES-256-GCM) */}
      {activeYjsWorkspace && (
        <SharePassCollaborativeWorkspace
          mode="modal"
          docId={activeYjsWorkspace.docId}
          masterKeyB64u={activeYjsWorkspace.masterKeyB64u}
          linkedEventId={activeYjsWorkspace.linkedEventId}
          linkedProjectId={activeYjsWorkspace.linkedProjectId}
          autoSyncToVault={
            collab.savedRooms.find((r) => r.roomId === activeYjsWorkspace.docId)
              ?.autoSyncToVault ?? false
          }
          onToggleAutoSyncToVault={(enabled) => {
            const existing = collab.savedRooms.find(
              (r) => r.roomId === activeYjsWorkspace.docId
            );
            if (existing) {
              collab.upsertSavedRoom({
                ...existing,
                autoSyncToVault: enabled,
                lastOpenedAt: new Date().toISOString(),
              });
            }
          }}
          participantId={collab.profile.participantId}
          displayName={collab.profile.displayName}
          colorHex={collab.profile.colorHex}
          viewerTimeZone={tzPrefs.viewerTimeZone}
          onUpdateDisplayName={collab.updateDisplayName}
          onClose={() => setActiveYjsWorkspace(null)}
          onSyncWorkspaceToLocalVault={handleSyncYjsWorkspaceToLocalVault}
          showToast={showToast}
        />
      )}
    </React.Suspense>
  );
};
