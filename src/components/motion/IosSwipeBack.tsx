"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";

/**
 * Eliminates the "webby" flash on iOS Safari swipe-back (`popstate` suppression)
 * AND provides an interactive native-feeling left-edge swipe-back gesture
 * when running as an installed iOS/mobile standalone PWA.
 */
export function IosSwipeBack() {
  const router = useRouter();
  const [swipeX, setSwipeX] = useState(0);
  const swipeXRef = useRef(0);
  const activeRef = useRef(false);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const popTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 1. Suppress route-enter opacity flash whenever browser/iOS swipe-back triggers popstate
  useEffect(() => {
    const onPopState = () => {
      document.documentElement.dataset.popstate = "true";
      if (popTimerRef.current) clearTimeout(popTimerRef.current);
      popTimerRef.current = setTimeout(() => {
        delete document.documentElement.dataset.popstate;
      }, 450);
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      if (popTimerRef.current) clearTimeout(popTimerRef.current);
    };
  }, []);

  // 2. Interactive left-edge swipe-back in Standalone PWA mode (where Safari edge-swipe isn't present)
  useEffect(() => {
    const nav = window.navigator as Navigator & { standalone?: boolean };
    const isStandalone =
      nav.standalone === true ||
      window.matchMedia?.("(display-mode: standalone)").matches === true;

    if (!isStandalone) return;

    const resetMainTransform = (animate: boolean) => {
      const main = document.querySelector("main") as HTMLElement | null;
      if (!main) return;
      main.style.transition = animate
        ? "transform 240ms cubic-bezier(0.22, 1, 0.36, 1)"
        : "none";
      main.style.transform = "";
      if (animate) {
        setTimeout(() => {
          main.style.transition = "";
        }, 250);
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || window.history.length <= 1) return;
      const t = e.touches[0];
      if (t.clientX > 26) return;
      startRef.current = { x: t.clientX, y: t.clientY };
      activeRef.current = false;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!startRef.current || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = t.clientX - startRef.current.x;
      const dy = Math.abs(t.clientY - startRef.current.y);

      if (!activeRef.current) {
        if (dy > 14) {
          startRef.current = null;
          return;
        }
        if (dx > 12) {
          activeRef.current = true;
        } else {
          return;
        }
      }

      const clamped = Math.max(0, Math.min(window.innerWidth * 0.78, dx));
      swipeXRef.current = clamped;
      setSwipeX(clamped);
      const main = document.querySelector("main") as HTMLElement | null;
      if (main) {
        main.style.transition = "none";
        main.style.transform = `translate3d(${clamped}px, 0, 0)`;
      }
    };

    const onTouchEnd = () => {
      if (!activeRef.current) {
        startRef.current = null;
        return;
      }
      const threshold = Math.min(110, window.innerWidth * 0.28);
      const finalX = swipeXRef.current;
      activeRef.current = false;
      startRef.current = null;
      swipeXRef.current = 0;
      setSwipeX(0);

      if (finalX >= threshold) {
        document.documentElement.dataset.popstate = "true";
        resetMainTransform(false);
        router.back();
        setTimeout(() => {
          delete document.documentElement.dataset.popstate;
        }, 450);
      } else {
        resetMainTransform(true);
      }
    };

    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchEnd, { passive: true });

    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [router]);

  if (swipeX <= 0) return null;

  const progress = Math.min(1, swipeX / 110);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-y-0 left-0 z-[190] pointer-events-none flex items-center pl-2"
      style={{ opacity: progress }}
    >
      <div
        className="w-10 h-10 rounded-full bg-[#141724]/92 border border-white/20 shadow-[0_8px_24px_rgba(0,0,0,0.6)] flex items-center justify-center text-white"
        style={{ transform: `scale(${0.75 + progress * 0.25})` }}
      >
        <ChevronLeft className="w-5 h-5" />
      </div>
    </div>
  );
}
