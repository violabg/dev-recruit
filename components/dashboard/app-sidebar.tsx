"use client";

import { routes } from "@/lib/routes";
import { BrainCircuit } from "lucide-react";

import { NavMain, NavMainFallback } from "@/components/dashboard/nav-main";
import { NavUser } from "@/components/dashboard/nav-user";
import { navGroupsFor } from "@/components/dashboard/sections";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import type { ActorType } from "@/lib/prisma/client";
import Link from "next/link";
import { Suspense } from "react";

/**
 * Sidebar: navy ink rail in both themes. The `ink` class (globals.css)
 * re-tunes text and section hues for the navy; it's applied on each slot so
 * the mobile sheet gets it too.
 *
 * The entries are those of the current actor, received from the server:
 * presentation only, never an access rule. The login is real in both modes,
 * so the user menu is always there.
 */
export function AppSidebar({
  actor,
  ...props
}: { actor: ActorType } & React.ComponentProps<typeof Sidebar>) {
  const groups = navGroupsFor(actor);
  const home = actor === "admin" ? routes.admin.home() : routes.home();

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader className="ink px-2 pt-3 pb-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              tooltip="DevRecruit AI"
              render={<Link href={home} />}
              className="hover:bg-sidebar-accent/70"
            >
              <div className="flex justify-center items-center bg-primary rounded-lg size-8 aspect-square text-primary-foreground">
                <BrainCircuit className="size-5" />
              </div>
              <div className="flex-1 grid text-left leading-tight">
                <span className="font-display font-semibold text-[1.05rem] text-sidebar-foreground tracking-tight truncate">
                  DevRecruit
                </span>
                <span className="text-sidebar-foreground/60 text-xs truncate">
                  Selezione tecnica con AI
                </span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent className="ink pt-1">
        <Suspense fallback={<NavMainFallback groups={groups} />}>
          <NavMain groups={groups} />
        </Suspense>
      </SidebarContent>
      <SidebarFooter className="ink gap-1 p-0 pb-3">
        <div className="mx-4 border-sidebar-border border-t" />
        <div className="px-2">
          <NavUser />
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
