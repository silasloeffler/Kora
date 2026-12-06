import React, { useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';

interface SwipeableExerciseCardProps {
  enabled: boolean;
  onRemove: () => void;
  children: React.ReactNode;
}

/**
 * Wraps a collapsed exercise card with native CSS Scroll-Snap swipe-to-remove.
 * While resting at scrollLeft = 0, the red delete backdrop stays hidden (opacity: 0)
 * so translucent Liquid Glass cards never show red color bleed.
 * When expanded (`enabled = false`), renders children directly so inputs/steppers
 * never conflict with horizontal gestures.
 */
export const SwipeableExerciseCard: React.FC<SwipeableExerciseCardProps> = ({
  enabled,
  onRemove,
  children
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const onRemoveRef = useRef(onRemove);
  const removedRef = useRef(false);
  const removeTimerRef = useRef<number | null>(null);

  const [isSwiping, setIsSwiping] = useState(false);
  const [isActivating, setIsActivating] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);

  useEffect(() => {
    onRemoveRef.current = onRemove;
  }, [onRemove]);

  useEffect(() => {
    if (!enabled) {
      setIsSwiping(false);
      setIsActivating(false);
      setIsRemoving(false);
      removedRef.current = false;
      if (removeTimerRef.current !== null) {
        window.clearTimeout(removeTimerRef.current);
        removeTimerRef.current = null;
      }
      return;
    }

    const track = trackRef.current;
    const content = contentRef.current;
    if (!track || !content) return;

    const onScroll = () => {
      const swipingNow = track.scrollLeft > 4;
      setIsSwiping((prev) => (prev === swipingNow ? prev : swipingNow));
    };

    track.addEventListener('scroll', onScroll, { passive: true });

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[entries.length - 1];
          if (!entry || removedRef.current) return;
          const ratio = entry.intersectionRatio;

          if (ratio < 0.22) {
            removedRef.current = true;
            setIsRemoving(true);
            setIsActivating(true);
            const reduceMotion =
              typeof window !== 'undefined' &&
              window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
            const delay = reduceMotion ? 0 : 150;
            removeTimerRef.current = window.setTimeout(() => {
              onRemoveRef.current();
            }, delay);
            return;
          }

          setIsActivating(ratio < 0.78);
        },
        {
          root: track,
          threshold: [0.22, 0.78]
        }
      );
      observer.observe(content);
    }

    return () => {
      track.removeEventListener('scroll', onScroll);
      observer?.disconnect();
      if (removeTimerRef.current !== null) {
        window.clearTimeout(removeTimerRef.current);
        removeTimerRef.current = null;
      }
    };
  }, [enabled]);

  if (!enabled) {
    return <>{children}</>;
  }

  return (
    <div
      className={`kora-swipe-item ${isSwiping ? 'is-swiping' : ''} ${
        isActivating ? 'is-activating' : ''
      } ${isRemoving ? 'is-removing' : ''}`}
    >
      <div className="kora-swipe-backdrop" aria-hidden="true">
        <div className="kora-swipe-backdrop-inner">
          <Trash2 className="w-4 h-4" />
          <span>Entfernen</span>
        </div>
      </div>

      <div ref={trackRef} className="kora-swipe-track">
        <div ref={contentRef} className="kora-swipe-content">
          {children}
        </div>
        <div className="kora-swipe-spacer" aria-hidden="true" />
      </div>
    </div>
  );
};
