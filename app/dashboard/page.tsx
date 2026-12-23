import { routes } from "@/lib/routes";
import { ActionCenter, ActionSummary } from "@/components/dashboard/action-center";
import { ActionCenterSkeleton } from "@/components/dashboard/action-center-skeleton";
import PageHeader from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { requireViewer } from "@/lib/auth-server";
import {
  getMyActionCenter,
  getMyCorrectionNotices,
  getMyFollowUps,
} from "@/lib/data/my-actions";
import { CalendarDays, Plus } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

/**
 * Home "Le mie azioni": the queues of the current actor. The shell is static;
 * the actor is read in the child, inside Suspense.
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
  const user = await requireViewer();
  const [{ data: queues, actor }, followUps, notices] = await Promise.all([
    getMyActionCenter(user),
    getMyFollowUps(user),
    getMyCorrectionNotices(user.id),
  ]);
  const data = { ...queues, ...followUps };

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
