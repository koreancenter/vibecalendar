import {
  ConnectedCalendarAccount,
  SubscribedExternalCalendar,
  VaultExternalSyncState,
} from '../types';
import {
  getCachedGoogleAccessToken,
  isGoogleClientConfigured,
} from '../services/sync/googleCalendarClient';

export const SYNC_META_STORAGE_KEY = 'vibe_external_sync_meta_v1';

export interface VaultSyncStateConfig {
  isEncrypted: boolean;
  initialSyncState?: VaultExternalSyncState;
  onEncryptedSyncStateChange: (syncState: VaultExternalSyncState) => void;
}

export interface RemoteCalendarDescriptor {
  remoteCalendarId: string;
  name: string;
  color: string;
  readOnlyRemote: boolean;
  isPrimary?: boolean;
}

export function createEmptySyncState(): VaultExternalSyncState {
  return {
    accounts: [],
    pendingDeletions: [],
    conflicts: [],
  };
}

export function readPlaintextSyncState(): VaultExternalSyncState {
  try {
    const raw = localStorage.getItem(SYNC_META_STORAGE_KEY);
    if (!raw) return createEmptySyncState();
    const parsed = JSON.parse(raw) as Partial<VaultExternalSyncState>;
    return {
      accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
      pendingDeletions: Array.isArray(parsed.pendingDeletions) ? parsed.pendingDeletions : [],
      conflicts: Array.isArray(parsed.conflicts) ? parsed.conflicts : [],
    };
  } catch {
    return createEmptySyncState();
  }
}

export function mergeSubscribedCalendars(
  remoteCalendars: RemoteCalendarDescriptor[],
  existingAccount: ConnectedCalendarAccount | undefined,
  idPrefix: string,
  lt: (ko: string, en: string, ja: string) => string
): SubscribedExternalCalendar[] {
  const now = Date.now();
  return remoteCalendars.map((rc, idx) => {
    const prevCal = existingAccount?.calendars.find(
      (c) => c.remoteCalendarId === rc.remoteCalendarId
    );
    if (prevCal) {
      return {
        ...prevCal,
        name: rc.name,
        color: rc.color,
        readOnlyRemote: rc.readOnlyRemote,
      };
    }
    return {
      id: `${idPrefix}-${now}-${idx}`,
      remoteCalendarId: rc.remoteCalendarId,
      name: rc.name,
      color: rc.color,
      enabled: Boolean(rc.isPrimary) || idx === 0,
      readOnlyRemote: rc.readOnlyRemote,
      syncMode: 'read_only_masking',
      maskLabel: lt(
        `외부 일정 (${rc.name})`,
        `External Event (${rc.name})`,
        `外部予定 (${rc.name})`
      ),
      pushLocalProjectEvents: false,
      defaultCategory: '업무',
      conflictPolicy: 'manual_review',
    };
  });
}

export function validateMicrosoftAuthPopupUrl(
  rawUrl: string,
  lt: (ko: string, en: string, ja: string) => string
): string {
  let parsedAuthUrl: URL;
  try {
    parsedAuthUrl = new URL(rawUrl);
  } catch {
    throw new Error(
      lt(
        '유효하지 않은 OAuth 인증 URL입니다.',
        'Invalid OAuth authorization URL.',
        '無効なOAuth認証URLです。'
      )
    );
  }
  if (
    parsedAuthUrl.protocol !== 'https:' ||
    !/^login\.microsoftonline\.(com|us|de|cn)$/i.test(parsedAuthUrl.hostname)
  ) {
    throw new Error(
      lt(
        '허용되지 않은 OAuth 인증 호스트입니다.',
        'Disallowed OAuth authorization host.',
        '許可されていないOAuth認証ホストです。'
      )
    );
  }
  return parsedAuthUrl.href;
}

export function computeExternalSyncStats(syncState: VaultExternalSyncState) {
  let enabledCalendarCount = 0;
  let maskedCalendarCount = 0;
  let bidirectionalCalendarCount = 0;
  for (const acc of syncState.accounts) {
    for (const cal of acc.calendars) {
      if (!cal.enabled) continue;
      enabledCalendarCount += 1;
      if (cal.syncMode === 'read_only_masking') maskedCalendarCount += 1;
      else bidirectionalCalendarCount += 1;
    }
  }
  return {
    accountCount: syncState.accounts.length,
    enabledCalendarCount,
    maskedCalendarCount,
    bidirectionalCalendarCount,
    conflictCount: syncState.conflicts.length,
    pendingDeletionCount: syncState.pendingDeletions.length,
    googleConfigured: isGoogleClientConfigured(),
    hasGoogleSessionToken: Boolean(getCachedGoogleAccessToken()),
  };
}
