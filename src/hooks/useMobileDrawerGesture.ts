import { RefObject, useEffect, useLayoutEffect, useRef } from 'react';

interface UseMobileDrawerGestureOptions {
  isOpen: boolean;
  onOpenChange: (nextOpen: boolean) => void;
  workspaceRef: RefObject<HTMLDivElement | null>;
  drawerRef: RefObject<HTMLDivElement | null>;
  scrimRef: RefObject<HTMLDivElement | null>;
  handleRef?: RefObject<HTMLElement | null>;
  edgeThresholdPx?: number;
}

type GestureMode = 'idle' | 'pending-open' | 'pending-close' | 'dragging' | 'cancelled';

function isHorizontallyScrollableAncestor(
  target: EventTarget | null,
  boundary: HTMLElement | null
): boolean {
  let el = target instanceof HTMLElement ? target : null;
  while (el && el !== boundary) {
    if (el.dataset.noDrawerSwipe === 'true') return true;
    const tag = el.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      return true;
    }
    const style = window.getComputedStyle(el);
    const overflowX = style.overflowX;
    if (
      (overflowX === 'auto' || overflowX === 'scroll') &&
      el.scrollWidth > el.clientWidth + 2
    ) {
      return true;
    }
    el = el.parentElement;
  }
  return false;
}

export function useMobileDrawerGesture({
  isOpen,
  onOpenChange,
  workspaceRef,
  drawerRef,
  scrimRef,
  handleRef,
  edgeThresholdPx = 36,
}: UseMobileDrawerGestureOptions) {
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;

  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;

  const pendingHandoffRef = useRef(false);

  // React 커밋 직후(클래스 변경 완료 시점)에 인라인 드래그 스타일을 해제해
  // 현재 드래그 위치에서 목표 위치로 프레임 끊김 없이 CSS 트랜지션 이어받기
  useLayoutEffect(() => {
    if (!pendingHandoffRef.current) return;
    pendingHandoffRef.current = false;

    const drawerEl = drawerRef.current;
    const scrimEl = scrimRef.current;
    if (!drawerEl || !scrimEl) return;

    void drawerEl.offsetWidth;
    drawerEl.style.transition = '';
    drawerEl.style.transform = '';
    drawerEl.style.visibility = '';
    scrimEl.style.transition = '';
    scrimEl.style.opacity = '';
    scrimEl.style.visibility = '';
  }, [isOpen, drawerRef, scrimRef]);

  useEffect(() => {
    const workspaceEl = workspaceRef.current;
    const drawerEl = drawerRef.current;
    const scrimEl = scrimRef.current;
    if (!workspaceEl || !drawerEl || !scrimEl) return;

    let mode: GestureMode = 'idle';
    let startX = 0;
    let startY = 0;
    let lastX = 0;
    let lastTime = 0;
    let velocityX = 0;
    let drawerWidth = 340;
    let openingFromClosed = false;
    let currentTranslateX = 0;

    const resetInlineStylesWithReflow = () => {
      void drawerEl.offsetWidth;
      drawerEl.style.transition = '';
      drawerEl.style.transform = '';
      drawerEl.style.visibility = '';
      scrimEl.style.transition = '';
      scrimEl.style.opacity = '';
      scrimEl.style.visibility = '';
    };

    const clearInlineStylesImmediate = () => {
      drawerEl.style.transition = '';
      drawerEl.style.transform = '';
      drawerEl.style.visibility = '';
      scrimEl.style.transition = '';
      scrimEl.style.opacity = '';
      scrimEl.style.visibility = '';
    };

    const applyDragFrame = (translateX: number) => {
      currentTranslateX = translateX;
      const progress = Math.max(0, Math.min(1, 1 + translateX / drawerWidth));
      drawerEl.style.transition = 'none';
      drawerEl.style.visibility = 'visible';
      drawerEl.style.transform = `translate3d(${translateX}px, 0, 0)`;

      scrimEl.style.transition = 'none';
      scrimEl.style.visibility = 'visible';
      scrimEl.style.opacity = progress.toFixed(3);
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (typeof window === 'undefined' || window.innerWidth >= 768) return;
      if (e.touches.length !== 1) {
        mode = 'cancelled';
        return;
      }

      const touch = e.touches[0];
      startX = touch.clientX;
      startY = touch.clientY;
      lastX = touch.clientX;
      lastTime = performance.now();
      velocityX = 0;
      drawerWidth = drawerEl.offsetWidth || Math.min(window.innerWidth * 0.88, 400);

      const handleEl = handleRef?.current;
      const startedOnHandle = Boolean(
        handleEl && e.target instanceof Node && handleEl.contains(e.target)
      );

      if (isOpenRef.current) {
        const insideDrawer = e.target instanceof Node && drawerEl.contains(e.target);
        const insideScrim = e.target instanceof Node && scrimEl.contains(e.target);
        if (!insideDrawer && !insideScrim) {
          mode = 'idle';
          return;
        }
        if (
          insideDrawer &&
          isHorizontallyScrollableAncestor(e.target, drawerEl)
        ) {
          mode = 'cancelled';
          return;
        }
        openingFromClosed = false;
        currentTranslateX = 0;
        mode = 'pending-close';
      } else {
        if (!startedOnHandle && startX > edgeThresholdPx) {
          mode = 'idle';
          return;
        }
        if (!startedOnHandle && isHorizontallyScrollableAncestor(e.target, workspaceEl)) {
          mode = 'cancelled';
          return;
        }
        openingFromClosed = true;
        currentTranslateX = -drawerWidth;
        mode = 'pending-open';
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (mode === 'idle' || mode === 'cancelled') return;
      if (e.touches.length !== 1) {
        if (mode === 'dragging') {
          resetInlineStylesWithReflow();
        }
        mode = 'cancelled';
        return;
      }

      const touch = e.touches[0];
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;

      if (mode === 'pending-open' || mode === 'pending-close') {
        const dist = Math.hypot(dx, dy);
        if (dist < 10) return;

        // 세로 스크롤 우선 보호
        if (Math.abs(dy) >= Math.abs(dx) * 0.85) {
          mode = 'cancelled';
          return;
        }

        if (mode === 'pending-open') {
          if (dx <= 0 || Math.abs(dx) < Math.abs(dy) * 1.15) {
            mode = 'cancelled';
            return;
          }
        } else {
          if (dx >= 0 || Math.abs(dx) < Math.abs(dy) * 1.15) {
            mode = 'cancelled';
            return;
          }
        }

        mode = 'dragging';
      }

      if (mode === 'dragging') {
        if (e.cancelable) {
          e.preventDefault();
        }

        const now = performance.now();
        const dt = now - lastTime;
        if (dt > 0) {
          const instantVx = (touch.clientX - lastX) / dt;
          velocityX = velocityX * 0.4 + instantVx * 0.6;
        }
        lastX = touch.clientX;
        lastTime = now;

        const rawTranslate = openingFromClosed ? -drawerWidth + dx : dx;
        const clamped = Math.max(-drawerWidth, Math.min(0, rawTranslate));
        applyDragFrame(clamped);
      }
    };

    const finishGesture = () => {
      if (mode !== 'dragging') {
        mode = 'idle';
        return;
      }

      const shouldOpen = openingFromClosed
        ? currentTranslateX > -drawerWidth * 0.72 || velocityX > 0.32
        : velocityX > 0.45 || (currentTranslateX > -drawerWidth * 0.34 && velocityX > -0.35);

      mode = 'idle';

      if (shouldOpen !== isOpenRef.current) {
        pendingHandoffRef.current = true;
        onOpenChangeRef.current(shouldOpen);
      } else {
        resetInlineStylesWithReflow();
      }
    };

    workspaceEl.addEventListener('touchstart', handleTouchStart, { passive: true });
    workspaceEl.addEventListener('touchmove', handleTouchMove, { passive: false });
    workspaceEl.addEventListener('touchend', finishGesture, { passive: true });
    workspaceEl.addEventListener('touchcancel', finishGesture, { passive: true });

    return () => {
      workspaceEl.removeEventListener('touchstart', handleTouchStart);
      workspaceEl.removeEventListener('touchmove', handleTouchMove);
      workspaceEl.removeEventListener('touchend', finishGesture);
      workspaceEl.removeEventListener('touchcancel', finishGesture);
      pendingHandoffRef.current = false;
      clearInlineStylesImmediate();
    };
  }, [workspaceRef, drawerRef, scrimRef, handleRef, edgeThresholdPx]);
}
