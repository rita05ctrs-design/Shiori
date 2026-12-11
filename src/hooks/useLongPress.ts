"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface LongPressPoint {
  x: number;
  y: number;
}

interface UseLongPressOptions {
  onLongPress: (point?: LongPressPoint) => void;
  delayMs?: number;
  pressFeedbackDelayMs?: number;
  moveThresholdPx?: number;
  disabled?: boolean;
}

/**
 * Tactile long-press detector modeled after iOS UIContextMenuInteraction:
 * - Waits pressFeedbackDelayMs (105ms) before starting the lift animation so normal taps/scrolls never twitch.
 * - Cancels immediately if the finger moves > moveThresholdPx (preserves 120fps scrolling & rail swiping).
 * - Triggers haptic feedback + suppresses synthetic click after opening so lifting the finger won't navigate.
 */
export function useLongPress({
  onLongPress,
  delayMs = 420,
  pressFeedbackDelayMs = 105,
  moveThresholdPx = 10,
  disabled = false,
}: UseLongPressOptions) {
  const [isPressing, setIsPressing] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startPointRef = useRef<LongPressPoint | null>(null);
  const suppressUntilRef = useRef<number>(0);

  const clearTimers = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (feedbackTimerRef.current !== null) {
      clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
    startPointRef.current = null;
    setIsPressing(false);
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const triggerLongPress = useCallback(
    (point?: LongPressPoint) => {
      const origin = point ?? startPointRef.current ?? undefined;
      clearTimers();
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
    [clearTimers, onLongPress]
  );

  const onTouchStart = useCallback(
    (e: React.TouchEvent<HTMLElement>) => {
      if (disabled || e.touches.length !== 1) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("button")) return;

      const touch = e.touches[0];
      const pt = { x: touch.clientX, y: touch.clientY };
      startPointRef.current = pt;

      if (feedbackTimerRef.current !== null) clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = setTimeout(() => {
        setIsPressing(true);
      }, pressFeedbackDelayMs);

      if (timerRef.current !== null) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        triggerLongPress(pt);
      }, delayMs);
    },
    [delayMs, disabled, pressFeedbackDelayMs, triggerLongPress]
  );

  const onTouchMove = useCallback(
    (e: React.TouchEvent<HTMLElement>) => {
      if (!startPointRef.current || e.touches.length !== 1) {
        clearTimers();
        return;
      }
      const touch = e.touches[0];
      const dx = Math.abs(touch.clientX - startPointRef.current.x);
      const dy = Math.abs(touch.clientY - startPointRef.current.y);
      if (dx > moveThresholdPx || dy > moveThresholdPx) {
        clearTimers();
      }
    },
    [clearTimers, moveThresholdPx]
  );

  const onTouchEnd = useCallback(() => {
    clearTimers();
  }, [clearTimers]);

  const onTouchCancel = useCallback(() => {
    clearTimers();
  }, [clearTimers]);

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
