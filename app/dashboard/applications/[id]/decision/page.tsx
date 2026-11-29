import { APPLICATION_PHASE_STATUS_PRESENTATION } from "@/components/applications/application-phase-presentation";
import { DECISION_OUTCOME_LABEL } from "@/components/applications/decision/decision-presentation";
import { FinalDecisionForm } from "@/components/applications/final-decision-form";
import PageHeader from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getFinalDecisionPage } from "@/lib/data/applications";
import { getPositionFieldOptions } from "@/lib/data/reference-data";
import { getActiveReasons } from "@/lib/data/reasons";
import { applicationTrail } from "@/lib/utils/breadcrumbs";
import { format } from "date-fns";
import { it } from "date-fns/locale";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DecisionPageSkeleton } from "./fallbacks";

type DecisionParams = Promise<{ id: string }>;

export async function generateStaticParams() {
  // Cache Components requires at least one result from generateStaticParams
  return [{ id: "placeholder" }];
}

/**
 * Final decision page: the outcomes of every phase and the decision form. The
 * path is read inside Suspense so the navigation stays instant.
 */
export default function DecisionPage({ params }: { params: DecisionParams }) {
  return (
    <Suspense fallback={<DecisionPageSkeleton />}>
      <DecisionContent params={params} />
    </Suspense>
  );
}

async function DecisionContent({ params }: { params: DecisionParams }) {
  const { id } = await params;
  const [detail, reasons, fieldOptions] = await Promise.all([
    getFinalDecisionPage(id),
    getActiveReasons(),
    getPositionFieldOptions(),
  ]);

  if (!detail) notFound();

  const candidateName = `${detail.candidate.firstName} ${detail.candidate.lastName}`.trim();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Decisione"
        description={`${candidateName} · ${detail.position.title}`}
        breadcrumbs={applicationTrail(
          { id, candidateName, position: detail.position },
          { label: "Decisione" },
        )}
      />

      <Card>
        <CardHeader>
          <CardTitle>Esito delle fasi</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col gap-2 text-sm">
            {detail.phases.map((phase) => (
              <li
                key={phase.applicationPhaseId}
                className="flex flex-wrap justify-between gap-2"
              >
                <span className="font-medium">{phase.name}</span>
                <span className="text-muted-foreground">
                  {APPLICATION_PHASE_STATUS_PRESENTATION[phase.status].label}
                  {phase.reason ? ` · ${phase.reason}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {detail.decision ? (
        <Card>
          <CardHeader>
            <CardTitle>Decisione registrata</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-1 text-sm">
            <span className="font-display font-bold text-heading text-xl">
              {DECISION_OUTCOME_LABEL[detail.decision.outcome]}
            </span>
            <span className="text-muted-foreground">
              {[detail.decision.decidedByName, detail.decision.decidedAt
                ? format(detail.decision.decidedAt, "d MMMM yyyy", { locale: it })
                : null]
                .filter(Boolean)
                .join(" · ")}
            </span>
            {detail.decision.reason && (
              <span>Motivo: {detail.decision.reason}</span>
            )}
            {detail.decision.note && (
              <p className="whitespace-pre-wrap">{detail.decision.note}</p>
            )}
            {detail.decision.outcome === "hired" && (
              <span>
                RAL {detail.decision.salary ?? "—"} € ·{" "}
                {detail.decision.contractType ?? "—"}
              </span>
            )}
            {detail.decision.outcome === "engaged" && (
              <span>
                Tariffa {detail.decision.dailyRate ?? "—"} € ·{" "}
                {detail.decision.durationMonths ?? "—"} mesi
              </span>
            )}
          </CardContent>
        </Card>
      ) : detail.canDecide ? (
        <Card>
          <CardHeader>
            <CardTitle>Registra la decisione</CardTitle>
          </CardHeader>
          <CardContent>
            <FinalDecisionForm
              applicationId={id}
              engagementType={detail.position.engagementType}
              contractTypes={fieldOptions.contractTypes}
              reasons={reasons}
            />
          </CardContent>
        </Card>
      ) : (
        <p className="text-muted-foreground text-sm">
          La decisione si registra dopo l&apos;ultima fase.
        </p>
      )}
    </div>
  );
}
