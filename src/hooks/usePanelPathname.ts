"use client";

import { usePathname } from "next/navigation";
import { toInternalPath, type Panel } from "@/lib/panels";

// usePathname() has no /patient, /dentist or /clinic prefix on a panel's own
// host. Use this hook when comparing against prefixed paths.
export function usePanelPathname(panel: Panel): string {
  return toInternalPath(panel, usePathname());
}
