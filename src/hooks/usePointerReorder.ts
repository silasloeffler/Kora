import React, { useCallback, useEffect, useRef, useState } from 'react';
import { reorderListById } from '../services/workoutSession';

interface UsePointerReorderOptions {
  ids: string[];
  getLabel?: (id: string) => string;
  onReorder: (nextIds: string[]) => void;
  disabled?: boolean;
}

interface DragSession {
  draggedId: string;
  draggedIndex: number;
  pointerId: number;
  startClientY: number;
  lastClientY: number;
  startScrollTop: number;
  itemHeight: number;
  handleEl: HTMLElement;
  scrollContainer: HTMLElement | null;
  targetSlot: number;
  rafId: number | null;
  lastFrameTime: number;
}

function findScrollContainer(el: HTMLElement | null): HTMLElement | null {
  let curr = el?.parentElement ?? null;
  while (curr) {
    const style = window.getComputedStyle(curr);
    const overflowY = style.overflowY;
    if (
      (overflowY === 'auto' || overflowY === 'scroll') &&
      curr.scrollHeight > curr.clientHeight + 4
    ) {
      return curr;
    }
    curr = curr.parentElement;
  }
  return null;
}

function getScrollTop(container: HTMLElement | null): number {
  return container ? container.scrollTop : window.scrollY;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function usePointerReorder({
  ids,
  getLabel,
  onReorder,
  disabled = false
}: UsePointerReorderOptions) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Record<string, HTMLElement | null>>({});
  const handleRefs = useRef<Record<string, HTMLElement | null>>({});

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [grabbedId, setGrabbedId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');

  const dragSessionRef = useRef<DragSession | null>(null);
  const idsRef = useRef(ids);
  idsRef.current = ids;
  const pendingFlipRef = useRef<Record<string, number> | null>(null);
  const keyboardGrabOriginRef = useRef<string[] | null>(null);

  const announce = useCallback((msg: string) => {
    setAnnouncement('');
    window.setTimeout(() => setAnnouncement(msg), 20);
  }, []);

  const captureRects = useCallback((): Record<string, number> => {
    const rects: Record<string, number> = {};
    for (const id of idsRef.current) {
      const el = itemRefs.current[id];
      if (el) {
        el.getAnimations().forEach((a) => a.finish());
        rects[id] = el.getBoundingClientRect().top;
      }
    }
    return rects;
  }, []);

  // Run FLIP animations after React commits a reordered list
  useEffect(() => {
    const prevTops = pendingFlipRef.current;
    if (!prevTops) return;
    pendingFlipRef.current = null;
    if (prefersReducedMotion()) return;

    for (const id of ids) {
      const el = itemRefs.current[id];
      const oldTop = prevTops[id];
      if (!el || oldTop === undefined) continue;
      const newTop = el.getBoundingClientRect().top;
      const deltaY = oldTop - newTop;
      if (Math.abs(deltaY) < 1) continue;
      el.animate(
        [{ translate: `0px ${deltaY}px` }, { translate: '0px 0px' }],
        { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
      );
    }
  }, [ids]);

  const updateDropVisuals = useCallback((clientY: number) => {
    const session = dragSessionRef.current;
    const listEl = listRef.current;
    if (!session || !listEl) return;

    const currentIds = idsRef.current;
    const draggedEl = itemRefs.current[session.draggedId];
    const scrollDelta = getScrollTop(session.scrollContainer) - session.startScrollTop;
    const dy = clientY - session.startClientY + scrollDelta;

    if (draggedEl) {
      draggedEl.style.translate = `0px ${dy}px`;
      draggedEl.style.scale = '1.015';
    }

    const rects: Array<{ id: string; rect: DOMRect }> = [];
    for (const id of currentIds) {
      const el = itemRefs.current[id];
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      // For the dragged item itself, reconstruct its untranslated slot rect
      if (id === session.draggedId) {
        rects.push({
          id,
          rect: new DOMRect(rect.left, rect.top - dy, rect.width, rect.height)
        });
      } else {
        rects.push({ id, rect });
      }
    }

    if (rects.length === 0) return;

    let slot = rects.length;
    for (let i = 0; i < rects.length; i++) {
      const mid = rects[i].rect.top + rects[i].rect.height / 2;
      if (clientY < mid) {
        slot = i;
        break;
      }
    }
    session.targetSlot = slot;

    const isNoOp = slot === session.draggedIndex || slot === session.draggedIndex + 1;
    if (isNoOp) {
      listEl.removeAttribute('data-drop');
      return;
    }

    const listRect = listEl.getBoundingClientRect();
    let dropX = listRect.left;
    let dropY: number;

    if (slot === 0) {
      dropY = rects[0].rect.top - 6;
    } else if (slot >= rects.length) {
      dropY = rects[rects.length - 1].rect.bottom + 6;
    } else {
      dropY = (rects[slot - 1].rect.bottom + rects[slot].rect.top) / 2;
    }

    const bezel = listEl.closest('.phone-preview-bezel') as HTMLElement | null;
    if (bezel) {
      const bRect = bezel.getBoundingClientRect();
      dropX -= bRect.left + bezel.clientLeft;
      dropY -= bRect.top + bezel.clientTop;
    }

    listEl.setAttribute('data-drop', 'true');
    listEl.style.setProperty('--drop-x', `${dropX}px`);
    listEl.style.setProperty('--drop-y', `${dropY}px`);
    listEl.style.setProperty('--drop-w', `${listRect.width}px`);
  }, []);

  const cleanupDrag = useCallback((cancelOnly: boolean) => {
    const session = dragSessionRef.current;
    dragSessionRef.current = null;
    document.body.classList.remove('kora-is-dragging');

    const listEl = listRef.current;
    if (listEl) {
      listEl.removeAttribute('data-drop');
      listEl.style.removeProperty('--drop-x');
      listEl.style.removeProperty('--drop-y');
      listEl.style.removeProperty('--drop-w');
    }

    if (!session) return;

    if (session.rafId !== null) {
      window.cancelAnimationFrame(session.rafId);
    }

    try {
      if (session.handleEl.hasPointerCapture(session.pointerId)) {
        session.handleEl.releasePointerCapture(session.pointerId);
      }
    } catch {
      // Ignore release errors
    }

    const draggedEl = itemRefs.current[session.draggedId];
    const releasedTop = draggedEl ? draggedEl.getBoundingClientRect().top : undefined;

    if (draggedEl) {
      draggedEl.style.translate = '';
      draggedEl.style.scale = '';
    }

    setDraggingId(null);

    if (cancelOnly) {
      if (draggedEl && releasedTop !== undefined && !prefersReducedMotion()) {
        const finalTop = draggedEl.getBoundingClientRect().top;
        const delta = releasedTop - finalTop;
        if (Math.abs(delta) > 1) {
          draggedEl.animate(
            [{ translate: `0px ${delta}px` }, { translate: '0px 0px' }],
            { duration: 200, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
          );
        }
      }
      announce('Reihenfolge beibehalten');
      return;
    }

    const currentIds = idsRef.current;
    const rawSlot = session.targetSlot;
    const targetIndex = rawSlot > session.draggedIndex ? rawSlot - 1 : rawSlot;
    if (targetIndex !== session.draggedIndex) {
      const before = captureRects();
      if (releasedTop !== undefined) {
        before[session.draggedId] = releasedTop;
      }
      pendingFlipRef.current = before;
      const nextIds = reorderListById(currentIds, session.draggedId, targetIndex);
      onReorder(nextIds);
      const label = getLabel?.(session.draggedId) ?? 'Übung';
      announce(`${label} auf Position ${targetIndex + 1} verschoben`);
    }
  }, [announce, captureRects, getLabel, onReorder]);

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const session = dragSessionRef.current;
      if (!session || e.pointerId !== session.pointerId) return;
      session.lastClientY = e.clientY;
      updateDropVisuals(e.clientY);
    };

    const onPointerUp = (e: PointerEvent) => {
      const session = dragSessionRef.current;
      if (!session || e.pointerId !== session.pointerId) return;
      updateDropVisuals(e.clientY);
      cleanupDrag(false);
    };

    const onPointerCancel = (e: PointerEvent) => {
      const session = dragSessionRef.current;
      if (!session || e.pointerId !== session.pointerId) return;
      cleanupDrag(true);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dragSessionRef.current) {
        e.preventDefault();
        cleanupDrag(true);
      }
    };

    document.addEventListener('pointermove', onPointerMove);
    document.addEventListener('pointerup', onPointerUp);
    document.addEventListener('pointercancel', onPointerCancel);
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('pointercancel', onPointerCancel);
      document.removeEventListener('keydown', onKeyDown);
      if (dragSessionRef.current) {
        cleanupDrag(true);
      }
    };
  }, [cleanupDrag, updateDropVisuals]);

  const startAutoScrollLoop = useCallback(() => {
    const tick = (now: number) => {
      const session = dragSessionRef.current;
      if (!session) return;

      const dt = Math.min(48, Math.max(8, now - session.lastFrameTime));
      session.lastFrameTime = now;

      const container = session.scrollContainer;
      const boundsTop = container ? container.getBoundingClientRect().top : 0;
      const boundsBottom = container
        ? container.getBoundingClientRect().bottom
        : window.innerHeight;
      const boundsHeight = boundsBottom - boundsTop;
      const edgeZone = Math.max(52, Math.min(session.itemHeight, boundsHeight / 3));

      let velocity = 0;
      if (session.lastClientY < boundsTop + edgeZone) {
        const depth = Math.min(1.5, (boundsTop + edgeZone - session.lastClientY) / edgeZone);
        velocity = -depth * 0.55 * dt;
      } else if (session.lastClientY > boundsBottom - edgeZone) {
        const depth = Math.min(1.5, (session.lastClientY - (boundsBottom - edgeZone)) / edgeZone);
        velocity = depth * 0.55 * dt;
      }

      if (Math.abs(velocity) >= 0.5) {
        if (container) {
          container.scrollTop += velocity;
        } else {
          window.scrollBy(0, velocity);
        }
        updateDropVisuals(session.lastClientY);
      }

      session.rafId = window.requestAnimationFrame(tick);
    };

    if (dragSessionRef.current) {
      dragSessionRef.current.lastFrameTime = performance.now();
      dragSessionRef.current.rafId = window.requestAnimationFrame(tick);
    }
  }, [updateDropVisuals]);

  const handlePointerDown = useCallback(
    (id: string) => (e: React.PointerEvent<HTMLElement>) => {
      if (disabled || idsRef.current.length <= 1) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (dragSessionRef.current) return;

      const itemEl = itemRefs.current[id];
      const listEl = listRef.current;
      if (!itemEl || !listEl) return;

      e.preventDefault();
      e.stopPropagation();

      const handleEl = e.currentTarget;
      const draggedIndex = idsRef.current.indexOf(id);
      if (draggedIndex === -1) return;

      try {
        handleEl.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported in simulated events
      }

      const scrollContainer = findScrollContainer(listEl);
      const itemRect = itemEl.getBoundingClientRect();

      dragSessionRef.current = {
        draggedId: id,
        draggedIndex,
        pointerId: e.pointerId,
        startClientY: e.clientY,
        lastClientY: e.clientY,
        startScrollTop: getScrollTop(scrollContainer),
        itemHeight: itemRect.height,
        handleEl,
        scrollContainer,
        targetSlot: draggedIndex,
        rafId: null,
        lastFrameTime: performance.now()
      };

      document.body.classList.add('kora-is-dragging');
      setGrabbedId(null);
      setDraggingId(id);
      updateDropVisuals(e.clientY);
      startAutoScrollLoop();
    },
    [disabled, startAutoScrollLoop, updateDropVisuals]
  );

  const handleKeyDown = useCallback(
    (id: string) => (e: React.KeyboardEvent<HTMLElement>) => {
      if (disabled || idsRef.current.length <= 1) return;
      const label = getLabel?.(id) ?? 'Übung';

      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        if (grabbedId === id) {
          setGrabbedId(null);
          keyboardGrabOriginRef.current = null;
          announce(`${label} abgelegt`);
        } else {
          setGrabbedId(id);
          keyboardGrabOriginRef.current = [...idsRef.current];
          announce(
            `${label} gegriffen. Pfeil hoch/runter zum Verschieben, Leertaste zum Ablegen, Escape zum Abbrechen.`
          );
        }
        return;
      }

      if (grabbedId !== id) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (keyboardGrabOriginRef.current) {
          pendingFlipRef.current = captureRects();
          onReorder(keyboardGrabOriginRef.current);
        }
        keyboardGrabOriginRef.current = null;
        setGrabbedId(null);
        announce(`${label} zurückgesetzt`);
        return;
      }

      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        const currIdx = idsRef.current.indexOf(id);
        const targetIdx = e.key === 'ArrowUp' ? currIdx - 1 : currIdx + 1;
        if (targetIdx < 0 || targetIdx >= idsRef.current.length) return;

        pendingFlipRef.current = captureRects();
        const next = reorderListById(idsRef.current, id, targetIdx);
        onReorder(next);
        announce(`${label} auf Position ${targetIdx + 1} von ${next.length} verschoben`);

        window.requestAnimationFrame(() => {
          itemRefs.current[id]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
          handleRefs.current[id]?.focus({ preventScroll: true });
        });
      }
    },
    [announce, captureRects, disabled, getLabel, grabbedId, onReorder]
  );

  const registerListRef = useCallback((el: HTMLDivElement | null) => {
    listRef.current = el;
  }, []);

  const registerItemRef = useCallback(
    (id: string) => (el: HTMLElement | null) => {
      itemRefs.current[id] = el;
    },
    []
  );

  const getHandleProps = useCallback(
    (id: string) => ({
      ref: (el: HTMLElement | null) => {
        handleRefs.current[id] = el;
      },
      'aria-pressed': grabbedId === id,
      'aria-label': `${getLabel?.(id) ?? 'Übung'} verschieben`,
      onPointerDown: handlePointerDown(id),
      onKeyDown: handleKeyDown(id),
      onLostPointerCapture: () => {
        if (dragSessionRef.current?.draggedId === id) {
          cleanupDrag(false);
        }
      },
      onBlur: () => {
        if (grabbedId === id) {
          setGrabbedId(null);
          keyboardGrabOriginRef.current = null;
        }
      },
      onClick: (e: React.MouseEvent) => {
        e.stopPropagation();
      }
    }),
    [cleanupDrag, getLabel, grabbedId, handleKeyDown, handlePointerDown]
  );

  return {
    registerListRef,
    registerItemRef,
    getHandleProps,
    draggingId,
    grabbedId,
    announcement
  };
}
