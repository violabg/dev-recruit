"use client";

import { colorScheme, sidebarPreference } from "@/lib/preferences";
import { Preferences } from "@ui-sdk/react/preferences";
import { Suspense, type ReactNode } from "react";

export function ThemeProvider({ children }: { children: ReactNode }) {
  return (
    <Preferences preferences={[colorScheme, sidebarPreference]}>
      <Suspense fallback={<div className="w-svw h-svh" />}>
        {children}
      </Suspense>
    </Preferences>
  );
}
