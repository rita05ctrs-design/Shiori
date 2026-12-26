"use client";

import React, { useSyncExternalStore } from "react";
import { Download } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { cn } from "@/lib/utils";

// shortcut: version written in the file name, change it with each new installer on GitHub
const INSTALLER_URL =
  "https://github.com/rita05ctrs-design/Shiori/releases/latest/download/Shiori_1.0.0_x64-setup.exe";

/** True inside the Windows app itself. */
export const isInWindowsApp = () => "__TAURI_INTERNALS__" in window;

const subscribe = () => () => {};
const canDownload = () => /Windows NT/.test(navigator.userAgent) && !isInWindowsApp();

/** Installer download, shown only to visitors on Windows who are not already in the app. */
export function WindowsAppLink({ className }: { className?: string }) {
  const { tr } = useTranslation();
  const show = useSyncExternalStore(subscribe, canDownload, () => false);
  if (!show) return null;

  return (
    <a
      href={INSTALLER_URL}
      className={cn(
        "inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.14] text-xs sm:text-sm font-semibold text-white transition-colors",
        className
      )}
    >
      <Download className="w-4 h-4" aria-hidden="true" />
      <span>{tr("Télécharger l'application Windows")}</span>
    </a>
  );
}
