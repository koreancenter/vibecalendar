import {
  INITIAL_CALENDAR_EVENTS,
  LEGACY_REAL_NAME_EVENT_IDS,
} from '../data/sampleEvents';
import { CalendarEventItem } from '../types';
import { normalizeCoordinates, normalizePlaceAndAddress } from '../shared/locationUtils';
import { normalizeLeadMinutesList } from '../shared/notificationSchema';
import {
  normalizeRecurrenceRule,
  RECURRENCE_OCCURRENCE_SEP,
} from '../shared/recurrenceUtils';

export const STORAGE_KEY_EVENTS = 'ai_smart_calendar_events_v4';
export const LEGACY_STORAGE_KEY_EVENTS_V3 = 'ai_smart_calendar_events_v3';

export interface VaultEventsSyncConfig {
  isEncrypted: boolean;
  initialEvents: CalendarEventItem[];
  onEncryptedEventsChange: (events: CalendarEventItem[]) => void;
}

export function normalizeStoredEventList(raw: unknown): CalendarEventItem[] | null {
  if (!Array.isArray(raw)) return null;
  return raw
    .filter(
      (item): item is CalendarEventItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        !item.id.includes(RECURRENCE_OCCURRENCE_SEP) &&
        !LEGACY_REAL_NAME_EVENT_IDS.has(item.id) &&
        typeof item.title === 'string' &&
        typeof item.date === 'string' &&
        typeof item.startTime === 'string' &&
        typeof item.endTime === 'string'
    )
    .map((ev) => {
      const { location, locationAddress } = normalizePlaceAndAddress(
        ev.location,
        ev.locationAddress
      );
      const { locationLat, locationLng } = normalizeCoordinates(ev.locationLat, ev.locationLng);
      const excludedDates = Array.isArray(ev.excludedDates)
        ? ev.excludedDates.filter(
            (d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)
          )
        : undefined;
      const completedDates = Array.isArray(ev.completedDates)
        ? ev.completedDates.filter(
            (d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)
          )
        : undefined;
      const normalizedReminders = Array.isArray(ev.reminderMinutes)
        ? ev.reminderMinutes.length === 0
          ? []
          : normalizeLeadMinutesList(ev.reminderMinutes)
        : undefined;
      const cleaned: CalendarEventItem = {
        ...ev,
        location,
        locationAddress,
        locationLat,
        locationLng,
        recurrence: normalizeRecurrenceRule(ev.recurrence),
        reminderMinutes: normalizedReminders,
        excludedDates: excludedDates && excludedDates.length > 0 ? excludedDates : undefined,
        completedDates: completedDates && completedDates.length > 0 ? completedDates : undefined,
      };
      delete cleaned.recurrenceMasterId;
      delete cleaned.occurrenceDate;
      return cleaned;
    });
}

export function loadInitialCalendarEvents(
  vaultEventsConfig?: VaultEventsSyncConfig
): CalendarEventItem[] {
  if (vaultEventsConfig?.isEncrypted) {
    return normalizeStoredEventList(vaultEventsConfig.initialEvents) ?? [];
  }
  try {
    const savedV4 = localStorage.getItem(STORAGE_KEY_EVENTS);
    if (savedV4 !== null) {
      const normalized = normalizeStoredEventList(JSON.parse(savedV4));
      if (normalized !== null) return normalized;
    }
    const savedLegacyV3 = localStorage.getItem(LEGACY_STORAGE_KEY_EVENTS_V3);
    if (savedLegacyV3 !== null) {
      localStorage.removeItem(LEGACY_STORAGE_KEY_EVENTS_V3);
      const migrated = normalizeStoredEventList(JSON.parse(savedLegacyV3));
      if (migrated !== null) return migrated;
    }
  } catch {
    // ignore corrupted storage
  }
  return INITIAL_CALENDAR_EVENTS;
}

export function persistCalendarEvents(
  events: CalendarEventItem[],
  vaultEventsConfig?: VaultEventsSyncConfig
): void {
  if (vaultEventsConfig?.isEncrypted) {
    vaultEventsConfig.onEncryptedEventsChange(events);
    return;
  }
  try {
    localStorage.setItem(STORAGE_KEY_EVENTS, JSON.stringify(events));
  } catch (e) {
    console.warn('이벤트 저장 실패:', e);
  }
}
