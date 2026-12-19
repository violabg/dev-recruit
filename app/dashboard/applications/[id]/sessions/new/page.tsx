import { requireViewer } from "@/lib/auth-server";
import { routes } from "@/lib/routes";
import PageHeader from "@/components/page-header";
import { ScheduleSessionForm } from "@/components/sessions/schedule-session-form";
import { buttonVariants } from "@/components/ui/button";
import { getSchedulingData } from "@/lib/data/sessions";
import { applicationTrail } from "@/components/breadcrumbs";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { NewSessionSkeleton } from "./fallbacks";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ phase?: string }>;
};

/**
 * Scheduling page of one application phase. No email is sent. The promises are
 * read inside Suspense: the band and the form only depend on the phase.
 */
export default function NewSessionPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<NewSessionSkeleton />}>
      <NewSessionContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function NewSessionContent({ params, searchParams }: Props) {
  await requireViewer();
  const [{ id }, { phase }] = await Promise.all([params, searchParams]);

  if (!phase) notFound();

  const data = await getSchedulingData(phase);
  if (!data || data.applicationId !== id) notFound();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Pianifica sessione"
        description={`${data.candidateName} · ${data.phaseName}`}
        breadcrumbs={applicationTrail(
          {
            id: data.applicationId,
            candidateName: data.candidateName,
            position: { id: data.positionId, title: data.positionTitle },
          },
          { label: data.phaseName },
          { label: "Pianifica sessione" },
        )}
      />

      {data.hasActiveSession && data.activeSessionId ? (
        <p className="text-sm">
          La fase ha già una sessione attiva.{" "}
          <Link
            href={routes.session(data.activeSessionId)}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Apri la sessione
          </Link>
        </p>
      ) : (
        <ScheduleSessionForm data={data} />
      )}
    </div>
  );
}
