import React, { useEffect } from 'react';
import { CalendarEventItem, ProjectItem } from '../types';
import { EventDetailContent } from './EventDetailContent';
import { useLocaleText } from '../i18n/useLocaleText';

interface EventDetailModalProps {
  event: CalendarEventItem | null;
  viewerTimeZone?: string;
  onClose: () => void;
  onDelete: (id: string) => void;
  onToggleComplete: (id: string) => void;
  onToggleChecklistItem: (eventId: string, itemId: string) => void;
  hasConflict?: boolean;
  projects?: ProjectItem[];
  onUpdateProject?: (eventId: string, projectId: string | undefined) => void;
  onUpdateTimeZone?: (eventId: string, timeZone: string | undefined) => void;
  onUpdateLocation?: (
    eventId: string,
    location?: string,
    locationAddress?: string,
    locationLat?: number,
    locationLng?: number,
    locationPhone?: string,
    locationMobilePhone?: string
  ) => void;
  onUpdateEventFields?: (
    eventId: string,
    updates: Partial<CalendarEventItem>,
    toastLabel?: string
  ) => void;
  onAddChecklistItem?: (eventId: string, text: string) => void;
  onUpdateChecklistItemText?: (eventId: string, itemId: string, text: string) => void;
  onDeleteChecklistItem?: (eventId: string, itemId: string) => void;
  onShare?: (event: CalendarEventItem) => void;
}

export const EventDetailModal: React.FC<EventDetailModalProps> = ({
  event,
  viewerTimeZone,
  onClose,
  onDelete,
  onToggleComplete,
  onToggleChecklistItem,
  hasConflict = false,
  projects = [],
  onUpdateProject,
  onUpdateTimeZone,
  onUpdateLocation,
  onUpdateEventFields,
  onAddChecklistItem,
  onUpdateChecklistItemText,
  onDeleteChecklistItem,
  onShare,
}) => {
  const { lt } = useLocaleText();
  useEffect(() => {
    if (!event) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [event, onClose]);

  if (!event) return null;

  return (
    <div
      onClick={onClose}
      className="event-detail-backdrop fixed inset-0 z-50 flex items-end md:items-stretch justify-center md:justify-end p-0 bg-black/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="event-detail-sheet w-full md:w-[min(480px,92vw)] lg:w-[520px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] md:border-y-0 md:border-r-0 md:border-l rounded-t-2xl md:rounded-none shadow-2xl overflow-hidden flex flex-col max-h-[88dvh] md:max-h-full md:h-full"
      >
        <div
          aria-hidden="true"
          className="md:hidden w-9 h-1 rounded-full bg-white/20 mx-auto mt-2.5 mb-0.5 shrink-0"
        />
        <EventDetailContent
          event={event}
          viewerTimeZone={viewerTimeZone}
          hasConflict={hasConflict}
          projects={projects}
          variant="panel"
          onUpdateProject={onUpdateProject}
          onUpdateTimeZone={onUpdateTimeZone}
          onUpdateLocation={onUpdateLocation}
          onUpdateEventFields={onUpdateEventFields}
          onToggleComplete={onToggleComplete}
          onToggleChecklistItem={onToggleChecklistItem}
          onAddChecklistItem={onAddChecklistItem}
          onUpdateChecklistItemText={onUpdateChecklistItemText}
          onDeleteChecklistItem={onDeleteChecklistItem}
          onShare={onShare}
          onDelete={onDelete}
          onClose={onClose}
        />

        <div className="p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:py-2.5 md:px-5 bg-[var(--bg-elevated)] border-t border-[var(--border-subtle)] flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full md:w-auto px-4 py-2.5 md:py-1.5 rounded-xl md:rounded-lg bg-[var(--bg-hover)] hover:bg-[var(--bg-active)] text-[var(--text-primary)] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {lt('닫기', 'Close', '閉じる')}
          </button>
        </div>
      </div>
    </div>
  );
};
