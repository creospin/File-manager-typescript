import { useCallback, useRef } from 'react';
import type React from 'react';

interface UseLongPressOptions {
  delayMs?: number;
  moveThresholdPx?: number;
  onLongPress: (coords: { x: number; y: number }) => void;
}

export function useLongPress({
  delayMs = 450,
  moveThresholdPx = 8,
  onLongPress,
}: UseLongPressOptions) {
  const timerRef = useRef<number | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const triggeredRef = useRef(false);

  const clear = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startPosRef.current = null;
  }, []);

  const onTouchStart = useCallback(
    (e: React.TouchEvent) => {
      if (e.touches.length !== 1) {
        clear();
        return;
      }
      const touch = e.touches[0];
      triggeredRef.current = false;
      startPosRef.current = { x: touch.clientX, y: touch.clientY };

      clear();
      startPosRef.current = { x: touch.clientX, y: touch.clientY };
      timerRef.current = window.setTimeout(() => {
        triggeredRef.current = true;
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          try {
            navigator.vibrate(15);
          } catch {
            // Ignore vibration failures
          }
        }
        onLongPress({ x: touch.clientX, y: touch.clientY });
      }, delayMs);
    },
    [clear, delayMs, onLongPress]
  );

  const onTouchMove = useCallback(
    (e: React.TouchEvent) => {
      if (!startPosRef.current || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx = touch.clientX - startPosRef.current.x;
      const dy = touch.clientY - startPosRef.current.y;
      if (Math.hypot(dx, dy) > moveThresholdPx) {
        clear();
      }
    },
    [clear, moveThresholdPx]
  );

  const onTouchEnd = useCallback(
    (e: React.TouchEvent) => {
      if (triggeredRef.current) {
        e.preventDefault();
      }
      clear();
    },
    [clear]
  );

  const consumeLongPressFlag = useCallback(() => {
    if (triggeredRef.current) {
      triggeredRef.current = false;
      return true;
    }
    return false;
  }, []);

  return {
    touchHandlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel: clear,
    },
    consumeLongPressFlag,
  };
}
