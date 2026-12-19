import type { CurrentUser } from "@/lib/auth-server";
import type { AssistantPlan } from "@/lib/schemas/assistant-plan";

export const INTERVIEWER_ALLOWED_PLAN_ACTIONS: ReadonlySet<string> = new Set([
  "prepare_phase",
  "save_session_questions",
  "create_preset",
  "create_reference_data",
]);

/**
 * Validates role boundaries and cross-step invariants of a proposed assistant
 * workflow plan before it is presented to the user for confirmation.
 */
export function validatePlanForUser(
  user: Pick<CurrentUser, "actor">,
  plan: AssistantPlan,
): string | null {
  if (user.actor === "interviewer") {
    const disallowed = plan.steps.find(
      (step) => !INTERVIEWER_ALLOWED_PLAN_ACTIONS.has(step.action),
    );
    if (disallowed) {
      return "Come Intervistatore puoi proporre solo preparazione fase, domande personalizzate della sessione, nuovi preset o nuovi dati di riferimento.";
    }
  }

  const createdPositionStepIds = new Set<string>();
  const publishedPositionRefs = new Set<string>();

  for (const step of plan.steps) {
    if (step.action === "create_position") {
      createdPositionStepIds.add(step.id);
    } else if (step.action === "publish_position") {
      publishedPositionRefs.add(step.params.positionId);
    } else if (step.action === "add_candidates_to_position") {
      const ref = step.params.positionId;
      const match = /^\$step:([^.]+)\.positionId$/.exec(ref);
      if (
        match &&
        createdPositionStepIds.has(match[1]) &&
        !publishedPositionRefs.has(ref)
      ) {
        return `Prima di associare candidati alla posizione creata nel passaggio "${match[1]}", aggiungi un passaggio publish_position per renderla aperta.`;
      }
    } else if (step.action === "create_candidate") {
      for (const ref of step.params.positionIds) {
        const match = /^\$step:([^.]+)\.positionId$/.exec(ref);
        if (
          match &&
          createdPositionStepIds.has(match[1]) &&
          !publishedPositionRefs.has(ref)
        ) {
          return `Prima di associare un nuovo candidato alla posizione creata nel passaggio "${match[1]}", aggiungi un passaggio publish_position per renderla aperta.`;
        }
      }
    }
  }

  return null;
}
