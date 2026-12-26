"use client";

import React, { useState } from "react";

/**
 * Next.js mounts a fresh Template on each navigation, which gives every route its short entrance.
 * The choice is made once, on mount: toggling the animation later in CSS would replay it.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  const [swipedBack] = useState(
    () => typeof document !== "undefined" && document.documentElement.dataset.popstate === "true"
  );
  return <div className={`${swipedBack ? "" : "shiori-route-enter "}w-full min-w-0`}>{children}</div>;
}
