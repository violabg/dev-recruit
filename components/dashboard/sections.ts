import type { ActorType } from "@/lib/prisma/client";
import {
  Briefcase,
  CalendarClock,
  CalendarDays,
  ClipboardCheck,
  FileQuestion,
  Gavel,
  LayoutDashboard,
  ListChecks,
  type LucideIcon,
  MessageSquareText,
  PlugZap,
  Route,
  Settings,
  ShieldCheck,
  Sparkles,
  SquareKanban,
  Tags,
  UserCog,
  Users,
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
  | "quizzes"
  | "presets"
  | "assessments"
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
  | "adminQuizzes"
  | "adminQuestions"
  | "adminReasons";

export type Section = {
  key: SectionKey;
  label: string;
  href: string;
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
    href: "/dashboard",
    icon: LayoutDashboard,
    text: "text-primary",
    tile: "bg-primary/12 ring-primary/20",
    rule: "bg-primary",
  },
  positions: {
    key: "positions",
    label: "Posizioni",
    href: "/dashboard/positions",
    icon: Briefcase,
    text: "text-section-positions",
    tile: "bg-section-positions/12 ring-section-positions/20",
    rule: "bg-section-positions",
  },
  // Same hue as the candidates: no section token exists for applications
  applications: {
    key: "applications",
    label: "Candidature",
    href: "/dashboard/applications",
    icon: SquareKanban,
    text: "text-section-candidates",
    tile: "bg-section-candidates/12 ring-section-candidates/20",
    rule: "bg-section-candidates",
  },
  candidates: {
    key: "candidates",
    label: "Candidati",
    href: "/dashboard/candidates",
    icon: Users,
    text: "text-section-candidates",
    tile: "bg-section-candidates/12 ring-section-candidates/20",
    rule: "bg-section-candidates",
  },
  // Same hue as the candidates: interviews belong to the hiring workflow
  agenda: {
    key: "agenda",
    label: "Agenda",
    href: "/dashboard/agenda",
    icon: CalendarDays,
    text: "text-section-candidates",
    tile: "bg-section-candidates/12 ring-section-candidates/20",
    rule: "bg-section-candidates",
  },
  quizzes: {
    key: "quizzes",
    label: "Test",
    href: "/dashboard/quizzes",
    icon: FileQuestion,
    text: "text-section-quizzes",
    tile: "bg-section-quizzes/12 ring-section-quizzes/20",
    rule: "bg-section-quizzes",
  },
  presets: {
    key: "presets",
    label: "Preset",
    href: "/dashboard/presets",
    icon: Sparkles,
    text: "text-section-presets",
    tile: "bg-section-presets/12 ring-section-presets/20",
    rule: "bg-section-presets",
  },
  assessments: {
    key: "assessments",
    label: "Test inviati",
    href: "/dashboard/assessments",
    icon: ClipboardCheck,
    text: "text-section-assessments",
    tile: "bg-section-assessments/12 ring-section-assessments/20",
    rule: "bg-section-assessments",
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
    href: "/dashboard/settings/mcp",
    icon: PlugZap,
    text: "text-section-settings",
    tile: "bg-section-settings/12 ring-section-settings/20",
    rule: "bg-section-settings",
  },
  // The admin area shares the settings hue: it is configuration and lists
  users: {
    key: "users",
    label: "Utenti",
    href: "/admin/users",
    icon: UserCog,
    text: "text-section-settings",
    tile: "bg-section-settings/12 ring-section-settings/20",
    rule: "bg-section-settings",
  },
  adminHome: {
    key: "adminHome",
    label: "Area admin",
    href: "/admin",
    icon: ShieldCheck,
    text: "text-section-settings",
    tile: "bg-section-settings/12 ring-section-settings/20",
    rule: "bg-section-settings",
  },
  adminPositions: {
    key: "adminPositions",
    label: "Posizioni",
    href: "/admin/positions",
    icon: Briefcase,
    text: "text-section-settings",
    tile: "bg-section-settings/12 ring-section-settings/20",
    rule: "bg-section-settings",
  },
  adminPathTemplates: {
    key: "adminPathTemplates",
    label: "Modelli di percorso",
    href: "/admin/path-templates",
    icon: Route,
    text: "text-section-settings",
    tile: "bg-section-settings/12 ring-section-settings/20",
    rule: "bg-section-settings",
  },
  adminCandidates: {
    key: "adminCandidates",
    label: "Candidati",
    href: "/admin/candidates",
    icon: Users,
    text: "text-section-settings",
    tile: "bg-section-settings/12 ring-section-settings/20",
    rule: "bg-section-settings",
  },
  adminApplications: {
    key: "adminApplications",
    label: "Candidature",
    href: "/admin/applications",
    icon: SquareKanban,
    text: "text-section-settings",
    tile: "bg-section-settings/12 ring-section-settings/20",
    rule: "bg-section-settings",
  },
  adminSessions: {
    key: "adminSessions",
    label: "Sessioni",
    href: "/admin/sessions",
    icon: CalendarClock,
    text: "text-section-settings",
    tile: "bg-section-settings/12 ring-section-settings/20",
    rule: "bg-section-settings",
  },
  adminFeedbacks: {
    key: "adminFeedbacks",
    label: "Riscontri",
    href: "/admin/feedbacks",
    icon: MessageSquareText,
    text: "text-section-settings",
    tile: "bg-section-settings/12 ring-section-settings/20",
    rule: "bg-section-settings",
  },
  adminDecisions: {
    key: "adminDecisions",
    label: "Decisioni",
    href: "/admin/decisions",
    icon: Gavel,
    text: "text-section-settings",
    tile: "bg-section-settings/12 ring-section-settings/20",
    rule: "bg-section-settings",
  },
  adminQuizzes: {
    key: "adminQuizzes",
    label: "Test",
    href: "/admin/quizzes",
    icon: FileQuestion,
    text: "text-section-settings",
    tile: "bg-section-settings/12 ring-section-settings/20",
    rule: "bg-section-settings",
  },
  adminQuestions: {
    key: "adminQuestions",
    label: "Domande",
    href: "/admin/questions",
    icon: ListChecks,
    text: "text-section-settings",
    tile: "bg-section-settings/12 ring-section-settings/20",
    rule: "bg-section-settings",
  },
  adminReasons: {
    key: "adminReasons",
    label: "Motivi",
    href: "/admin/reasons",
    icon: Tags,
    text: "text-section-settings",
    tile: "bg-section-settings/12 ring-section-settings/20",
    rule: "bg-section-settings",
  },
};

export type NavGroup = { label?: string; items: Section[] };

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
  ],
  interviewer: [
    {
      items: [SECTIONS.overview, SECTIONS.positions, SECTIONS.agenda],
    },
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
        SECTIONS.adminQuizzes,
        SECTIONS.adminQuestions,
        SECTIONS.adminReasons,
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
