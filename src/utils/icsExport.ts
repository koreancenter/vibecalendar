import { CalendarEventItem } from '../types';
import { addDays } from '../shared/dateUtils';
import {
  recurrenceRuleToRruleString,
  stripVirtualOccurrences,
} from '../shared/recurrenceUtils';
import { detectBrowserTimeZone, isValidTimeZone } from '../shared/timeZoneUtils';
import { formatCombinedLocation, hasValidCoordinates } from '../shared/locationUtils';
import { getActiveLocaleCode, pickLocaleText } from '../i18n/useLocaleText';
import { formatLocalizedEventCategory } from './eventLocalization';

function formatIcsDateTime(dateStr: string, timeStr?: string, isAllDay = false): string {
  const [y, m, d] = dateStr.split('-');
  if (isAllDay || !timeStr) {
    return `${y}${m}${d}`;
  }
  const [hh, mm] = timeStr.split(':');
  return `${y}${m}${d}T${hh || '09'}${mm || '00'}00`;
}

function escapeIcsText(str: string): string {
  if (!str) return '';
  return str
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/**
 * 일정 배열을 RFC 5545 표준 iCalendar (.ics) 문자열로 직렬화 (RRULE / EXDATE 지원)
 */
export function generateIcsContent(
  events: CalendarEventItem[],
  calName?: string,
  locale?: string
): string {
  const activeLocale = getActiveLocaleCode(locale);
  const resolvedCalName =
    calName ?? pickLocaleText('바이브 캘린더', 'Vibe Calendar', 'Vibe カレンダー', activeLocale);
  const now = new Date();
  const dtStamp = now.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const masterEvents = stripVirtualOccurrences(events);

  const prodLang = activeLocale.toUpperCase();
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//Vibe Smart Calendar//${prodLang}`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(resolvedCalName)}`,
    `X-WR-TIMEZONE:${detectBrowserTimeZone()}`,
  ];

  const checklistTitle = pickLocaleText('체크리스트', 'Checklist', 'チェックリスト', activeLocale);
  const categoryPrefix = pickLocaleText('분류', 'Category', 'カテゴリ', activeLocale);

  for (const ev of masterEvents) {
    const isAllDay = ev.isAllDay || (!ev.startTime && !ev.endTime);
    const startStr = formatIcsDateTime(ev.date, ev.startTime, isAllDay);

    let endStr: string;
    if (isAllDay) {
      const nextDateStr = addDays(ev.endDate || ev.date, 1);
      endStr = formatIcsDateTime(nextDateStr, undefined, true);
    } else {
      endStr = formatIcsDateTime(ev.endDate || ev.date, ev.endTime || '10:00', false);
    }

    let description = ev.content || '';
    if (ev.checklist && ev.checklist.length > 0) {
      const checkText = ev.checklist
        .map((c) => `[${c.done ? 'v' : ' '}] ${c.text}`)
        .join('\n');
      description += `\n\n[${checklistTitle}]\n${checkText}`;
    }
    const localizedCategory = ev.category
      ? formatLocalizedEventCategory(ev.category, activeLocale)
      : '';
    if (localizedCategory) {
      description += `\n[${categoryPrefix}: ${localizedCategory}]`;
    }

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${ev.id}@vibe-calendar.local`);
    lines.push(`DTSTAMP:${dtStamp}`);
    if (isAllDay) {
      lines.push(`DTSTART;VALUE=DATE:${startStr}`);
      lines.push(`DTEND;VALUE=DATE:${endStr}`);
    } else if (ev.timeZone && isValidTimeZone(ev.timeZone)) {
      lines.push(`DTSTART;TZID=${ev.timeZone}:${startStr}`);
      lines.push(`DTEND;TZID=${ev.timeZone}:${endStr}`);
    } else {
      lines.push(`DTSTART:${startStr}`);
      lines.push(`DTEND:${endStr}`);
    }
    if (ev.recurrence) {
      const rruleStr = recurrenceRuleToRruleString(ev.recurrence);
      if (rruleStr) {
        lines.push(`RRULE:${rruleStr}`);
      }
    }
    if (ev.excludedDates && ev.excludedDates.length > 0) {
      const exFormatted = ev.excludedDates
        .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
        .map((d) => formatIcsDateTime(d, ev.startTime, isAllDay));
      if (exFormatted.length > 0) {
        if (isAllDay) {
          lines.push(`EXDATE;VALUE=DATE:${exFormatted.join(',')}`);
        } else if (ev.timeZone && isValidTimeZone(ev.timeZone)) {
          lines.push(`EXDATE;TZID=${ev.timeZone}:${exFormatted.join(',')}`);
        } else {
          lines.push(`EXDATE:${exFormatted.join(',')}`);
        }
      }
    }
    lines.push(`SUMMARY:${escapeIcsText(ev.title)}`);
    if (description.trim()) {
      lines.push(`DESCRIPTION:${escapeIcsText(description.trim())}`);
    }
    const combinedLocation = formatCombinedLocation(ev.location, ev.locationAddress, ', ');
    if (combinedLocation) {
      lines.push(`LOCATION:${escapeIcsText(combinedLocation)}`);
    }
    if (hasValidCoordinates(ev.locationLat, ev.locationLng)) {
      lines.push(`GEO:${ev.locationLat!.toFixed(6)};${ev.locationLng!.toFixed(6)}`);
    }
    if (localizedCategory) {
      lines.push(`CATEGORIES:${escapeIcsText(localizedCategory)}`);
    }
    lines.push('STATUS:CONFIRMED');
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

/**
 * 브라우저에서 .ics 파일 다운로드 실행
 */
export function downloadIcsFile(filename: string, icsContent: string): void {
  const safeName = filename.replace(/[\\/:*?"<>|]/g, '_').trim() || 'calendar';
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', safeName.endsWith('.ics') ? safeName : `${safeName}.ics`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
