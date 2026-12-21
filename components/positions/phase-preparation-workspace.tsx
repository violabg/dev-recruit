"use client";

import { useState } from "react";
import {
  PhaseExerciseSection,
  type PhaseExerciseSectionProps,
} from "./phase-exercise-section";
import { PhasePreparationForm } from "./phase-preparation-form";
import type { PhasePreparationRow } from "@/lib/data/phase-preparations";
import type { UserOption } from "@/lib/data/users";
import type { Route } from "next";

type PhasePreparationWorkspaceProps = {
  positionPhaseId: string;
  version: number;
  items: PhasePreparationRow["items"];
  interviewerIds: string[];
  users: UserOption[];
  canEditInterviewers?: boolean;
  nextStep?: { href: Route; label: string };
  exerciseSectionProps: Omit<PhaseExerciseSectionProps, "hasUnsavedPreparation">;
};

/**
 * Coordinates the interview preparation form (sections 1–3) with the
 * independent practical exercise card below so unsaved edits are surfaced.
 */
export function PhasePreparationWorkspace({
  positionPhaseId,
  version,
  items,
  interviewerIds,
  users,
  canEditInterviewers = true,
  nextStep,
  exerciseSectionProps,
}: PhasePreparationWorkspaceProps) {
  const [hasUnsavedPreparation, setHasUnsavedPreparation] = useState(false);

  return (
    <div className="flex flex-col flex-[999_1_36rem] gap-4 min-w-0">
      <PhasePreparationForm
        positionPhaseId={positionPhaseId}
        version={version}
        items={items}
        interviewerIds={interviewerIds}
        users={users}
        canEditInterviewers={canEditInterviewers}
        nextStep={nextStep}
        onDirtyChange={setHasUnsavedPreparation}
      />

      <PhaseExerciseSection
        {...exerciseSectionProps}
        hasUnsavedPreparation={hasUnsavedPreparation}
      />
    </div>
  );
}
