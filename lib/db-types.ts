/** The types of the database rows, as `prisma/contract.prisma` declares them. Types only: safe in client components. */

import type { Scalars } from "@prisma/orm-postgres/components/runtime";
import type { Models } from "./prisma/contract";

export type { Models };

export type Position = Scalars<Models.public_Position>;
export type Candidate = Scalars<Models.public_Candidate>;
export type Preset = Scalars<Models.public_Preset>;

export type ActorType = Models.public_User["actor"];
export type PositionStatus = Models.public_Position["status"];
export type EngagementType = Models.public_Position["engagementType"];
export type ApplicationStage = Models.public_Application["stage"];
export type ApplicationPhaseStatus = Models.public_ApplicationPhase["status"];
export type PhaseType = Models.public_PositionPhase["type"];
export type SessionStatus = Models.public_PhaseSession["status"];
export type QuestionType = Models.public_Question["type"];

/** What a Json column holds */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };

/** Where an external engagement takes place, in the practical information of an application */
export type WorkMode = "onsite" | "hybrid" | "remote";
