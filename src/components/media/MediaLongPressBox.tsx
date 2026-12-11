"use client";

import React from "react";
import { useShiori } from "@/context/ShioriContext";
import { useLongPress } from "@/hooks/useLongPress";
import { cn } from "@/lib/utils";
import type { LibraryEntry, MediaItem } from "@/types/media";

interface MediaLongPressBoxProps {
  media: MediaItem | LibraryEntry;
  className?: string;
  children: React.ReactNode;
}

/**
 * Lightweight wrapper that adds tactile mobile long-press & desktop right-click
 * context menu support (and suppresses native iOS Safari link callouts)
 * around any anime/manga card inside a list.
 */
export function MediaLongPressBox({
  media,
  className,
  children,
}: MediaLongPressBoxProps) {
  const { openContextMenu } = useShiori();
  const { isPressing, longPressHandlers } = useLongPress({
    onLongPress: (pt) => openContextMenu(media, pt),
  });

  return (
    <div
      data-pressing={isPressing ? "true" : undefined}
      {...longPressHandlers}
      className={cn("shiori-touch-card", className)}
    >
      {children}
    </div>
  );
}
