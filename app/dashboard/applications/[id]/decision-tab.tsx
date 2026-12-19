import { connection } from "next/server";
import { routes } from "@/lib/routes";
import { APPLICATION_PHASE_STATUS_PRESENTATION } from "@/lib/presentation/application-phase";
import { DECISION_OUTCOME_LABEL } from "@/lib/presentation/decision";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth-server";
import { getApplicationFor } from "@/lib/data/applications";
import { viewerOf } from "@/lib/services/visibility";
import { canRecordFinalDecision } from "@/lib/utils/application-story";
import Link from "next/link";

type Props = {
  params: Promise<{ id: string }>;
  /** The responsible, or null when the viewer is the responsible */
  ownerName: string | null;
};

/** Decisione stop body: the outcomes of the phases and the final decision. */
export async function DecisionStopBody({ params, ownerName }: Props) {
  const { id } = await params;
  // The session is a request value: never read it while prerendering
  await connection();
  const detail = await getApplicationFor(id, viewerOf(await getCurrentUser()));

  if (!detail || detail.access === "interviewer") return null;

  const canDecide = canRecordFinalDecision(detail);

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
      ) : canDecide && ownerName ? (
        <p className="text-muted-foreground text-sm">
          La decisione finale la registra {ownerName}, responsabile della
          posizione.
        </p>
      ) : canDecide ? (
        <Link
          href={routes.applicationDecision(id)}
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
