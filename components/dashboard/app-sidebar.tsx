"use client";

import { SpindoxLogo, SpindoxSegno } from "@/components/brand/spindox";
import { routes } from "@/lib/routes";
import {
  ArrowLeftRight,
  LayoutDashboard,
  ShieldCheck,
} from "lucide-react";

import { DemoGuideButton } from "@/components/dashboard/demo-guide-button";
import { NavMain, NavMainFallback } from "@/components/dashboard/nav-main";
import {
  isAdminAreaPathname,
  navGroupsFor,
  sidebarGroupsFor,
} from "@/components/dashboard/sections";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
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

/**
 * Brand row: the way home. `actor` is missing while the viewer is resolved:
 * the row is the same, and leads to the work area.
 */
export function SidebarBrand({ actor }: { actor?: ActorType }) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        size="lg"
        tooltip="DevRecruit · Spindox"
        render={
          <Link href={actor === "admin" ? routes.admin.home() : routes.home()} />
        }
        className="hover:bg-sidebar-accent/70"
      >
        {/* The collapsed rail has no room for the wordmark: the segno
            stands for it */}
        <SpindoxSegno className="hidden group-data-[collapsible=icon]:block w-8! h-auto! text-sidebar-primary" />
        <div className="group-data-[collapsible=icon]:hidden flex-1 gap-1.5 grid px-0.5 text-left leading-tight">
          <SpindoxLogo className="w-26" />
          <span className="text-sidebar-foreground/80 text-xs truncate">
            DevRecruit · Selezione tecnica
          </span>
        </div>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

/** Switch between the two areas, for an Amministratore only. */
export function SidebarAreaSwitch() {
  return (
    <Suspense fallback={<AdminAreaSwitchFallback />}>
      <AdminAreaSwitch />
    </Suspense>
  );
}

function ActorNavMain({ actor }: { actor: ActorType }) {
  const pathname = usePathname();
  return <NavMain groups={sidebarGroupsFor(actor, pathname)} />;
}

/** Entries of the current actor: presentation only, never an access rule. */
export function SidebarNav({ actor }: { actor: ActorType }) {
  return (
    <Suspense fallback={<NavMainFallback groups={navGroupsFor(actor)} />}>
      <ActorNavMain actor={actor} />
    </Suspense>
  );
}

/** Rows of the entries while the viewer is resolved. */
export function SidebarNavSkeleton() {
  return [4, 3].map((rows) => (
    <SidebarGroup key={rows} className="py-1">
      {rows === 3 && (
        <SidebarGroupLabel>
          <Skeleton className="w-16 h-3" />
        </SidebarGroupLabel>
      )}
      <SidebarGroupContent>
        <SidebarMenu className="gap-0.5">
          {Array.from({ length: rows }, (_, index) => (
            <SidebarMenuItem key={index}>
              <div className="flex items-center gap-2 px-2 h-9">
                <Skeleton className="rounded-md size-4.5 shrink-0" />
                <Skeleton className="w-24 h-4 group-data-[collapsible=icon]:hidden" />
              </div>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  ));
}

/**
 * Sidebar: racing green rail in both themes. The `ink` class (globals.css)
 * re-tunes text and section hues for the green; it's applied on each slot so
 * the mobile sheet gets it too.
 *
 * The frame is static. What depends on the viewer arrives in the slots, each
 * in its own Suspense boundary (app-shell.tsx).
 */
export function AppSidebar({
  brand,
  nav,
  user,
  poc = false,
}: {
  brand: React.ReactNode;
  nav: React.ReactNode;
  user: React.ReactNode;
  poc?: boolean;
}) {
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="ink px-2 pt-3 pb-2">
        <SidebarMenu className="gap-1.5">{brand}</SidebarMenu>
      </SidebarHeader>
      <SidebarContent className="ink pt-1">{nav}</SidebarContent>
      <SidebarFooter className="ink gap-1.5 p-0 pb-3">
        {poc && (
          <div className="px-2">
            <DemoGuideButton />
          </div>
        )}
        <div className="mx-4 border-sidebar-border border-t" />
        <div className="px-2">{user}</div>
      </SidebarFooter>
    </Sidebar>
  );
}
