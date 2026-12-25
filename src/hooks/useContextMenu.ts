"use client";

import { useSyncExternalStore } from "react";
import type { LibraryEntry, MediaItem } from "@/types/media";

interface ContextMenuState {
  id: number;
  media: MediaItem | LibraryEntry;
  point: { x: number; y: number } | null;
}

// Kept out of ShioriContext: every poster reads that context, so opening the menu re-rendered them all.
let state: ContextMenuState | null = null;
let openCount = 0;
const listeners = new Set<() => void>();

function setState(next: ContextMenuState | null) {
  state = next;
  listeners.forEach((notify) => notify());
}

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
};

export function openContextMenu(
  media: MediaItem | LibraryEntry,
  point?: { x: number; y: number } | null
) {
  // Android fires its own contextmenu event right after our long press
  if (state?.media === media) return;
  setState({ id: ++openCount, media, point: point ?? null });
}

export function closeContextMenu() {
  if (state) setState(null);
}

export function useContextMenu() {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => null
  );
}
