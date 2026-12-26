"use client";

import { useEffect } from "react";

/**
 * Phones already slide the page on a back swipe: flags that return so app/template.tsx skips its own entrance.
 * No custom swipe gesture here: installed apps have the system one too, and both would run together.
 */
export function IosSwipeBack() {
  useEffect(() => {
    const { dataset } = document.documentElement;
    const onPopState = () => {
      if (window.matchMedia("(max-width: 767px), (pointer: coarse)").matches) dataset.popstate = "true";
    };
    const onPointerDown = () => {
      delete dataset.popstate;
    };
    window.addEventListener("popstate", onPopState);
    window.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, []);

  return null;
}
