import {
  AppSidebar,
  SidebarAreaSwitch,
  SidebarBrand,
  SidebarNav,
  SidebarNavSkeleton,
} from "@/components/dashboard/app-sidebar";
import { CommandPalette } from "@/components/dashboard/command-palette";
import { ContextualGuideLink } from "@/components/dashboard/contextual-guide-link";
import { NavUser, NavUserSkeleton } from "@/components/dashboard/nav-user";
import { SessionRefreshProvider } from "@/components/dashboard/session-refresh-provider";
import { UiCopilotSheet } from "@/components/dashboard/ui-copilot-sheet";
import { DemoGuideButton } from "@/components/dashboard/demo-guide-button";
import { UserSelector } from "@/components/dashboard/user-selector";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { getIdentity, requireViewer } from "@/lib/auth-server";
import { getSelectableUsers } from "@/lib/data/users";
import { isPocMode } from "@/lib/poc";
import { Suspense } from "react";

/**
 * Shared shell of the work area and the admin area: racing green rail on the left
 * (both themes); on the right a white band (top bar + page header) above the
 * grey canvas. Breadcrumbs live in each page header; the top bar holds the
 * user selector under the POC flag and the navigation and theme controls.
 * `page-shell`/`page-frame` (globals.css) centre the content and let the page
 * header band span the whole width.
 *
 * The frame is static, sidebar included. What depends on the viewer (entries,
 * user menu, selector, assistant) sits in its own Suspense boundary, so the
 * page children never wait for the user. All of them share one read, and
 * without a signed-in user `requireViewer` sends the person to the login.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const poc = isPocMode();

  return (
    <SidebarProvider>
      <SessionRefreshProvider />
      <AppSidebar
        brand={
          <Suspense fallback={<SidebarBrand />}>
            <ViewerBrand />
          </Suspense>
        }
        nav={
          <Suspense fallback={<SidebarNavSkeleton />}>
            <ViewerNav />
          </Suspense>
        }
        demoGuide={
          poc ? (
            <Suspense fallback={null}>
              <ViewerDemoGuide />
            </Suspense>
          ) : undefined
        }
        user={
          <Suspense fallback={<NavUserSkeleton />}>
            <SignedInUser />
          </Suspense>
        }
      />
      {/* min-w-0: as a flex item the inset defaults to min-width:auto, so the
          nowrap content of a wide table would push the whole page instead of
          scrolling inside the table container. */}
      <SidebarInset className="page-shell overflow-clip min-w-0">
        <header className="top-0 z-30 sticky flex items-center gap-2 @3xl/page:gap-3 bg-band/90 supports-backdrop-filter:bg-band/75 backdrop-blur px-4 @3xl/page:px-8 border-b h-12 shrink-0">
          <SidebarTrigger className="-ml-1.5 text-muted-foreground shrink-0" />
          <Suspense fallback={<Skeleton className="h-8 w-24" />}>
            <HeaderCommandPalette />
          </Suspense>
          <div className="flex items-center gap-1 ml-auto min-w-0">
            {poc && (
              <Suspense fallback={<Skeleton className="h-8 w-32 @4xl/page:w-60" />}>
                <HeaderUserSelector />
              </Suspense>
            )}
            <Suspense fallback={<Skeleton className="size-8" />}>
              <ViewerAssistant />
            </Suspense>
            <Suspense fallback={<Skeleton className="size-8" />}>
              <ContextualGuideLink />
            </Suspense>
            <ThemeToggle />
          </div>
        </header>
        <div className="page-frame pb-12 w-full h-full">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}

async function ViewerBrand() {
  const { actor } = await requireViewer();

  return (
    <>
      <SidebarBrand actor={actor} />
      {actor === "admin" && <SidebarAreaSwitch />}
    </>
  );
}

async function ViewerNav() {
  const { actor } = await requireViewer();
  return <SidebarNav actor={actor} />;
}

/** The menu belongs to who signed in, also while the app acts as someone else. */
async function SignedInUser() {
  const identity = await getIdentity();
  if (!identity) return null;

  const { name, email, image } = identity.signedIn;
  return <NavUser user={{ name, email, image }} />;
}

async function HeaderCommandPalette() {
  const { actor } = await requireViewer();
  return <CommandPalette actor={actor} />;
}

async function ViewerDemoGuide() {
  const identity = await getIdentity();
  if (!identity || identity.signedIn.actor !== "admin") return null;

  return (
    <div className="px-2">
      <DemoGuideButton />
    </div>
  );
}

async function HeaderUserSelector() {
  const identity = await getIdentity();
  if (!identity || identity.signedIn.actor !== "admin") return null;

  const users = await getSelectableUsers();
  const user = identity.actingAs;
  return (
    <UserSelector
      current={{ id: user.id, name: user.name, actor: user.actor }}
      currentEmail={user.email}
      users={users}
    />
  );
}

async function ViewerAssistant() {
  const user = await requireViewer();
  const viewer = `${user.id}:${user.actor}`;
  return <UiCopilotSheet key={viewer} viewer={viewer} />;
}
