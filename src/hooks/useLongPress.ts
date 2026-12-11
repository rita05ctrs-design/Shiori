"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface LongPressPoint {
  x: number;
  y: number;
}

interface UseLongPressOptions {
  onLongPress: (point?: LongPressPoint) => void;
  delayMs?: number;
  moveThresholdPx?: number;
  disabled?: boolean;
}

/**
 * Tactile long-press detector for mobile & touch devices (plus right-click contextmenu).
 * - Cancels immediately if the finger moves > moveThresholdPx (preserves smooth scrolling & rail swiping).
 * - Suppresses the synthetic click after a long-press so lifting the finger doesn't trigger navigation.
 * - Prevents the native iOS Safari / Android Chrome callout menu via onContextMenu.
 */
export function useLongPress({
  onLongPress,
  delayMs = 420,
  moveThresholdPx = 10,
  disabled = false,
}: UseLongPressOptions) {
  const [isPressing, setIsPressing] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startPointRef = useRef<LongPressPoint | null>(null);
  const suppressUntilRef = useRef<number>(0);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startPointRef.current = null;
    setIsPressing(false);
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  const triggerLongPress = useCallback(
    (point?: LongPressPoint) => {
      const origin = point ?? startPointRef.current ?? undefined;
      clearTimer();
      suppressUntilRef.current = Date.now() + 500;
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        try {
          navigator.vibrate(14);
        } catch {
          // ignore vibration errors on restricted browsers
        }
      }
      onLongPress(origin);
    },
    [clearTimer, onLongPress]
  );

  const onTouchStart = useCallback(
    (e: React.TouchEvent<HTMLElement>) => {
      if (disabled || e.touches.length !== 1) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("button")) return;

      const touch = e.touches[0];
      const pt = { x: touch.clientX, y: touch.clientY };
      startPointRef.current = pt;
      setIsPressing(true);

      if (timerRef.current !== null) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        triggerLongPress(pt);
      }, delayMs);
    },
    [delayMs, disabled, triggerLongPress]
  );

  const onTouchMove = useCallback(
    (e: React.TouchEvent<HTMLElement>) => {
      if (!startPointRef.current || e.touches.length !== 1) {
        clearTimer();
        return;
      }
      const touch = e.touches[0];
      const dx = Math.abs(touch.clientX - startPointRef.current.x);
      const dy = Math.abs(touch.clientY - startPointRef.current.y);
      if (dx > moveThresholdPx || dy > moveThresholdPx) {
        clearTimer();
      }
    },
    [clearTimer, moveThresholdPx]
  );

  const onTouchEnd = useCallback(() => {
    clearTimer();
  }, [clearTimer]);

  const onTouchCancel = useCallback(() => {
    clearTimer();
  }, [clearTimer]);

  const onClickCapture = useCallback((e: React.MouseEvent<HTMLElement>) => {
    if (Date.now() < suppressUntilRef.current) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, []);

  const onContextMenu = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      if (disabled) return;
      e.preventDefault();
      e.stopPropagation();
      triggerLongPress({ x: e.clientX, y: e.clientY });
    },
    [disabled, triggerLongPress]
  );

  return {
    isPressing,
    longPressHandlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel,
      onClickCapture,
      onContextMenu,
    },
  };
}
