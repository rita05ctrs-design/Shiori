"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useReducedMotionConfig } from "framer-motion";

const FLIGHT_MS = 420;
const FLIGHT_EASE = "cubic-bezier(0.32, 0.72, 0, 1)";
const SLOT = "[data-poster-slot]";

/** Page position without the transforms of the entrance animations still running. */
function pagePosition(el: HTMLElement) {
  let x = 0;
  let y = 0;
  for (let node: HTMLElement | null = el; node; node = node.offsetParent as HTMLElement | null) {
    x += node.offsetLeft;
    y += node.offsetTop;
  }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}

/** The clicked poster grows into the poster of the title page. */
export function PosterFlight() {
  const pathname = usePathname();
  const reduced = useReducedMotionConfig();
  const clicked = useRef<{ href: string; src: string; rect: DOMRect; at: number } | null>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      clicked.current = null;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      const link = (e.target as Element | null)?.closest?.('a[href^="/media/"]');
      const img = link?.querySelector("img");
      if (!link || !img?.complete) return;
      const rect = img.getBoundingClientRect();
      // Banners and thumbnails do not have the shape of a poster
      if (rect.width < 60 || rect.height < rect.width * 1.2) return;
      clicked.current = {
        href: link.getAttribute("href") ?? "",
        src: img.currentSrc || img.src,
        rect,
        at: performance.now(),
      };
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  useLayoutEffect(() => {
    const from = clicked.current;
    clicked.current = null;
    if (!from || reduced || from.href !== pathname || performance.now() - from.at > 8000) return;

    const flyer = document.createElement("img");
    flyer.src = from.src;
    flyer.alt = "";
    flyer.setAttribute("aria-hidden", "true");
    flyer.className = "shiori-poster-flyer";
    Object.assign(flyer.style, {
      left: `${from.rect.left}px`,
      top: `${from.rect.top}px`,
      width: `${from.rect.width}px`,
      height: `${from.rect.height}px`,
    });
    document.body.append(flyer);

    let timer = 0;
    const frame = requestAnimationFrame(() => {
      const slot = document.querySelector<HTMLElement>(SLOT);
      if (!slot) return flyer.remove();
      const to = pagePosition(slot);
      const left = to.x - window.scrollX;
      const top = to.y - window.scrollY;
      Object.assign(flyer.style, {
        left: `${left}px`,
        top: `${top}px`,
        width: `${to.w}px`,
        height: `${to.h}px`,
      });
      const flight = flyer.animate(
        [
          {
            transform: `translate(${from.rect.left - left}px, ${from.rect.top - top}px) scale(${from.rect.width / to.w}, ${from.rect.height / to.h})`,
          },
          { transform: "none" },
        ],
        { duration: FLIGHT_MS, easing: FLIGHT_EASE }
      );
      flight.onfinish = () => {
        // Landed: part of the page from now on, so it scrolls with it
        Object.assign(flyer.style, { position: "absolute", left: `${to.x}px`, top: `${to.y}px` });
        const deadline = performance.now() + 4000;
        const settle = () => {
          const poster = document.querySelector<HTMLImageElement>(`${SLOT} img`);
          if (!poster?.complete && performance.now() < deadline) {
            timer = window.setTimeout(settle, 60);
            return;
          }
          flyer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160 }).onfinish = () =>
            flyer.remove();
        };
        settle();
      };
    });

    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      flyer.remove();
    };
  }, [pathname, reduced]);

  return null;
}
