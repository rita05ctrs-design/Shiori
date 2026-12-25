"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** How fast the rail catches up with its target, in ms (exponential follow) */
const FOLLOW_MS = 22;
const WHEEL_MS = 90;
const GLIDE_MS = 260;

/**
 * Horizontal rail scrolling:
 * - Mouse drag, release glide and vertical wheel all ease toward one target in a single rAF loop,
 *   so frames falling between two mouse events still move and release keeps the drag's speed
 * - Touch and trackpad keep the browser's own scrolling
 * - `shiori-rail-moving` shields posters from hover effects while the rail moves
 */
export function useDragScroll<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T | null>(null);
  const trackThumbRef = useRef<HTMLDivElement | null>(null);
  const [node, setNode] = useState<T | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const setRef = useCallback((el: T | null) => {
    ref.current = el;
    setNode((prev) => (prev === el ? prev : el));
  }, []);

  const boundsRef = useRef({ left: false, right: true });
  const maxScrollRef = useRef(0);
  const scrollRafRef = useRef(0);
  const suppressClickUntilRef = useRef(0);
  const motionRef = useRef({ rafId: 0, pos: 0, target: 0, tau: FOLLOW_MS, last: 0 });

  const syncThumbAndBounds = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const maxScroll = maxScrollRef.current;
    const scrollLeft = el.scrollLeft;
    const nextLeft = scrollLeft > 4;
    const nextRight = maxScroll - scrollLeft > 4;

    if (boundsRef.current.left !== nextLeft) {
      boundsRef.current.left = nextLeft;
      setCanScrollLeft(nextLeft);
    }
    if (boundsRef.current.right !== nextRight) {
      boundsRef.current.right = nextRight;
      setCanScrollRight(nextRight);
    }

    if (trackThumbRef.current) {
      const progress = maxScroll > 0 ? Math.min(1, Math.max(0, scrollLeft / maxScroll)) : 0;
      trackThumbRef.current.style.transform = `translate3d(${progress * 257}%, 0, 0)`;
    }
  }, []);

  const measureMaxScroll = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    maxScrollRef.current = Math.max(0, el.scrollWidth - el.clientWidth);
    el.style.setProperty("--rail-width", `${el.scrollWidth}px`);
    syncThumbAndBounds();
  }, [syncThumbAndBounds]);

  const scheduleScrollSync = useCallback(() => {
    if (scrollRafRef.current) return;
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = 0;
      if (maxScrollRef.current === 0 && ref.current) {
        maxScrollRef.current = Math.max(0, ref.current.scrollWidth - ref.current.clientWidth);
      }
      syncThumbAndBounds();
    });
  }, [syncThumbAndBounds]);

  const stopMotion = useCallback(() => {
    cancelAnimationFrame(motionRef.current.rafId);
    motionRef.current.rafId = 0;
  }, []);

  const moveTo = useCallback((target: number, tau: number) => {
    const el = ref.current;
    if (!el) return;
    const m = motionRef.current;
    m.target = Math.max(0, Math.min(maxScrollRef.current, target));
    m.tau = tau;
    if (m.rafId) return;
    // Own float position: browsers round scrollLeft, which would stall slow movement
    m.pos = el.scrollLeft;
    m.last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(50, Math.max(0, now - m.last));
      m.last = now;
      m.pos += (m.target - m.pos) * (1 - Math.exp(-dt / m.tau));
      // A long glide ends in a crawl that keeps posters shielded from clicks: cut it, except at an edge
      const crawls = m.tau === GLIDE_MS && m.target > 0 && m.target < maxScrollRef.current;
      const done = Math.abs(m.target - m.pos) < (crawls ? 8 : 1);
      el.scrollLeft = done && !crawls ? m.target : m.pos;
      m.rafId = done ? 0 : requestAnimationFrame(step);
    };
    m.rafId = requestAnimationFrame(step);
  }, []);

  /** Ease the rail by a distance; repeated calls add up */
  const glideBy = useCallback(
    (delta: number) => {
      const m = motionRef.current;
      moveTo((m.rafId ? m.target : (ref.current?.scrollLeft ?? 0)) + delta, WHEEL_MS);
    },
    [moveTo]
  );

  useEffect(() => {
    const el = node ?? ref.current;
    if (!el) return;

    measureMaxScroll();
    let idleTimer: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      if (idleTimer === undefined) el.classList.add("shiori-rail-moving");
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        idleTimer = undefined;
        el.classList.remove("shiori-rail-moving");
      }, 110);
      scheduleScrollSync();
    };
    const onWheel = (e: WheelEvent) => {
      // The browser scrolls the rail itself on a horizontal wheel: do not fight it
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) stopMotion();
    };

    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("resize", measureMaxScroll, { passive: true });

    const ro = new ResizeObserver(() => measureMaxScroll());
    ro.observe(el);

    const mo = new MutationObserver(() => measureMaxScroll());
    mo.observe(el, { childList: true });

    return () => {
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("wheel", onWheel);
      window.removeEventListener("resize", measureMaxScroll);
      ro.disconnect();
      mo.disconnect();
      clearTimeout(idleTimer);
      el.classList.remove("shiori-rail-moving");
      cancelAnimationFrame(scrollRafRef.current);
      scrollRafRef.current = 0;
      stopMotion();
    };
  }, [node, measureMaxScroll, scheduleScrollSync, stopMotion]);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<T>) => {
      stopMotion();
      const el = ref.current;
      if (!el || e.pointerType !== "mouse" || e.button !== 0) return;
      if ((e.target as HTMLElement | null)?.closest("button")) return;

      maxScrollRef.current = Math.max(0, el.scrollWidth - el.clientWidth);
      const startX = e.clientX;
      const startScroll = el.scrollLeft;
      let dragging = false;
      let lastX = startX;
      let lastTime = e.timeStamp;
      let velocity = 0;

      const onMove = (ev: PointerEvent) => {
        if (!dragging) {
          if (Math.abs(ev.clientX - startX) <= 5) return;
          dragging = true;
          setIsDragging(true);
        }
        moveTo(startScroll - (ev.clientX - startX), FOLLOW_MS);
        const dt = Math.max(1, ev.timeStamp - lastTime);
        velocity = velocity * 0.45 + ((ev.clientX - lastX) / dt) * 0.55;
        lastX = ev.clientX;
        lastTime = ev.timeStamp;
      };

      const onEnd = (ev: Event) => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onEnd);
        window.removeEventListener("pointercancel", onEnd);
        window.removeEventListener("blur", onEnd);
        if (!dragging) return;
        suppressClickUntilRef.current = performance.now() + 200;
        setIsDragging(false);
        // Held still before letting go: stay there
        if (ev.timeStamp - lastTime < 90 && Math.abs(velocity) > 0.1) {
          const target = startScroll - (lastX - startX) - velocity * GLIDE_MS;
          const beyondEdge = target < 0 || target > maxScrollRef.current;
          moveTo(target, beyondEdge ? WHEEL_MS : GLIDE_MS);
        }
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onEnd);
      window.addEventListener("pointercancel", onEnd);
      window.addEventListener("blur", onEnd);
    },
    [moveTo, stopMotion]
  );

  const onClickCapture = useCallback((e: React.MouseEvent<T>) => {
    if (performance.now() < suppressClickUntilRef.current) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, []);

  const onDragStart = useCallback((e: React.DragEvent<T>) => {
    e.preventDefault();
  }, []);

  const scrollByAmount = useCallback(
    (dir: -1 | 1) => {
      const el = ref.current;
      if (!el) return;
      stopMotion();
      el.scrollBy({
        left: dir * Math.min(720, el.clientWidth * 0.8),
        behavior: "smooth",
      });
    },
    [stopMotion]
  );

  return {
    ref,
    setRef,
    trackThumbRef,
    isDragging,
    canScrollLeft,
    canScrollRight,
    scrollByAmount,
    glideBy,
    dragHandlers: {
      onPointerDown,
      onClickCapture,
      onDragStart,
    },
  };
}
