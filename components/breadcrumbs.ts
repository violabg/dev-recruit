import type { Route } from "next";
import { routes } from "@/lib/routes";
import { SECTIONS } from "@/components/dashboard/sections";
import type { Crumb } from "@/components/page-header";

/**
 * Trails of real names for the inner pages, built from the data the page
 * already loads. Pure and server-safe: the last step is the current page and
 * never carries an href. An id is never a label.
 */

/** Drops the href of the last step: the current page is not a link. */
function lastStepIsCurrent(trail: Crumb[]): Crumb[] {
  if (trail.length === 0) return trail;
  const last = trail[trail.length - 1];
  return [...trail.slice(0, -1), { label: last.label }];
}

/**
 * Posizioni → position. The position is the current page when there is no
 * tail, so it is not linked.
 */
export function positionTrail(
  position: { id: string; title: string },
  ...tail: Crumb[]
): Crumb[] {
  return lastStepIsCurrent([
    { label: SECTIONS.positions.label, href: SECTIONS.positions.href },
    {
      label: position.title,
      href: tail.length ? routes.position(position.id) : undefined,
    },
    ...tail,
  ]);
}

/**
 * The position trail, then the candidate. The candidate is the current page
 * when there is no tail.
 */
export function applicationTrail(
  app: {
    id: string;
    candidateName: string;
    position: { id: string; title: string };
  },
  ...tail: Crumb[]
): Crumb[] {
  return positionTrail(app.position, {
    label: app.candidateName,
    href: tail.length ? routes.application(app.id) : undefined,
  }, ...tail);
}

/**
 * The position trail, then the phase and the current session page. A session
 * has no application crumb: the interviewer reaches it from the phase. The
 * phase crumb opens the preparation of the phase.
 */
export function sessionTrail(session: {
  sessionId: string;
  positionId: string;
  positionTitle: string;
  positionPhaseId: string;
  phaseName: string;
}): Crumb[] {
  return lastStepIsCurrent([
    { label: SECTIONS.positions.label, href: SECTIONS.positions.href },
    {
      label: session.positionTitle,
      href: routes.position(session.positionId),
    },
    {
      label: session.phaseName,
      href: routes.positionPhase(session.positionId, session.positionPhaseId),
    },
    { label: "Sessione" },
  ]);
}

/** The application trail, then the final decision of the application. */
export function decisionTrail(app: {
  id: string;
  candidateName: string;
  position: { id: string; title: string };
}): Crumb[] {
  return applicationTrail(app, { label: "Decisione" });
}

/** A section root trail, for the inner pages of that section. */
export function sectionTrail(
  section: { label: string; href: Route },
  ...tail: Crumb[]
): Crumb[] {
  return lastStepIsCurrent([{ label: section.label, href: section.href }, ...tail]);
}
