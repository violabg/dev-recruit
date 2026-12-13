import { routes } from "@/lib/routes";
import type { Route } from "next";
import type { ActorType } from "@/lib/prisma/client";
import {
  Briefcase,
  CalendarClock,
  CalendarDays,
  FileQuestion,
  Gavel,
  LayoutDashboard,
  ListChecks,
  type LucideIcon,
  MessageSquareText,
  PlugZap,
  Route as RouteIcon,
  Settings,
  ShieldCheck,
  Sparkles,
  SquareKanban,
  Tags,
  UserCog,
  Users,
  History,
} from "lucide-react";

/**
 * Dashboard sections and their visual identity.
 *
 * Each section owns one hue (see `--section-*` tokens in app/globals.css).
 * The same hue tints the sidebar icon and the header band (stripe and
 * eyebrow, see SectionMark), so the colour alone tells the user which area
 * they are in. Class strings are written out in full so Tailwind can detect
 * them.
 */
export type SectionKey =
  | "overview"
  | "positions"
  | "applications"
  | "candidates"
  | "agenda"
  | "exercises"
  | "presets"
  | "settings"
  | "users"
  | "mcp"
  | "adminHome"
  | "adminPositions"
  | "adminPathTemplates"
  | "adminCandidates"
  | "adminApplications"
  | "adminSessions"
  | "adminFeedbacks"
  | "adminDecisions"
  | "adminExercises"
  | "adminQuestions"
  | "adminReasons"
  | "adminHistory";

export type Section = {
  key: SectionKey;
  label: string;
  href: Route;
  icon: LucideIcon;
  /** Icon colour */
  text: string;
  /** Soft tinted background for icon tiles */
  tile: string;
  /** Solid fill for the header band stripe */
  rule: string;
};

export const SECTIONS: Record<SectionKey, Section> = {
  overview: {
    key: "overview",
    label: "Le mie azioni",
    href: routes.home(),
    icon: LayoutDashboard,
    text: "text-primary",
    tile: "bg-primary/12 ring-primary/20",
    rule: "bg-primary",
  },
  positions: {
    key: "positions",
    label: "Posizioni",
    href: routes.positions(),
    icon: Briefcase,
    text: "text-section-positions",
    tile: "bg-section-positions/12 ring-section-positions/20",
    rule: "bg-section-positions",
  },
  // Same hue as the candidates: no section token exists for applications
  applications: {
    key: "applications",
    label: "Candidature",
    // URL prefix of the application pages: there is no list page
    href: "/dashboard/applications" as Route,
    icon: SquareKanban,
    text: "text-section-candidates",
    tile: "bg-section-candidates/12 ring-section-candidates/20",
    rule: "bg-section-candidates",
  },
  candidates: {
    key: "candidates",
    label: "Candidati",
    href: routes.candidates(),
    icon: Users,
    text: "text-section-candidates",
    tile: "bg-section-candidates/12 ring-section-candidates/20",
    rule: "bg-section-candidates",
  },
  // Same hue as the candidates: sessions belong to the hiring workflow
  agenda: {
    key: "agenda",
    label: "Agenda",
    href: routes.agenda(),
    icon: CalendarDays,
    text: "text-section-candidates",
    tile: "bg-section-candidates/12 ring-section-candidates/20",
    rule: "bg-section-candidates",
  },
  exercises: {
    key: "exercises",
    label: "Esercizi",
    href: routes.exercises(),
    icon: FileQuestion,
    text: "text-section-exercises",
    tile: "bg-section-exercises/12 ring-section-exercises/20",
    rule: "bg-section-exercises",
  },
  presets: {
    key: "presets",
    label: "Preset",
    href: routes.presets(),
    icon: Sparkles,
    text: "text-section-presets",
    tile: "bg-section-presets/12 ring-section-presets/20",
    rule: "bg-section-presets",
  },
  settings: {
    key: "settings",
    label: "Dati di riferimento",
    href: "/dashboard/settings/reference-data",
    icon: Settings,
    text: "text-section-settings",
    tile: "bg-section-settings/12 ring-section-settings/20",
    rule: "bg-section-settings",
  },
  mcp: {
    key: "mcp",
    label: "MCP",
    href: routes.settingsMcp(),
    icon: PlugZap,
    text: "text-section-settings",
    tile: "bg-section-settings/12 ring-section-settings/20",
    rule: "bg-section-settings",
  },
  // The admin area shares the settings hue: it is configuration and lists
  users: {
    key: "users",
    label: "Utenti",
    href: routes.admin.users(),
    icon: UserCog,
    text: "text-section-settings",
    tile: "bg-section-settings/12 ring-section-settings/20",
    rule: "bg-section-settings",
  },
  adminHome: {
    key: "adminHome",
    label: "Area admin",
    href: routes.admin.home(),
    icon: ShieldCheck,
    text: "text-section-settings",
    tile: "bg-section-settings/12 ring-section-settings/20",
    rule: "bg-section-settings",
  },
  adminPositions: {
    key: "adminPositions",
    label: "Posizioni",
    href: routes.admin.positions(),
    icon: Briefcase,
    text: "text-section-settings",
    tile: "bg-section-settings/12 ring-section-settings/20",
    rule: "bg-section-settings",
  },
  adminPathTemplates: {
    key: "adminPathTemplates",
    label: "Modelli di percorso",
    href: routes.admin.pathTemplates(),
    icon: RouteIcon,
    text: "text-section-settings",
    tile: "bg-section-settings/12 ring-section-settings/20",
    rule: "bg-section-settings",
  },
  adminCandidates: {
    key: "adminCandidates",
    label: "Candidati",
    href: routes.admin.candidates(),
    icon: Users,
    text: "text-section-settings",
    tile: "bg-section-settings/12 ring-section-settings/20",
    rule: "bg-section-settings",
  },
  adminApplications: {
    key: "adminApplications",
    label: "Candidature",
    href: routes.admin.applications(),
    icon: SquareKanban,
    text: "text-section-settings",
    tile: "bg-section-settings/12 ring-section-settings/20",
    rule: "bg-section-settings",
  },
  adminSessions: {
    key: "adminSessions",
    label: "Sessioni",
    href: routes.admin.sessions(),
    icon: CalendarClock,
    text: "text-section-settings",
    tile: "bg-section-settings/12 ring-section-settings/20",
    rule: "bg-section-settings",
  },
  adminFeedbacks: {
    key: "adminFeedbacks",
    label: "Riscontri",
    href: routes.admin.feedbacks(),
    icon: MessageSquareText,
    text: "text-section-settings",
    tile: "bg-section-settings/12 ring-section-settings/20",
    rule: "bg-section-settings",
  },
  adminDecisions: {
    key: "adminDecisions",
    label: "Decisioni",
    href: routes.admin.decisions(),
    icon: Gavel,
    text: "text-section-settings",
    tile: "bg-section-settings/12 ring-section-settings/20",
    rule: "bg-section-settings",
  },
  adminExercises: {
    key: "adminExercises",
    label: "Esercizi",
    href: routes.admin.exercises(),
    icon: FileQuestion,
    text: "text-section-settings",
    tile: "bg-section-settings/12 ring-section-settings/20",
    rule: "bg-section-settings",
  },
  adminQuestions: {
    key: "adminQuestions",
    label: "Domande",
    href: routes.admin.questions(),
    icon: ListChecks,
    text: "text-section-settings",
    tile: "bg-section-settings/12 ring-section-settings/20",
    rule: "bg-section-settings",
  },
  adminReasons: {
    key: "adminReasons",
    label: "Motivi",
    href: routes.admin.reasons(),
    icon: Tags,
    text: "text-section-settings",
    tile: "bg-section-settings/12 ring-section-settings/20",
    rule: "bg-section-settings",
  },
  adminHistory: {
    key: "adminHistory",
    label: "Storico correzioni",
    href: routes.admin.history(),
    icon: History,
    text: "text-section-settings",
    tile: "bg-section-settings/12 ring-section-settings/20",
    rule: "bg-section-settings",
  },
};

export type NavGroup = { label?: string; items: Section[] };

/** Reusable material shared by the Responsabile and the Intervistatore */
const LIBRARY_GROUP: NavGroup = {
  label: "Libreria",
  items: [SECTIONS.exercises, SECTIONS.presets, SECTIONS.settings],
};

/**
 * Sidebar entries of each actor: presentation only, never an access rule.
 * The Amministratore works in the admin area only; the Responsabile and the
 * Intervistatore in the work area.
 */
export const NAV_BY_ACTOR: Record<ActorType, NavGroup[]> = {
  owner: [
    {
      items: [
        SECTIONS.overview,
        SECTIONS.positions,
        SECTIONS.candidates,
        SECTIONS.agenda,
      ],
    },
    LIBRARY_GROUP,
  ],
  interviewer: [
    {
      items: [SECTIONS.overview, SECTIONS.positions, SECTIONS.agenda],
    },
    { label: "Libreria", items: [SECTIONS.exercises] },
  ],
  admin: [
    {
      label: "Elenchi",
      items: [
        SECTIONS.users,
        SECTIONS.adminPositions,
        SECTIONS.adminPathTemplates,
        SECTIONS.adminCandidates,
        SECTIONS.adminApplications,
        SECTIONS.adminSessions,
        SECTIONS.adminFeedbacks,
        SECTIONS.adminDecisions,
        SECTIONS.adminExercises,
        SECTIONS.adminQuestions,
        SECTIONS.adminReasons,
        SECTIONS.adminHistory,
      ],
    },
    {
      label: "Configurazione",
      items: [SECTIONS.presets, SECTIONS.settings, SECTIONS.mcp],
    },
  ],
};

export function navGroupsFor(actor: ActorType): NavGroup[] {
  return NAV_BY_ACTOR[actor];
}

/** True when the route belongs to the admin area rather than the work area. */
export function isAdminAreaPathname(pathname: string): boolean {
  return (
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === routes.settingsMcp() ||
    pathname.startsWith(`${routes.settingsMcp()}/`)
  );
}

/**
 * Sidebar groups for the active route: non-admin actors keep their fixed menu,
 * while an admin sees the admin groups in the admin area and the work-area
 * groups when switching to the dashboard.
 */
export function sidebarGroupsFor(actor: ActorType, pathname: string): NavGroup[] {
  if (actor !== "admin") return NAV_BY_ACTOR[actor];
  return isAdminAreaPathname(pathname) ? NAV_BY_ACTOR.admin : NAV_BY_ACTOR.owner;
}
