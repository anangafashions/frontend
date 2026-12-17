"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { ensureSessionStarted } from "@/lib/analytics";

export default function AnalyticsTracker() {
  const pathname = usePathname();

  useEffect(() => {
    ensureSessionStarted();
  }, [pathname]);

  return null;
}
