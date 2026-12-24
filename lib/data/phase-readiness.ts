import { db } from "@/lib/db";

/** The counts `isPhasePrepared` reads: every read that shows "da preparare" includes them. */
export const preparationReadiness = db.orm.public.PhasePreparation.fragment(
  (preparation) =>
    preparation
      .select("id")
      .include("items", (item) => item.where({ kind: "checklist" }).count())
      .include("interviewers", (interviewer) => interviewer.count()),
);
