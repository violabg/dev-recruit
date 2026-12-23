import {
  DECISION_OUTCOME_VALUES,
  type DecisionOutcomeValue,
} from "@/lib/schemas";

/**
 * Italian labels of the decision UI, in one place.
 */

export const DECISION_OUTCOME_LABEL: Record<DecisionOutcomeValue, string> = {
  hired: "Assunzione",
  engaged: "Ingaggio",
  rejected: "Non prosegue",
};

export const DECISION_OUTCOME_OPTIONS: {
  value: DecisionOutcomeValue;
  label: string;
}[] = DECISION_OUTCOME_VALUES.map((value) => ({
  value,
  label: DECISION_OUTCOME_LABEL[value],
}));
