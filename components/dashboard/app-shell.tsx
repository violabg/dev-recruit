import { AppSidebar } from "@/components/dashboard/app-sidebar";
import { SessionRefreshProvider } from "@/components/dashboard/session-refresh-provider";
import { UserSelector } from "@/components/dashboard/user-selector";
import { ThemeToggle } from "@/components/theme-toggle";
import { buttonVariants } from "@/components/ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/lib/auth-server";
import { getSelectableUsers } from "@/lib/data/users";
import { isPocMode } from "@/lib/poc";
import { CircleHelp } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ViewTransition } from "react";

/**
 * Shared shell of the work area and the admin area: navy rail on the left
 * (both themes); on the right a white band (top bar + page header) above the
 * grey canvas. Breadcrumbs live in each page header; the top bar holds the
 * user selector under the POC flag and the navigation and theme controls.
 * `page-shell`/`page-frame` (globals.css) centre the content and let the page
 * header band span the whole width.
 *
 * Only the sidebar entry and the header selector depend on the current actor:
 * each sits in its own Suspense boundary, so the page children keep their
 * static shell and never wait for the user.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const poc = isPocMode();

  return (
    <SidebarProvider>
      <SessionRefreshProvider />
      <Suspense fallback={<SidebarSkeleton />}>
        <ActorSidebar />
      </Suspense>
      {/* min-w-0: as a flex item the inset defaults to min-width:auto, so the
          nowrap content of a wide table would push the whole page instead of
          scrolling inside the table container. */}
      <SidebarInset className="page-shell overflow-clip min-w-0">
        <header className="top-0 z-30 sticky flex items-center gap-3 bg-band/90 supports-backdrop-filter:bg-band/75 backdrop-blur px-4 @3xl/page:px-8 border-b h-12 shrink-0">
          <SidebarTrigger className="-ml-1.5 text-muted-foreground" />
          <div className="flex items-center gap-1 ml-auto">
            {poc && (
              <Suspense fallback={<Skeleton className="h-8 w-48" />}>
                <HeaderUserSelector />
              </Suspense>
            )}
            <Link
              href="/guida"
              title="Guida operativa"
              aria-label="Apri la guida operativa"
              className={buttonVariants({
                variant: "ghost",
                size: "icon-sm",
                className: "text-muted-foreground",
              })}
            >
              <CircleHelp className="size-[1.2rem]" />
            </Link>
            <ThemeToggle />
          </div>
        </header>
        {/* React 19.3 View Transition: route navigations are Transitions, so the
            content area cross-fades between pages (header/sidebar stay put). */}
        <ViewTransition default="none" update="page-fade">
          <div className="page-frame pb-12 w-full h-full">{children}</div>
        </ViewTransition>
      </SidebarInset>
    </SidebarProvider>
  );
}

/** The current actor is a request value: the request is awaited first. */
async function ActorSidebar() {
  await connection();
  const user = await getCurrentUser();

  return <AppSidebar actor={user?.actor ?? "interviewer"} />;
}

async function HeaderUserSelector() {
  await connection();
  const [user, users] = await Promise.all([
    getCurrentUser(),
    getSelectableUsers(),
  ]);

  if (!user) return null;

  return (
    <UserSelector
      current={{ id: user.id, name: user.name, actor: user.actor }}
      users={users}
    />
  );
}

/** Rails and rows of the sidebar while the current actor is resolved. */
function SidebarSkeleton() {
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="ink px-2 pt-3 pb-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" className="hover:bg-transparent">
              <Skeleton className="rounded-lg size-8" />
              <div className="flex-1 gap-1 grid">
                <Skeleton className="w-24 h-4" />
                <Skeleton className="w-32 h-3" />
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent className="ink gap-1 px-2 pt-2 flex flex-col">
        {Array.from({ length: 6 }).map((_, index) => (
          <Skeleton key={index} className="rounded-md w-full h-9" />
        ))}
      </SidebarContent>
    </Sidebar>
  );
}
