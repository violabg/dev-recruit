import { APPLICATION_PHASE_STATUS_PRESENTATION } from "@/components/applications/application-phase-presentation";
import { DECISION_OUTCOME_LABEL } from "@/components/applications/decision/decision-presentation";
import { buttonVariants } from "@/components/ui/button";
import { getApplicationDetail } from "@/lib/data/applications";
import Link from "next/link";

type Props = {
  params: Promise<{ id: string }>;
};

/** Decisione stop body: the outcomes of the phases and the final decision. */
export async function DecisionStopBody({ params }: Props) {
  const { id } = await params;
  const detail = await getApplicationDetail(id);

  if (!detail) return null;

  const lastPhase = detail.phases[detail.phases.length - 1];
  const canDecide =
    detail.decision === null &&
    detail.futurePhases.length === 0 &&
    lastPhase?.status === "advanced";

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-1 text-sm">
        {detail.phases.map((phase) => (
          <li key={phase.applicationPhaseId} className="flex justify-between gap-2">
            <span>{phase.name}</span>
            <span className="text-muted-foreground">
              {APPLICATION_PHASE_STATUS_PRESENTATION[phase.status].label}
            </span>
          </li>
        ))}
      </ul>

      {detail.decision ? (
        <div className="flex flex-col gap-1 text-sm">
          <span className="font-display font-bold text-heading">
            {DECISION_OUTCOME_LABEL[detail.decision.outcome]}
          </span>
          {detail.decision.reason && (
            <span className="text-muted-foreground">
              Motivo: {detail.decision.reason}
            </span>
          )}
          {detail.decision.note && (
            <span className="whitespace-pre-wrap">{detail.decision.note}</span>
          )}
          {detail.decision.outcome === "hired" && (
            <span className="text-muted-foreground">
              RAL {detail.decision.salary ?? "—"} € ·{" "}
              {detail.decision.contractType ?? "—"}
            </span>
          )}
          {detail.decision.outcome === "engaged" && (
            <span className="text-muted-foreground">
              Tariffa {detail.decision.dailyRate ?? "—"} € ·{" "}
              {detail.decision.durationMonths ?? "—"} mesi
            </span>
          )}
        </div>
      ) : canDecide ? (
        <Link
          href={`/dashboard/applications/${id}/decision` as never}
          className={buttonVariants()}
        >
          Decisione finale
        </Link>
      ) : (
        <p className="text-muted-foreground text-sm">
          Si sblocca con Avanti sull&apos;ultima fase.
        </p>
      )}
    </div>
  );
}
