"use client";

import { routes } from "@/lib/routes";
import {
  ArrowLeftRight,
  BrainCircuit,
  LayoutDashboard,
  ShieldCheck,
} from "lucide-react";

import { DemoGuideButton } from "@/components/dashboard/demo-guide-button";
import { NavMain, NavMainFallback } from "@/components/dashboard/nav-main";
import { NavUser } from "@/components/dashboard/nav-user";
import {
  isAdminAreaPathname,
  navGroupsFor,
  sidebarGroupsFor,
} from "@/components/dashboard/sections";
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
import { usePathname } from "next/navigation";
import { Suspense } from "react";

function AdminAreaSwitch() {
  const pathname = usePathname();
  const inAdmin = isAdminAreaPathname(pathname);
  const href = inAdmin ? routes.home() : routes.admin.home();
  const label = inAdmin ? "Vai alla dashboard" : "Vai all'area admin";
  const Icon = inAdmin ? LayoutDashboard : ShieldCheck;
  const iconClass = inAdmin ? "text-primary" : "text-section-settings";

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        tooltip={label}
        render={<Link href={href} />}
        className="h-9 border border-sidebar-border/80 bg-sidebar-accent/40 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors"
      >
        <Icon className={iconClass} />
        <span className="font-medium truncate">{label}</span>
        <ArrowLeftRight
          aria-hidden
          className="ml-auto size-3.5 text-sidebar-foreground/60 group-data-[collapsible=icon]:hidden"
        />
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

function AdminAreaSwitchFallback() {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        disabled
        className="h-9 border border-sidebar-border/80 bg-sidebar-accent/40 text-sidebar-foreground/60"
      >
        <ArrowLeftRight className="size-4" />
        <span className="font-medium truncate">Area</span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

function ActorNavMain({ actor }: { actor: ActorType }) {
  const pathname = usePathname();
  return <NavMain groups={sidebarGroupsFor(actor, pathname)} />;
}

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
  poc = false,
  ...props
}: { actor: ActorType; poc?: boolean } & React.ComponentProps<typeof Sidebar>) {
  const groups = navGroupsFor(actor);
  const isAdmin = actor === "admin";
  const home = isAdmin ? routes.admin.home() : routes.home();

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader className="ink px-2 pt-3 pb-2">
        <SidebarMenu className="gap-1.5">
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
          {isAdmin && (
            <Suspense fallback={<AdminAreaSwitchFallback />}>
              <AdminAreaSwitch />
            </Suspense>
          )}
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent className="ink pt-1">
        <Suspense fallback={<NavMainFallback groups={groups} />}>
          {isAdmin ? <ActorNavMain actor={actor} /> : <NavMain groups={groups} />}
        </Suspense>
      </SidebarContent>
      <SidebarFooter className="ink gap-1.5 p-0 pb-3">
        {poc && (
          <div className="px-2">
            <DemoGuideButton />
          </div>
        )}
        <div className="mx-4 border-sidebar-border border-t" />
        <div className="px-2">
          <NavUser />
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
