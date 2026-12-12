"use client";

import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { openDemoCompanionWindow } from "@/lib/demo/bridge";
import { ExternalLink, Presentation } from "lucide-react";

/**
 * Sidebar footer launcher shown only in POC mode: opens the /demo companion
 * guide in a side-by-side window so the presenter or evaluator can follow the
 * walkthrough and reset demo data while interacting with the app.
 */
export function DemoGuideButton() {
  return (
    <SidebarMenu data-agent-hidden="">
      <SidebarMenuItem>
        <SidebarMenuButton
          tooltip="Apri la guida demo HR in una finestra affiancata"
          aria-label="Apri guida demo HR in una nuova finestra"
          onClick={openDemoCompanionWindow}
          className="h-9 border border-sidebar-border/80 bg-sidebar-accent/40 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors"
        >
          <Presentation className="size-4 text-primary" aria-hidden="true" />
          <span className="font-medium truncate">Guida Demo HR</span>
          <ExternalLink
            aria-hidden="true"
            className="ml-auto size-3.5 text-sidebar-foreground/60 group-data-[collapsible=icon]:hidden"
          />
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
