import { useEffect } from 'react';
import type { CalendarViewMode } from '../types';

export interface UseGlobalKeyboardShortcutsOptions {
  isVaultEncrypted: boolean;
  onLockNow: () => void;
  onReturnToIntroGate: () => void;
  onUndo: () => void;
  onRedo: () => void;
  hasBlockingOverlay: boolean;
  setIsCommandPaletteOpen: React.Dispatch<React.SetStateAction<boolean>>;
  onOpenCreateEvent: () => void;
  onToday: () => void;
  setViewMode: (mode: CalendarViewMode) => void;
  setHistoryOpenTick: (tick: number) => void;
  setIsExternalSyncHubOpen: (open: boolean) => void;
  setIsNotificationSettingsOpen: (open: boolean) => void;
  setIsCollabHubOpen: (open: boolean) => void;
}

function isEditableElement(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable || el.closest('[contenteditable="true"]')) return true;
  return false;
}

/**
 * Global keyboard shortcuts for workspace navigation, search, history,
 * vault locking, and modal hubs.
 *
 * Bindings: Cmd/Ctrl+K, Cmd/Ctrl+L, Cmd/Ctrl+Z/Y, /, N/C, T, M, W, D, O, H, S, B, R
 */
export function useGlobalKeyboardShortcuts({
  isVaultEncrypted,
  onLockNow,
  onReturnToIntroGate,
  onUndo,
  onRedo,
  hasBlockingOverlay,
  setIsCommandPaletteOpen,
  onOpenCreateEvent,
  onToday,
  setViewMode,
  setHistoryOpenTick,
  setIsExternalSyncHubOpen,
  setIsNotificationSettingsOpen,
  setIsCollabHubOpen,
}: UseGlobalKeyboardShortcutsOptions): void {
  useEffect(() => {
    const handleShortcut = (e: KeyboardEvent) => {
      const lowerKey = e.key.toLowerCase();

      if ((e.metaKey || e.ctrlKey) && lowerKey === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && lowerKey === 'l') {
        e.preventDefault();
        if (isVaultEncrypted) {
          onLockNow();
        } else {
          onReturnToIntroGate();
        }
        return;
      }

      if (
        (e.metaKey || e.ctrlKey) &&
        !e.altKey &&
        !e.isComposing &&
        !isEditableElement(e.target) &&
        !isEditableElement(document.activeElement)
      ) {
        if (lowerKey === 'z') {
          e.preventDefault();
          if (e.shiftKey) {
            onRedo();
          } else {
            onUndo();
          }
          return;
        }
        if (!e.shiftKey && lowerKey === 'y') {
          e.preventDefault();
          onRedo();
          return;
        }
      }

      if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
      if (isEditableElement(e.target) || isEditableElement(document.activeElement)) return;

      if (hasBlockingOverlay) return;

      if (e.key === '/') {
        e.preventDefault();
        setIsCommandPaletteOpen(true);
      } else if (lowerKey === 'n' || lowerKey === 'c') {
        e.preventDefault();
        onOpenCreateEvent();
      } else if (lowerKey === 't') {
        e.preventDefault();
        onToday();
      } else if (lowerKey === 'm') {
        e.preventDefault();
        setViewMode('month');
      } else if (lowerKey === 'w') {
        e.preventDefault();
        setViewMode('week');
      } else if (lowerKey === 'd') {
        e.preventDefault();
        setViewMode('agenda');
      } else if (lowerKey === 'o') {
        e.preventDefault();
        setViewMode('ops');
      } else if (lowerKey === 'h') {
        e.preventDefault();
        setHistoryOpenTick(Date.now());
      } else if (lowerKey === 's') {
        e.preventDefault();
        setIsExternalSyncHubOpen(true);
      } else if (lowerKey === 'b') {
        e.preventDefault();
        setIsNotificationSettingsOpen(true);
      } else if (lowerKey === 'r') {
        e.preventDefault();
        setIsCollabHubOpen(true);
      }
    };

    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [
    hasBlockingOverlay,
    isVaultEncrypted,
    onLockNow,
    onOpenCreateEvent,
    onRedo,
    onReturnToIntroGate,
    onToday,
    onUndo,
    setHistoryOpenTick,
    setIsCollabHubOpen,
    setIsCommandPaletteOpen,
    setIsExternalSyncHubOpen,
    setIsNotificationSettingsOpen,
    setViewMode,
  ]);
}
