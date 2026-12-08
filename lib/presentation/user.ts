import type { ActorType } from "@/lib/prisma/client";

/**
 * The single presentation module for user actor, status and email
 * verification: labels and tint classes used by every users component.
 */

export const ACTOR_TYPE_LABEL: Record<ActorType, string> = {
  owner: "Responsabile",
  interviewer: "Intervistatore",
  admin: "Amministratore",
};

export const ACTOR_TYPE_OPTIONS: { value: ActorType; label: string }[] = [
  { value: "owner", label: ACTOR_TYPE_LABEL.owner },
  { value: "interviewer", label: ACTOR_TYPE_LABEL.interviewer },
  { value: "admin", label: ACTOR_TYPE_LABEL.admin },
];

export const ACTOR_BADGE_CLASS: Record<ActorType, string> = {
  owner: "bg-secondary/10 text-secondary-foreground",
  interviewer: "bg-muted text-muted-foreground",
  admin: "bg-primary/10 text-primary",
};

export type UserStatus = "active" | "banned";

export const USER_STATUS_PRESENTATION: Record<
  UserStatus,
  { label: string; className: string }
> = {
  active: { label: "Attivo", className: "bg-success/10 text-success" },
  banned: { label: "Bloccato", className: "bg-destructive/10 text-destructive" },
};

export function getUserStatusPresentation(banned: boolean): {
  label: string;
  className: string;
} {
  return USER_STATUS_PRESENTATION[banned ? "banned" : "active"];
}

export const EMAIL_VERIFIED_PRESENTATION: Record<
  "verified" | "unverified",
  { label: string; className: string }
> = {
  verified: { label: "Verificata", className: "bg-success/10 text-success" },
  unverified: { label: "Da verificare", className: "bg-warning/10 text-warning" },
};

export function getEmailVerifiedPresentation(emailVerified: boolean): {
  label: string;
  className: string;
} {
  return EMAIL_VERIFIED_PRESENTATION[emailVerified ? "verified" : "unverified"];
}
