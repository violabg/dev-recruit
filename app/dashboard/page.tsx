import { routes } from "@/lib/routes";
import { ActionCenter, ActionSummary } from "@/components/dashboard/action-center";
import { ActionCenterSkeleton } from "@/components/dashboard/action-center-skeleton";
import PageHeader from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth-server";
import { getActionCenterForUser } from "@/lib/data/applications";
import { getCorrectionNotices } from "@/lib/data/history";
import { CalendarDays, Plus } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

/**
 * Home "Le mie azioni": the queues of the current actor. The shell is static;
 * the request values (the actor and the clock) are read in the child, inside
 * Suspense.
 */
export default function DashboardPage() {
  return (
    <div className="flex flex-col">
      <Suspense fallback={<ActionCenterSkeleton />}>
        <DashboardQueues />
      </Suspense>
    </div>
  );
}

async function DashboardQueues() {
  await connection();

  const user = await getCurrentUser();
  if (!user) return null;

  const [{ data, actor }, notices] = await Promise.all([
    getActionCenterForUser(
      { id: user.id, actor: user.actor },
      { now: new Date() },
    ),
    getCorrectionNotices(user.id),
  ]);

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Le mie azioni"
        description={
          actor === "interviewer"
            ? "Le fasi da preparare, i riscontri da inviare e i tuoi colloqui pianificati."
            : "Le attività sulle tue posizioni, nell'ordine della selezione."
        }
        actionBtns={
          actor !== "interviewer" ? (
            <Link
              href={routes.newPosition()}
              className={buttonVariants({ variant: "outline" })}
            >
              <Plus className="mr-1 size-4" />
              Nuova posizione
            </Link>
          ) : (
            <Link
              href={routes.agenda()}
              className={buttonVariants({ variant: "outline" })}
            >
              <CalendarDays className="mr-1 size-4" />
              Agenda
            </Link>
          )
        }
      >
        <ActionSummary data={data} actor={actor} />
      </PageHeader>

      <ActionCenter data={data} actor={actor} notices={notices} />
    </div>
  );
}
