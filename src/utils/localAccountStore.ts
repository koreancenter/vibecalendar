import {
  INITIAL_CALENDAR_EVENTS,
  LEGACY_REAL_NAME_EVENT_IDS,
  LEGACY_REAL_NAME_PROJECT_IDS,
} from '../data/sampleEvents';
import { INITIAL_PROJECTS, PROJECT_STATUS_MAP } from '../constants/projects';
import { normalizePlaceAndAddress } from '../shared/locationUtils';
import {
  CalendarEventItem,
  NotificationEnginePreferences,
  ProjectItem,
  SavedCollabRoomItem,
  VaultExternalSyncState,
} from '../types';
import {
  factoryResetLocalWorkspace,
  isWebCryptoAvailable,
  PinLengthOption,
  readPlaintextWorkspaceBundle,
  readStoredVaultEnvelope,
  unlockEncryptedVault,
  VAULT_STORAGE_KEY,
  VaultInvalidPinError,
  VaultPlaintextBundle,
  zeroOutArrayBuffer,
  zeroOutBytes,
} from './vaultCrypto';
import {
  clearBiometricSlot,
  enrollBiometricForDek,
  readStoredBiometricSlot,
  unlockDekWithBiometrics,
} from './webauthnBiometrics';
import { pickLocaleText } from '../i18n/useLocaleText';

export const LOCAL_ACCOUNTS_REGISTRY_KEY = 'vibe_local_accounts_v1';
export const ACCOUNT_VAULT_PREFIX = 'vibe_account_vault_v3:';
export const ACCOUNT_BIOMETRIC_OWNER_KEY = 'vibe_vault_biometric_account_id_v1';
export const ACCOUNT_SESSION_EVENT_KEY = 'vibe_account_session_event_v1';
export const ACCOUNT_LOCKOUT_PREFIX = 'vibe_account_lockout_v1:';
export const GUEST_SESSION_PREFIX = 'vibe_guest_session_v1:';
const GUEST_ACTIVE_KEY = `${GUEST_SESSION_PREFIX}active`;
const GUEST_BUNDLE_KEY = `${GUEST_SESSION_PREFIX}bundle`;

export const ACCOUNT_PBKDF2_ITERATIONS = 600_000;
export const MIN_PASSPHRASE_LENGTH = 8;

const LOCKOUT_BASE_SECONDS = 30;
const LOCKOUT_THRESHOLD = 5;

export interface LocalAccountMeta {
  id: string;
  username: string;
  usernameKey: string;
  createdAt: string;
  lastSignedInAt: string;
  hasQuickPin: boolean;
  quickPinLength?: PinLengthOption;
  hasRecoveryKey: boolean;
  hasBiometrics: boolean;
}

interface WrappedDekSlot {
  saltBase64: string;
  wrapIvBase64: string;
  wrappedDekBase64: string;
  iterations: number;
}

export interface EncryptedAccountVaultV3 {
  version: 3;
  accountId: string;
  cipher: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256';
  passwordSlot: WrappedDekSlot;
  quickPinSlot?: WrappedDekSlot & { pinLength: PinLengthOption };
  recoverySlot?: WrappedDekSlot;
  dataIvBase64: string;
  ciphertextBase64: string;
  updatedAt: string;
}

export interface AccountLockoutState {
  failedAttempts: number;
  lockoutUntilMs: number;
}

export interface PassphraseStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  labelKey: 'too_short' | 'weak' | 'fair' | 'strong' | 'very_strong';
  isValid: boolean;
}

export class AccountInvalidCredentialError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AccountInvalidCredentialError';
  }
}

export type AccountSessionBroadcastAction = 'sign_out' | 'lock' | 'account_deleted';

export interface AccountSessionBroadcastPayload {
  action: AccountSessionBroadcastAction;
  accountId?: string;
  ts: number;
  nonce: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function generateAccountId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, 40);
}

export function usernameToKey(raw: string): string {
  return normalizeUsername(raw).toLowerCase();
}

export function createEmptyWorkspaceBundle(): VaultPlaintextBundle {
  return {
    events: [],
    projects: [],
    selectedProjectIds: [],
  };
}

export function createGuestSampleBundle(): VaultPlaintextBundle {
  return {
    events: INITIAL_CALENDAR_EVENTS.map((ev) => ({
      ...ev,
      checklist: ev.checklist ? ev.checklist.map((item) => ({ ...item })) : undefined,
    })),
    projects: INITIAL_PROJECTS.map((p) => ({ ...p })),
    selectedProjectIds: [],
  };
}

export function evaluatePassphraseStrength(passphrase: string): PassphraseStrengthResult {
  const len = passphrase.length;
  if (len < MIN_PASSPHRASE_LENGTH) {
    return { score: 0, labelKey: 'too_short', isValid: false };
  }

  let variety = 0;
  if (/[a-z]/.test(passphrase)) variety += 1;
  if (/[A-Z]/.test(passphrase)) variety += 1;
  if (/[0-9]/.test(passphrase)) variety += 1;
  if (/[^a-zA-Z0-9\s]/.test(passphrase)) variety += 1;
  const wordCount = passphrase.trim().split(/\s+/).filter(Boolean).length;

  let points = 0;
  if (len >= 8) points += 1;
  if (len >= 12) points += 1;
  if (len >= 16 || wordCount >= 3) points += 1;
  if (variety >= 3) points += 1;
  if (variety >= 4 && len >= 12) points += 1;

  const clamped = Math.min(4, Math.max(1, points)) as 1 | 2 | 3 | 4;
  const labelMap: Record<1 | 2 | 3 | 4, PassphraseStrengthResult['labelKey']> = {
    1: 'weak',
    2: 'fair',
    3: 'strong',
    4: 'very_strong',
  };
  return {
    score: clamped,
    labelKey: labelMap[clamped],
    isValid: true,
  };
}

const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRecoveryKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  let out = '';
  for (let i = 0; i < 24; i++) {
    if (i > 0 && i % 4 === 0) out += '-';
    out += RECOVERY_ALPHABET[bytes[i] % RECOVERY_ALPHABET.length];
  }
  zeroOutBytes(bytes);
  return out;
}

function normalizeRecoveryKey(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function isValidEventItem(item: unknown): item is CalendarEventItem {
  if (!item || typeof item !== 'object') return false;
  const e = item as Record<string, unknown>;
  return (
    typeof e.id === 'string' &&
    typeof e.title === 'string' &&
    typeof e.date === 'string' &&
    typeof e.startTime === 'string' &&
    typeof e.endTime === 'string'
  );
}

function isValidProjectItem(item: unknown): item is ProjectItem {
  if (!item || typeof item !== 'object') return false;
  const p = item as Record<string, unknown>;
  return (
    typeof p.id === 'string' &&
    p.id.length > 0 &&
    typeof p.name === 'string' &&
    p.name.length > 0 &&
    typeof p.color === 'string' &&
    /^#[0-9a-fA-F]{3,8}$/.test(p.color) &&
    typeof p.status === 'string' &&
    p.status in PROJECT_STATUS_MAP &&
    typeof p.createdAt === 'string'
  );
}

/**
 * Strictly normalizes a decrypted account bundle.
 * Always defaults missing arrays to empty `[]` — never injects sample fixtures.
 */
export function normalizeAccountBundle(
  parsed: Partial<VaultPlaintextBundle> | null | undefined
): VaultPlaintextBundle {
  if (!parsed || typeof parsed !== 'object') {
    return createEmptyWorkspaceBundle();
  }

  const events = Array.isArray(parsed.events)
    ? parsed.events
        .filter(
          (item): item is CalendarEventItem =>
            isValidEventItem(item) && !LEGACY_REAL_NAME_EVENT_IDS.has(item.id)
        )
        .map((item) => {
          const { location, locationAddress } = normalizePlaceAndAddress(
            item.location,
            item.locationAddress
          );
          return { ...item, location, locationAddress };
        })
    : [];

  const projects = Array.isArray(parsed.projects)
    ? parsed.projects.filter(
        (item): item is ProjectItem =>
          isValidProjectItem(item) && !LEGACY_REAL_NAME_PROJECT_IDS.has(item.id)
      )
    : [];

  const selectedProjectIds = Array.isArray(parsed.selectedProjectIds)
    ? parsed.selectedProjectIds.filter(
        (id): id is string =>
          typeof id === 'string' && id !== 'all' && !LEGACY_REAL_NAME_PROJECT_IDS.has(id)
      )
    : [];

  const syncState: VaultExternalSyncState | undefined =
    parsed.syncState && typeof parsed.syncState === 'object'
      ? {
          accounts: Array.isArray(parsed.syncState.accounts) ? parsed.syncState.accounts : [],
          pendingDeletions: Array.isArray(parsed.syncState.pendingDeletions)
            ? parsed.syncState.pendingDeletions
            : [],
          conflicts: Array.isArray(parsed.syncState.conflicts) ? parsed.syncState.conflicts : [],
        }
      : undefined;

  const notificationPrefs: NotificationEnginePreferences | undefined =
    parsed.notificationPrefs && typeof parsed.notificationPrefs === 'object'
      ? {
          enabled: Boolean(parsed.notificationPrefs.enabled),
          defaultLeadMinutes: Array.isArray(parsed.notificationPrefs.defaultLeadMinutes)
            ? parsed.notificationPrefs.defaultLeadMinutes.filter(
                (n): n is number =>
                  typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 10080
              )
            : [10],
          allDayNotifyHour:
            typeof parsed.notificationPrefs.allDayNotifyHour === 'number' &&
            parsed.notificationPrefs.allDayNotifyHour >= 0 &&
            parsed.notificationPrefs.allDayNotifyHour <= 23
              ? Math.round(parsed.notificationPrefs.allDayNotifyHour)
              : null,
          webPushEnabled: Boolean(parsed.notificationPrefs.webPushEnabled),
          backgroundSyncEnabled:
            parsed.notificationPrefs.backgroundSyncEnabled === undefined
              ? true
              : Boolean(parsed.notificationPrefs.backgroundSyncEnabled),
          privacyMaskWhenEncrypted:
            parsed.notificationPrefs.privacyMaskWhenEncrypted === undefined
              ? true
              : Boolean(parsed.notificationPrefs.privacyMaskWhenEncrypted),
        }
      : undefined;

  const collabRooms: SavedCollabRoomItem[] | undefined = Array.isArray(parsed.collabRooms)
    ? parsed.collabRooms.filter(
        (r): r is SavedCollabRoomItem =>
          Boolean(
            r &&
              typeof r === 'object' &&
              typeof r.roomId === 'string' &&
              (r.kind === 'proposal' ||
                r.kind === 'runsheet' ||
                r.kind === 'sharepass-crdt') &&
              typeof r.localTitle === 'string'
          )
      )
    : undefined;

  return {
    events,
    projects,
    selectedProjectIds,
    syncState,
    notificationPrefs,
    collabRooms,
  };
}

function getBiometricOwnerId(): string | null {
  try {
    return localStorage.getItem(ACCOUNT_BIOMETRIC_OWNER_KEY);
  } catch {
    return null;
  }
}

export function listLocalAccounts(): LocalAccountMeta[] {
  try {
    const raw = localStorage.getItem(LOCAL_ACCOUNTS_REGISTRY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const bioOwner = readStoredBiometricSlot() ? getBiometricOwnerId() : null;
    return parsed
      .filter(
        (item): item is LocalAccountMeta =>
          Boolean(
            item &&
              typeof item === 'object' &&
              typeof item.id === 'string' &&
              typeof item.username === 'string' &&
              typeof item.usernameKey === 'string'
          )
      )
      .map((item) => ({
        ...item,
        hasBiometrics: Boolean(bioOwner && bioOwner === item.id),
      }))
      .sort((a, b) => b.lastSignedInAt.localeCompare(a.lastSignedInAt));
  } catch {
    return [];
  }
}

function saveLocalAccountsRegistry(accounts: LocalAccountMeta[]): void {
  try {
    localStorage.setItem(LOCAL_ACCOUNTS_REGISTRY_KEY, JSON.stringify(accounts));
  } catch {
    // ignore quota error
  }
}

export function getLocalAccountMeta(accountId: string): LocalAccountMeta | null {
  return listLocalAccounts().find((a) => a.id === accountId) ?? null;
}

function updateAccountMeta(
  accountId: string,
  updater: (prev: LocalAccountMeta) => LocalAccountMeta
): LocalAccountMeta | null {
  const list = listLocalAccounts();
  let updated: LocalAccountMeta | null = null;
  const next = list.map((item) => {
    if (item.id === accountId) {
      updated = updater(item);
      return updated;
    }
    return item;
  });
  if (updated) saveLocalAccountsRegistry(next);
  return updated;
}

export function readAccountLockoutState(accountId: string): AccountLockoutState {
  try {
    const raw = localStorage.getItem(`${ACCOUNT_LOCKOUT_PREFIX}${accountId}`);
    if (!raw) return { failedAttempts: 0, lockoutUntilMs: 0 };
    const parsed = JSON.parse(raw) as Partial<AccountLockoutState>;
    const failedAttempts =
      typeof parsed.failedAttempts === 'number' && Number.isFinite(parsed.failedAttempts)
        ? Math.max(0, Math.floor(parsed.failedAttempts))
        : 0;
    const lockoutUntilMs =
      typeof parsed.lockoutUntilMs === 'number' && Number.isFinite(parsed.lockoutUntilMs)
        ? Math.max(0, parsed.lockoutUntilMs)
        : 0;
    return { failedAttempts, lockoutUntilMs };
  } catch {
    return { failedAttempts: 0, lockoutUntilMs: 0 };
  }
}

export function getRemainingLockoutSeconds(accountId: string): number {
  const { lockoutUntilMs } = readAccountLockoutState(accountId);
  if (lockoutUntilMs <= Date.now()) return 0;
  return Math.ceil((lockoutUntilMs - Date.now()) / 1000);
}

export function recordFailedAccountAttempt(accountId: string): {
  failedAttempts: number;
  lockoutSeconds: number;
} {
  const prev = readAccountLockoutState(accountId);
  const failedAttempts = prev.failedAttempts + 1;
  let lockoutSeconds = 0;
  let lockoutUntilMs = 0;

  if (failedAttempts >= LOCKOUT_THRESHOLD) {
    const exponent = Math.min(4, Math.floor((failedAttempts - LOCKOUT_THRESHOLD) / 2));
    lockoutSeconds = Math.min(300, LOCKOUT_BASE_SECONDS * Math.pow(2, exponent));
    lockoutUntilMs = Date.now() + lockoutSeconds * 1000;
  }

  try {
    localStorage.setItem(
      `${ACCOUNT_LOCKOUT_PREFIX}${accountId}`,
      JSON.stringify({ failedAttempts, lockoutUntilMs })
    );
  } catch {
    // ignore
  }

  return { failedAttempts, lockoutSeconds };
}

export function clearAccountLockout(accountId: string): void {
  try {
    localStorage.removeItem(`${ACCOUNT_LOCKOUT_PREFIX}${accountId}`);
  } catch {
    // ignore
  }
}

function slotAad(accountId: string, kind: 'pw' | 'pin' | 'rec' | 'data'): Uint8Array {
  return new TextEncoder().encode(`vibe-event-vault-${kind}-v3:${accountId}`);
}

async function deriveKek(
  secret: string,
  salt: Uint8Array,
  iterations: number
): Promise<CryptoKey> {
  if (!isWebCryptoAvailable()) {
    throw new Error(
      pickLocaleText(
        '이 브라우저는 Web Crypto 보안 암호화를 지원하지 않습니다.',
        'This browser does not support Web Crypto encryption.',
        'このブラウザはWeb Crypto暗号化に対応していません。'
      )
    );
  }
  let secretBytes: Uint8Array | null = null;
  try {
    secretBytes = new TextEncoder().encode(secret);
    const baseKey = await crypto.subtle.importKey(
      'raw',
      secretBytes as BufferSource,
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    );
    return await crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: salt as BufferSource,
        iterations,
        hash: 'SHA-256',
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  } finally {
    zeroOutBytes(secretBytes);
  }
}

async function importRawDek(rawDekBytes: Uint8Array): Promise<CryptoKey> {
  return await crypto.subtle.importKey(
    'raw',
    rawDekBytes as BufferSource,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function wrapDekSlot(
  accountId: string,
  kind: 'pw' | 'pin' | 'rec',
  rawDekBytes: Uint8Array,
  secret: string,
  iterations = ACCOUNT_PBKDF2_ITERATIONS
): Promise<WrappedDekSlot> {
  let salt: Uint8Array | null = null;
  let iv: Uint8Array | null = null;
  let aad: Uint8Array | null = null;
  let wrappedBuf: ArrayBuffer | null = null;
  let wrappedBytes: Uint8Array | null = null;

  try {
    salt = crypto.getRandomValues(new Uint8Array(16));
    iv = crypto.getRandomValues(new Uint8Array(12));
    aad = slotAad(accountId, kind);

    const kek = await deriveKek(secret, salt, iterations);
    wrappedBuf = await crypto.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv: iv as BufferSource,
        additionalData: aad as BufferSource,
        tagLength: 128,
      },
      kek,
      rawDekBytes as BufferSource
    );
    wrappedBytes = new Uint8Array(wrappedBuf);

    return {
      saltBase64: bytesToBase64(salt),
      wrapIvBase64: bytesToBase64(iv),
      wrappedDekBase64: bytesToBase64(wrappedBytes),
      iterations,
    };
  } finally {
    zeroOutBytes(salt, iv, aad, wrappedBytes);
    zeroOutArrayBuffer(wrappedBuf);
  }
}

async function unwrapDekSlot(
  accountId: string,
  kind: 'pw' | 'pin' | 'rec',
  slot: WrappedDekSlot,
  secret: string
): Promise<Uint8Array> {
  let salt: Uint8Array | null = null;
  let iv: Uint8Array | null = null;
  let wrapped: Uint8Array | null = null;
  let aad: Uint8Array | null = null;
  let rawBuf: ArrayBuffer | null = null;
  let view: Uint8Array | null = null;

  try {
    salt = base64ToBytes(slot.saltBase64);
    iv = base64ToBytes(slot.wrapIvBase64);
    wrapped = base64ToBytes(slot.wrappedDekBase64);
    aad = slotAad(accountId, kind);

    const kek = await deriveKek(secret, salt, slot.iterations);
    try {
      rawBuf = await crypto.subtle.decrypt(
        {
          name: 'AES-GCM',
          iv: iv as BufferSource,
          additionalData: aad as BufferSource,
          tagLength: 128,
        },
        kek,
        wrapped as BufferSource
      );
    } catch {
      const msg =
        kind === 'pin'
          ? pickLocaleText('빠른 PIN이 일치하지 않습니다.', 'Incorrect quick PIN.', 'クイックPINが一致しません。')
          : kind === 'rec'
          ? pickLocaleText('복구 키가 일치하지 않습니다.', 'Invalid recovery key.', 'リカバリーキーが一致しません。')
          : pickLocaleText('암호가 일치하지 않습니다.', 'Incorrect passphrase.', 'パスフレーズが一致しません。');
      throw new AccountInvalidCredentialError(msg);
    }

    view = new Uint8Array(rawBuf);
    const out = new Uint8Array(view.byteLength);
    out.set(view);
    view.fill(0);
    return out;
  } finally {
    zeroOutBytes(salt, iv, wrapped, aad, view);
    zeroOutArrayBuffer(rawBuf);
  }
}

async function encryptBundle(
  accountId: string,
  dekKey: CryptoKey,
  bundle: VaultPlaintextBundle
): Promise<{ dataIvBase64: string; ciphertextBase64: string }> {
  let iv: Uint8Array | null = null;
  let aad: Uint8Array | null = null;
  let plainBytes: Uint8Array | null = null;
  let cipherBuf: ArrayBuffer | null = null;
  let cipherBytes: Uint8Array | null = null;

  try {
    iv = crypto.getRandomValues(new Uint8Array(12));
    aad = slotAad(accountId, 'data');
    plainBytes = new TextEncoder().encode(JSON.stringify(bundle));
    cipherBuf = await crypto.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv: iv as BufferSource,
        additionalData: aad as BufferSource,
        tagLength: 128,
      },
      dekKey,
      plainBytes as BufferSource
    );
    cipherBytes = new Uint8Array(cipherBuf);
    return {
      dataIvBase64: bytesToBase64(iv),
      ciphertextBase64: bytesToBase64(cipherBytes),
    };
  } finally {
    zeroOutBytes(iv, aad, plainBytes, cipherBytes);
    zeroOutArrayBuffer(cipherBuf);
  }
}

async function decryptBundle(
  accountId: string,
  dekKey: CryptoKey,
  envelope: EncryptedAccountVaultV3
): Promise<VaultPlaintextBundle> {
  let iv: Uint8Array | null = null;
  let aad: Uint8Array | null = null;
  let cipher: Uint8Array | null = null;
  let plainBuf: ArrayBuffer | null = null;
  let plainBytes: Uint8Array | null = null;

  try {
    iv = base64ToBytes(envelope.dataIvBase64);
    aad = slotAad(accountId, 'data');
    cipher = base64ToBytes(envelope.ciphertextBase64);
    plainBuf = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: iv as BufferSource,
        additionalData: aad as BufferSource,
        tagLength: 128,
      },
      dekKey,
      cipher as BufferSource
    );
    plainBytes = new Uint8Array(plainBuf);
    const parsed = JSON.parse(new TextDecoder().decode(plainBytes)) as Partial<VaultPlaintextBundle>;
    return normalizeAccountBundle(parsed);
  } finally {
    zeroOutBytes(iv, aad, cipher, plainBytes);
    zeroOutArrayBuffer(plainBuf);
  }
}

export function readAccountEnvelope(accountId: string): EncryptedAccountVaultV3 | null {
  try {
    const raw = localStorage.getItem(`${ACCOUNT_VAULT_PREFIX}${accountId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<EncryptedAccountVaultV3>;
    if (
      parsed.version !== 3 ||
      parsed.accountId !== accountId ||
      parsed.cipher !== 'AES-256-GCM' ||
      !parsed.passwordSlot ||
      typeof parsed.dataIvBase64 !== 'string' ||
      typeof parsed.ciphertextBase64 !== 'string'
    ) {
      return null;
    }
    return parsed as EncryptedAccountVaultV3;
  } catch {
    return null;
  }
}

function writeAccountEnvelope(envelope: EncryptedAccountVaultV3): void {
  localStorage.setItem(`${ACCOUNT_VAULT_PREFIX}${envelope.accountId}`, JSON.stringify(envelope));
}

export async function createLocalAccount(params: {
  username: string;
  passphrase: string;
  quickPin?: string;
  quickPinLength?: PinLengthOption;
  generateRecovery?: boolean;
  initialBundle?: VaultPlaintextBundle;
}): Promise<{
  account: LocalAccountMeta;
  dekKey: CryptoKey;
  rawDekBytes: Uint8Array;
  bundle: VaultPlaintextBundle;
  recoveryKey?: string;
}> {
  const cleanName = normalizeUsername(params.username);
  if (!cleanName) {
    throw new Error(
      pickLocaleText('계정 이름을 입력해 주세요.', 'Please enter a username.', 'アカウント名を入力してください。')
    );
  }

  const key = usernameToKey(cleanName);
  const existingAccounts = listLocalAccounts();
  if (existingAccounts.some((a) => a.usernameKey === key)) {
    throw new Error(
      pickLocaleText(
        '이미 사용 중인 계정 이름입니다.',
        'That username already exists on this device.',
        'そのアカウント名はすでに使用されています。'
      )
    );
  }

  const strength = evaluatePassphraseStrength(params.passphrase);
  if (!strength.isValid) {
    throw new Error(
      pickLocaleText(
        `암호는 최소 ${MIN_PASSPHRASE_LENGTH}자 이상이어야 합니다.`,
        `Passphrase must be at least ${MIN_PASSPHRASE_LENGTH} characters.`,
        `パスフレーズは${MIN_PASSPHRASE_LENGTH}文字以上にしてください。`
      )
    );
  }

  const useQuickPin = Boolean(params.quickPin);
  const pinLen: PinLengthOption = params.quickPinLength === 6 ? 6 : 4;
  if (useQuickPin && !new RegExp(`^[0-9]{${pinLen}}$`).test(params.quickPin || '')) {
    throw new Error(
      pickLocaleText(
        `빠른 PIN은 숫자 ${pinLen}자리여야 합니다.`,
        `Quick PIN must be exactly ${pinLen} digits.`,
        `クイックPINは${pinLen}桁の数字にしてください。`
      )
    );
  }

  const accountId = generateAccountId();
  const bundle = normalizeAccountBundle(params.initialBundle ?? createEmptyWorkspaceBundle());

  let rawDekBytes: Uint8Array | null = null;
  let handoffSucceeded = false;

  try {
    rawDekBytes = crypto.getRandomValues(new Uint8Array(32));
    const dekKey = await importRawDek(rawDekBytes);
    const passwordSlot = await wrapDekSlot(accountId, 'pw', rawDekBytes, params.passphrase);

    let quickPinSlot: (WrappedDekSlot & { pinLength: PinLengthOption }) | undefined;
    if (useQuickPin && params.quickPin) {
      const wrappedPin = await wrapDekSlot(accountId, 'pin', rawDekBytes, params.quickPin);
      quickPinSlot = { ...wrappedPin, pinLength: pinLen };
    }

    let recoveryKey: string | undefined;
    let recoverySlot: WrappedDekSlot | undefined;
    if (params.generateRecovery) {
      recoveryKey = generateRecoveryKey();
      recoverySlot = await wrapDekSlot(
        accountId,
        'rec',
        rawDekBytes,
        normalizeRecoveryKey(recoveryKey)
      );
    }

    const encryptedData = await encryptBundle(accountId, dekKey, bundle);
    const nowIso = new Date().toISOString();

    const envelope: EncryptedAccountVaultV3 = {
      version: 3,
      accountId,
      cipher: 'AES-256-GCM',
      kdf: 'PBKDF2-SHA256',
      passwordSlot,
      quickPinSlot,
      recoverySlot,
      ...encryptedData,
      updatedAt: nowIso,
    };

    writeAccountEnvelope(envelope);

    const account: LocalAccountMeta = {
      id: accountId,
      username: cleanName,
      usernameKey: key,
      createdAt: nowIso,
      lastSignedInAt: nowIso,
      hasQuickPin: Boolean(quickPinSlot),
      quickPinLength: quickPinSlot?.pinLength,
      hasRecoveryKey: Boolean(recoverySlot),
      hasBiometrics: false,
    };

    saveLocalAccountsRegistry([account, ...existingAccounts]);
    handoffSucceeded = true;

    return {
      account,
      dekKey,
      rawDekBytes,
      bundle,
      recoveryKey,
    };
  } finally {
    if (!handoffSucceeded) {
      zeroOutBytes(rawDekBytes);
    }
  }
}

export async function signInWithPassphrase(
  accountId: string,
  passphrase: string
): Promise<{
  account: LocalAccountMeta;
  dekKey: CryptoKey;
  rawDekBytes: Uint8Array;
  bundle: VaultPlaintextBundle;
}> {
  const remaining = getRemainingLockoutSeconds(accountId);
  if (remaining > 0) {
    throw new Error(
      pickLocaleText(
        `${remaining}초 후 다시 시도해 주세요.`,
        `Too many failed attempts. Try again in ${remaining}s.`,
        `${remaining}秒後にもう一度お試しください。`
      )
    );
  }

  const envelope = readAccountEnvelope(accountId);
  const meta = getLocalAccountMeta(accountId);
  if (!envelope || !meta) {
    throw new Error(
      pickLocaleText(
        '로컬 계정을 찾을 수 없습니다.',
        'Local account not found.',
        'ローカルアカウントが見つかりません。'
      )
    );
  }

  let rawDekBytes: Uint8Array | null = null;
  let handoffSucceeded = false;
  try {
    rawDekBytes = await unwrapDekSlot(accountId, 'pw', envelope.passwordSlot, passphrase);
    const dekKey = await importRawDek(rawDekBytes);
    const bundle = await decryptBundle(accountId, dekKey, envelope);

    clearAccountLockout(accountId);
    const updated =
      updateAccountMeta(accountId, (prev) => ({
        ...prev,
        lastSignedInAt: new Date().toISOString(),
      })) ?? meta;

    handoffSucceeded = true;
    return { account: updated, dekKey, rawDekBytes, bundle };
  } catch (err) {
    if (err instanceof AccountInvalidCredentialError) {
      recordFailedAccountAttempt(accountId);
    }
    throw err;
  } finally {
    if (!handoffSucceeded) {
      zeroOutBytes(rawDekBytes);
    }
  }
}

export async function unlockAccountWithQuickPin(
  accountId: string,
  pin: string
): Promise<{
  account: LocalAccountMeta;
  dekKey: CryptoKey;
  rawDekBytes: Uint8Array;
  bundle: VaultPlaintextBundle;
}> {
  const remaining = getRemainingLockoutSeconds(accountId);
  if (remaining > 0) {
    throw new Error(
      pickLocaleText(
        `${remaining}초 후 다시 시도해 주세요.`,
        `Too many failed attempts. Try again in ${remaining}s.`,
        `${remaining}秒後にもう一度お試しください。`
      )
    );
  }

  const envelope = readAccountEnvelope(accountId);
  const meta = getLocalAccountMeta(accountId);
  if (!envelope || !meta || !envelope.quickPinSlot) {
    throw new Error(
      pickLocaleText(
        '이 계정에 빠른 PIN이 설정되어 있지 않습니다.',
        'Quick PIN is not enabled for this account.',
        'このアカウントにクイックPINは設定されていません。'
      )
    );
  }

  let rawDekBytes: Uint8Array | null = null;
  let handoffSucceeded = false;
  try {
    rawDekBytes = await unwrapDekSlot(accountId, 'pin', envelope.quickPinSlot, pin);
    const dekKey = await importRawDek(rawDekBytes);
    const bundle = await decryptBundle(accountId, dekKey, envelope);

    clearAccountLockout(accountId);
    const updated =
      updateAccountMeta(accountId, (prev) => ({
        ...prev,
        lastSignedInAt: new Date().toISOString(),
      })) ?? meta;

    handoffSucceeded = true;
    return { account: updated, dekKey, rawDekBytes, bundle };
  } catch (err) {
    if (err instanceof AccountInvalidCredentialError) {
      recordFailedAccountAttempt(accountId);
    }
    throw err;
  } finally {
    if (!handoffSucceeded) {
      zeroOutBytes(rawDekBytes);
    }
  }
}

export async function recoverAccountWithKey(
  accountId: string,
  recoveryKey: string,
  newPassphrase: string
): Promise<{
  account: LocalAccountMeta;
  dekKey: CryptoKey;
  rawDekBytes: Uint8Array;
  bundle: VaultPlaintextBundle;
}> {
  const remaining = getRemainingLockoutSeconds(accountId);
  if (remaining > 0) {
    throw new Error(
      pickLocaleText(
        `${remaining}초 후 다시 시도해 주세요.`,
        `Too many failed attempts. Try again in ${remaining}s.`,
        `${remaining}秒後にもう一度お試しください。`
      )
    );
  }

  const strength = evaluatePassphraseStrength(newPassphrase);
  if (!strength.isValid) {
    throw new Error(
      pickLocaleText(
        `새 암호는 최소 ${MIN_PASSPHRASE_LENGTH}자 이상이어야 합니다.`,
        `New passphrase must be at least ${MIN_PASSPHRASE_LENGTH} characters.`,
        `新しいパスフレーズは${MIN_PASSPHRASE_LENGTH}文字以上にしてください。`
      )
    );
  }

  const envelope = readAccountEnvelope(accountId);
  const meta = getLocalAccountMeta(accountId);
  if (!envelope || !meta || !envelope.recoverySlot) {
    throw new Error(
      pickLocaleText(
        '이 계정에 복구 키가 설정되어 있지 않습니다.',
        'Recovery key is not configured for this account.',
        'このアカウントにリカバリーキーは設定されていません。'
      )
    );
  }

  let rawDekBytes: Uint8Array | null = null;
  let handoffSucceeded = false;
  try {
    rawDekBytes = await unwrapDekSlot(
      accountId,
      'rec',
      envelope.recoverySlot,
      normalizeRecoveryKey(recoveryKey)
    );
    const dekKey = await importRawDek(rawDekBytes);
    const bundle = await decryptBundle(accountId, dekKey, envelope);
    const newPasswordSlot = await wrapDekSlot(accountId, 'pw', rawDekBytes, newPassphrase);

    writeAccountEnvelope({
      ...envelope,
      passwordSlot: newPasswordSlot,
      updatedAt: new Date().toISOString(),
    });

    clearAccountLockout(accountId);
    const updated =
      updateAccountMeta(accountId, (prev) => ({
        ...prev,
        lastSignedInAt: new Date().toISOString(),
      })) ?? meta;

    handoffSucceeded = true;
    return { account: updated, dekKey, rawDekBytes, bundle };
  } catch (err) {
    if (err instanceof AccountInvalidCredentialError) {
      recordFailedAccountAttempt(accountId);
    }
    throw err;
  } finally {
    if (!handoffSucceeded) {
      zeroOutBytes(rawDekBytes);
    }
  }
}

export async function unlockAccountWithBiometrics(accountId: string): Promise<{
  account: LocalAccountMeta;
  dekKey: CryptoKey;
  rawDekBytes: Uint8Array;
  bundle: VaultPlaintextBundle;
}> {
  if (getBiometricOwnerId() !== accountId) {
    throw new Error(
      pickLocaleText(
        '이 계정에 생체 인증이 연결되어 있지 않습니다.',
        'Biometric unlock is not linked to this account.',
        'このアカウントに生体認証が紐付けられていません。'
      )
    );
  }

  const envelope = readAccountEnvelope(accountId);
  const meta = getLocalAccountMeta(accountId);
  if (!envelope || !meta) {
    throw new Error(
      pickLocaleText(
        '로컬 계정을 찾을 수 없습니다.',
        'Local account not found.',
        'ローカルアカウントが見つかりません。'
      )
    );
  }

  let rawDekBytes: Uint8Array | null = null;
  let handoffSucceeded = false;
  try {
    rawDekBytes = await unlockDekWithBiometrics();
    const dekKey = await importRawDek(rawDekBytes);
    const bundle = await decryptBundle(accountId, dekKey, envelope);

    clearAccountLockout(accountId);
    const updated =
      updateAccountMeta(accountId, (prev) => ({
        ...prev,
        lastSignedInAt: new Date().toISOString(),
      })) ?? meta;

    handoffSucceeded = true;
    return { account: updated, dekKey, rawDekBytes, bundle };
  } finally {
    if (!handoffSucceeded) {
      zeroOutBytes(rawDekBytes);
    }
  }
}

export async function enableAccountBiometrics(
  accountId: string,
  rawDekBytes: Uint8Array
): Promise<void> {
  const transient = new Uint8Array(rawDekBytes);
  try {
    await enrollBiometricForDek(transient);
    localStorage.setItem(ACCOUNT_BIOMETRIC_OWNER_KEY, accountId);
    updateAccountMeta(accountId, (prev) => ({ ...prev, hasBiometrics: true }));
  } finally {
    zeroOutBytes(transient);
  }
}

export async function disableAccountBiometrics(accountId: string): Promise<void> {
  if (getBiometricOwnerId() === accountId) {
    await clearBiometricSlot();
    try {
      localStorage.removeItem(ACCOUNT_BIOMETRIC_OWNER_KEY);
    } catch {
      // ignore
    }
  }
  updateAccountMeta(accountId, (prev) => ({ ...prev, hasBiometrics: false }));
}

export async function persistAccountVaultData(
  accountId: string,
  dekKey: CryptoKey,
  bundle: VaultPlaintextBundle
): Promise<void> {
  const existing = readAccountEnvelope(accountId);
  if (!existing) return;
  const encryptedData = await encryptBundle(accountId, dekKey, normalizeAccountBundle(bundle));
  writeAccountEnvelope({
    ...existing,
    ...encryptedData,
    updatedAt: new Date().toISOString(),
  });
}

export async function setOrChangeAccountQuickPin(
  accountId: string,
  rawDekBytes: Uint8Array,
  pin: string,
  pinLength: PinLengthOption
): Promise<LocalAccountMeta | null> {
  if (!new RegExp(`^[0-9]{${pinLength}}$`).test(pin)) {
    throw new Error(
      pickLocaleText(
        `빠른 PIN은 숫자 ${pinLength}자리여야 합니다.`,
        `Quick PIN must be exactly ${pinLength} digits.`,
        `クイックPINは${pinLength}桁の数字にしてください。`
      )
    );
  }
  const existing = readAccountEnvelope(accountId);
  if (!existing) return null;
  const wrapped = await wrapDekSlot(accountId, 'pin', rawDekBytes, pin);
  writeAccountEnvelope({
    ...existing,
    quickPinSlot: { ...wrapped, pinLength },
    updatedAt: new Date().toISOString(),
  });
  return updateAccountMeta(accountId, (prev) => ({
    ...prev,
    hasQuickPin: true,
    quickPinLength: pinLength,
  }));
}

export function removeAccountQuickPin(accountId: string): LocalAccountMeta | null {
  const existing = readAccountEnvelope(accountId);
  if (existing) {
    const next: EncryptedAccountVaultV3 = {
      ...existing,
      quickPinSlot: undefined,
      updatedAt: new Date().toISOString(),
    };
    writeAccountEnvelope(next);
  }
  return updateAccountMeta(accountId, (prev) => ({
    ...prev,
    hasQuickPin: false,
    quickPinLength: undefined,
  }));
}

export async function changeAccountPassphrase(
  accountId: string,
  rawDekBytes: Uint8Array,
  newPassphrase: string
): Promise<void> {
  const strength = evaluatePassphraseStrength(newPassphrase);
  if (!strength.isValid) {
    throw new Error(
      pickLocaleText(
        `새 암호는 최소 ${MIN_PASSPHRASE_LENGTH}자 이상이어야 합니다.`,
        `New passphrase must be at least ${MIN_PASSPHRASE_LENGTH} characters.`,
        `新しいパスフレーズは${MIN_PASSPHRASE_LENGTH}文字以上にしてください。`
      )
    );
  }
  const existing = readAccountEnvelope(accountId);
  if (!existing) return;
  const passwordSlot = await wrapDekSlot(accountId, 'pw', rawDekBytes, newPassphrase);
  writeAccountEnvelope({
    ...existing,
    passwordSlot,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteLocalAccount(accountId: string): Promise<void> {
  try {
    localStorage.removeItem(`${ACCOUNT_VAULT_PREFIX}${accountId}`);
    localStorage.removeItem(`${ACCOUNT_LOCKOUT_PREFIX}${accountId}`);
  } catch {
    // ignore
  }
  if (getBiometricOwnerId() === accountId) {
    await clearBiometricSlot();
    try {
      localStorage.removeItem(ACCOUNT_BIOMETRIC_OWNER_KEY);
    } catch {
      // ignore
    }
  }
  const remaining = listLocalAccounts().filter((a) => a.id !== accountId);
  saveLocalAccountsRegistry(remaining);
  broadcastAccountSessionEvent('account_deleted', accountId);
}

// ---------- Cross-tab session broadcast ----------

export function broadcastAccountSessionEvent(
  action: AccountSessionBroadcastAction,
  accountId?: string
): void {
  try {
    const payload: AccountSessionBroadcastPayload = {
      action,
      accountId,
      ts: Date.now(),
      nonce: Math.random().toString(36).slice(2, 10),
    };
    localStorage.setItem(ACCOUNT_SESSION_EVENT_KEY, JSON.stringify(payload));
  } catch {
    // ignore
  }
}

export function subscribeAccountSessionEvents(
  listener: (payload: AccountSessionBroadcastPayload) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: StorageEvent) => {
    if (e.key !== ACCOUNT_SESSION_EVENT_KEY || !e.newValue) return;
    try {
      const parsed = JSON.parse(e.newValue) as AccountSessionBroadcastPayload;
      if (parsed && typeof parsed.action === 'string') {
        listener(parsed);
      }
    } catch {
      // ignore malformed event
    }
  };
  window.addEventListener('storage', handler);
  return () => window.removeEventListener('storage', handler);
}

// ---------- Isolated Ephemeral Guest Session (sessionStorage only) ----------

export function isGuestSessionActive(): boolean {
  try {
    return sessionStorage.getItem(GUEST_ACTIVE_KEY) === '1';
  } catch {
    return false;
  }
}

export function startOrReadGuestSessionBundle(): VaultPlaintextBundle {
  try {
    sessionStorage.setItem(GUEST_ACTIVE_KEY, '1');
    const raw = sessionStorage.getItem(GUEST_BUNDLE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<VaultPlaintextBundle>;
      return normalizeAccountBundle(parsed);
    }
  } catch {
    // ignore
  }
  const seeded = createGuestSampleBundle();
  persistGuestSessionBundle(seeded);
  return seeded;
}

export function persistGuestSessionBundle(bundle: VaultPlaintextBundle): void {
  try {
    sessionStorage.setItem(GUEST_ACTIVE_KEY, '1');
    sessionStorage.setItem(GUEST_BUNDLE_KEY, JSON.stringify(bundle));
  } catch {
    // ignore quota errors
  }
}

export function clearGuestSession(): void {
  try {
    sessionStorage.removeItem(GUEST_ACTIVE_KEY);
    sessionStorage.removeItem(GUEST_BUNDLE_KEY);
  } catch {
    // ignore
  }
}

// ---------- Legacy Single-Vault / Plaintext Migration Helpers ----------

export function detectLegacyDataStatus(): {
  hasLegacyEncryptedVault: boolean;
  hasLegacyPlaintextData: boolean;
} {
  const hasLegacyEncryptedVault = Boolean(readStoredVaultEnvelope());
  let hasLegacyPlaintextData = false;
  try {
    hasLegacyPlaintextData = Boolean(
      localStorage.getItem('ai_smart_calendar_events_v4') ||
        localStorage.getItem('ai_smart_calendar_events_v3') ||
        localStorage.getItem('vibe_calendar_projects_v2') ||
        localStorage.getItem('vibe_calendar_projects_v1')
    );
  } catch {
    hasLegacyPlaintextData = false;
  }
  return { hasLegacyEncryptedVault, hasLegacyPlaintextData };
}

export async function unlockLegacyVaultBundle(pin: string): Promise<VaultPlaintextBundle> {
  try {
    const unlocked = await unlockEncryptedVault(pin);
    zeroOutBytes(unlocked.rawDekBytes);
    return normalizeAccountBundle(unlocked.payload);
  } catch (err) {
    if (err instanceof VaultInvalidPinError) {
      throw new AccountInvalidCredentialError(err.message);
    }
    throw err;
  }
}

export function readLegacyPlaintextBundleForMigration(): VaultPlaintextBundle {
  return normalizeAccountBundle(readPlaintextWorkspaceBundle());
}

export function clearLegacyWorkspaceStorage(): void {
  try {
    localStorage.removeItem(VAULT_STORAGE_KEY);
  } catch {
    // ignore
  }
  factoryResetLocalWorkspace();
}
