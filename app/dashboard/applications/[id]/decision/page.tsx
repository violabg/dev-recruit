import { PracticalInfoSummary, SubmittedFeedbacks } from "@/components/sessions/submitted-feedbacks";
import { fullName } from "@/lib/presentation/person";
import { formatLongDate } from "@/lib/utils/dates";
import { APPLICATION_PHASE_STATUS_PRESENTATION } from "@/lib/presentation/application-phase";
import { DECISION_OUTCOME_LABEL } from "@/lib/presentation/decision";
import { AddToPositionDialog } from "@/components/applications/add-to-position-dialog";
import { FinalDecisionForm } from "@/components/applications/final-decision-form";
import PageHeader from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth-server";
import {
  getCandidateApplicationPositionIds,
  getFinalDecisionPage,
} from "@/lib/data/applications";
import { getOpenPositionsForSelect } from "@/lib/data/positions";
import { getPositionFieldOptions } from "@/lib/data/reference-data";
import { getActiveReasons } from "@/lib/data/reasons";
import { routes } from "@/lib/routes";
import { applicationTrail } from "@/components/breadcrumbs";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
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
  await connection();
  const [detail, reasons, fieldOptions, user] = await Promise.all([
    getFinalDecisionPage(id),
    getActiveReasons(),
    getPositionFieldOptions(),
    getCurrentUser(),
  ]);

  if (!detail) notFound();

  const candidateName = fullName(detail.candidate);

  // Independence view rule: an interviewer never sees phase outcomes or the final decision
  if (user?.actor === "interviewer") {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Decisione"
          description={`${candidateName} · ${detail.position.title}`}
          breadcrumbs={[
            { label: "Posizioni", href: routes.positions() },
            {
              label: detail.position.title,
              href: routes.position(detail.position.id, "percorso"),
            },
            { label: "Decisione" },
          ]}
        />
        <p className="text-muted-foreground text-sm">
          La decisione finale è visibile solo al responsabile della posizione.
        </p>
        <div>
          <Link
            href={routes.home()}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Le mie azioni
          </Link>
        </div>
      </div>
    );
  }

  const isOwner = user?.id === detail.position.ownerId;
  const availablePositions =
    detail.decision?.outcome === "rejected"
      ? await (async () => {
          const [openPositions, appliedPositionIds] = await Promise.all([
            getOpenPositionsForSelect(),
            getCandidateApplicationPositionIds(detail.candidate.id),
          ]);
          const applied = new Set(appliedPositionIds);
          return openPositions.filter((position) => !applied.has(position.id));
        })()
      : [];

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
                className="flex flex-col gap-2 border-b pb-3 last:border-0"
              >
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="font-medium">{phase.name}</span>
                <span className="text-muted-foreground">
                  {APPLICATION_PHASE_STATUS_PRESENTATION[phase.status].label}
                  {phase.reason ? ` · ${phase.reason}` : ""}
                </span>
                </div>
                {isOwner && phase.sessions.map((session) =>
                  session.feedbacks.length > 0 && (
                    <details key={session.id}>
                      <summary className="cursor-pointer text-primary-ink mb-2">
                        Riscontri inviati ({session.feedbacks.length}) · {formatLongDate(session.scheduledAt)}
                      </summary>
                      <SubmittedFeedbacks
                        feedbacks={session.feedbacks}
                        engagementType={detail.position.engagementType}
                      />
                    </details>
                  ),
                )}
              </li>
            ))}
          </ul>
          {isOwner && detail.practicalInfo && (
            <div className="mt-4 border-t pt-4">
              <PracticalInfoSummary info={detail.practicalInfo} engagementType={detail.position.engagementType} />
              <p className="text-muted-foreground text-xs mt-1">
                Dati della candidatura. Le condizioni dell’offerta si registrano separatamente.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {detail.decision ? (
        <Card>
          <CardHeader>
            <CardTitle>Decisione registrata</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            <div className="flex flex-col gap-1">
              <span className="font-display font-bold text-heading text-xl">
                {DECISION_OUTCOME_LABEL[detail.decision.outcome]}
              </span>
              <span className="text-muted-foreground">
                {[detail.decision.decidedByName, detail.decision.decidedAt
                  ? formatLongDate(detail.decision.decidedAt)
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
            </div>

            {(detail.decision.outcome === "hired" ||
              detail.decision.outcome === "engaged") &&
              detail.position.status === "open" && (
                <p className="rounded-md bg-muted/60 px-3 py-2 text-muted-foreground text-sm">
                  La posizione è ancora aperta: se la ricerca è conclusa puoi
                  chiuderla dalla pagina della posizione.
                </p>
              )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Link
                href={routes.application(id)}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Vai alla candidatura
              </Link>
              <Link
                href={routes.position(detail.position.id)}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Vai alla posizione
              </Link>
              {detail.decision.outcome === "rejected" &&
                availablePositions.length > 0 && (
                  <AddToPositionDialog
                    applicationId={detail.id}
                    positions={availablePositions}
                    doNotContact={detail.candidate.doNotContact}
                    doNotContactNote={detail.candidate.doNotContactNote}
                    trigger={
                      <span
                        className={buttonVariants({
                          variant: "outline",
                          size: "sm",
                        })}
                      >
                        Aggiungi a un&apos;altra posizione
                      </span>
                    }
                  />
                )}
            </div>
          </CardContent>
        </Card>
      ) : detail.canDecide && !isOwner ? (
        <p className="text-muted-foreground text-sm">
          La decisione finale la registra {detail.position.ownerName},
          responsabile della posizione.
        </p>
      ) : detail.canDecide ? (
        <Card>
          <CardHeader>
            <CardTitle>Registra la decisione</CardTitle>
          </CardHeader>
          <CardContent>
            <FinalDecisionForm
              candidateName={candidateName}
              positionTitle={detail.position.title}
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
