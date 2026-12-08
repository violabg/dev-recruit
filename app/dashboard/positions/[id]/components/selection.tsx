import { routes } from "@/lib/routes";
import { ApplicationBoard } from "@/components/applications/application-board";
import { AssociateCandidatesDialog } from "@/components/positions/associate-candidates-dialog";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth-server";
import {
  getActionCenterForUser,
  getApplicationsByPosition,
  waitingApplicationIds,
} from "@/lib/data/applications";
import { getCandidatePickerOptions } from "@/lib/data/candidates";
import { getPositionById, getPositionItemsForSelect } from "@/lib/data/positions";
import { getPositionPhases } from "@/lib/data/position-phases";
import { cn } from "cn";
import { ExternalLink, Plus, Users } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";

type Props = {
  params: Promise<{ id: string }>;
};

/**
 * Tab Candidati: the board of the position, one column per step of its path.
 * The candidates of the pool are added in triage; the public form is linked
 * only for an open position.
 */
export default async function Selection({ params }: Props) {
  const { id } = await params;

  await connection();
  const user = await getCurrentUser();
  const waitingIds = user
    ? waitingApplicationIds(
        await getActionCenterForUser(
          { id: user.id, actor: user.actor },
          { now: new Date() },
        ),
      )
    : new Set<string>();

  const [applications, phases, position, positionItems] = await Promise.all([
    getApplicationsByPosition(id),
    getPositionPhases(id),
    getPositionById(id),
    getPositionItemsForSelect(),
  ]);

  const isOpen = position?.status === "open";
  const candidatesPromise = getCandidatePickerOptions().catch(() => []);
  const newCandidateHref = routes.newCandidate(id);

  return (
    <>
      <div className="flex flex-wrap justify-between gap-2">
        <h2 className="font-display font-bold text-heading text-xl tracking-[-0.02em]">
          Candidati
        </h2>
        <div className="flex flex-wrap gap-2">
          {isOpen && (
            <Link
              href={newCandidateHref}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              <Plus className="mr-1 size-4" />
              Aggiungi candidato
            </Link>
          )}
          <AssociateCandidatesDialog
            positionId={id}
            candidatesPromise={candidatesPromise}
            positionItems={positionItems}
            disabled={!isOpen}
          />
          {isOpen && (
            <Link
              href={routes.publicPosition(id)}
              target="_blank"
              rel="noreferrer"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              <ExternalLink className="mr-1 size-4" />
              Modulo pubblico
            </Link>
          )}
        </div>
      </div>

      <ApplicationBoard
        positionId={id}
        applications={applications}
        phases={phases}
        waitingIds={waitingIds}
        viewerId={user?.id ?? ""}
        positionStatus={position?.status}
      />
    </>
  );
}
