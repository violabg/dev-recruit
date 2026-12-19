"use client";

import { routes } from "@/lib/routes";
import { useAction } from "@/hooks/use-action";
import { Button, buttonVariants } from "@/components/ui/button";
import { updatePositionStatusAction } from "@/lib/actions/positions";
import type { PositionStatus } from "@/lib/schemas";
import { Send } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

/** The single move offered from each status, with its success message */
const NEXT_STATUS: Record<
  PositionStatus,
  { target: PositionStatus; label: string; success: string }
> = {
  draft: { target: "open", label: "Pubblica", success: "Posizione pubblicata" },
  open: { target: "closed", label: "Chiudi posizione", success: "Posizione chiusa" },
  closed: { target: "open", label: "Riapri", success: "Posizione riaperta" },
};

/**
 * Publishes, closes or reopens a position from its header. All actions are
 * outline: the page keeps a single primary button for its next step.
 */
export function PositionStatusActions({
  positionId,
  status,
  hasPhases,
  allPhasesPrepared = false,
}: {
  positionId: string;
  status: PositionStatus;
  /** Opening needs at least one phase: without, the button leads to the path */
  hasPhases: boolean;
  /** Highlights Publish as primary when a draft has every phase ready */
  allPhasesPrepared?: boolean;
}) {
  const router = useRouter();
  const { run, isPending } = useAction();
  const next = NEXT_STATUS[status];

  const handleAction = async () => {
    await run(
      () =>
        updatePositionStatusAction({
          positionId,
          status: next.target,
        }),
      {
        success: next.success,
        onSuccess: () => router.refresh(),
      },
    );
  };

  if (next.target === "open" && !hasPhases) {
    return (
      <Link
        href={routes.position(positionId, "percorso")}
        title="Aggiungi almeno una fase al percorso per aprire la posizione"
        className={buttonVariants({ variant: "outline", size: "sm" })}
      >
        Aggiungi le fasi per {status === "draft" ? "pubblicare" : "riaprire"}
      </Link>
    );
  }

  return (
    <Button
      type="button"
      variant={status === "draft" && allPhasesPrepared ? "default" : "outline"}
      size="sm"
      data-demo-target={status === "draft" ? "publish-position" : undefined}
      data-agent-confirm={
        status === "open"
          ? "Chiudere la posizione? Non accetterà nuove candidature finché non verrà riaperta."
          : undefined
      }
      onClick={handleAction}
      loading={isPending}
    >
      {!isPending && status === "draft" && <Send className="mr-1 size-4" />}
      {next.label}
    </Button>
  );
}
