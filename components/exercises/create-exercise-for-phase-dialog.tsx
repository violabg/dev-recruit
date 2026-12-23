"use client";

import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { phaseTypeHint } from "@/lib/presentation/phase";
import { getPositionStatusPresentation } from "@/lib/presentation/position-status";
import type { PhaseType, PositionStatus } from "@/lib/prisma/client";
import { routes } from "@/lib/routes";
import { ArrowRight, Plus } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState } from "react";

export type PhaseExerciseTarget = {
  id: string;
  name: string;
  type: PhaseType;
  positionId: string;
  positionTitle: string;
  positionStatus: PositionStatus;
};

/**
 * Lets a user starting from Libreria -> Esercizi pick an active position and a
 * phase without an exercise, then jumps straight to that phase's exercise card.
 */
export function CreateExerciseForPhaseDialog({
  phases,
}: {
  phases: PhaseExerciseTarget[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const positionSelectId = useId();
  const phaseSelectId = useId();

  const positions = useMemo(() => {
    const map = new Map<
      string,
      { id: string; title: string; status: PositionStatus; phases: PhaseExerciseTarget[] }
    >();
    for (const phase of phases) {
      const existing = map.get(phase.positionId);
      if (existing) {
        existing.phases.push(phase);
      } else {
        map.set(phase.positionId, {
          id: phase.positionId,
          title: phase.positionTitle,
          status: phase.positionStatus,
          phases: [phase],
        });
      }
    }
    return Array.from(map.values());
  }, [phases]);

  const [selectedPositionId, setSelectedPositionId] = useState<string>(
    positions[0]?.id ?? "",
  );
  const activePosition =
    positions.find((pos) => pos.id === selectedPositionId) ?? positions[0];
  const [selectedPhaseId, setSelectedPhaseId] = useState<string>(
    activePosition?.phases[0]?.id ?? "",
  );

  const effectivePositionId = activePosition?.id ?? "";
  const effectivePhase =
    activePosition?.phases.find((phase) => phase.id === selectedPhaseId) ??
    activePosition?.phases[0];

  const handlePositionChange = (nextPositionId: string | null) => {
    if (!nextPositionId) return;
    setSelectedPositionId(nextPositionId);
    const nextPos = positions.find((pos) => pos.id === nextPositionId);
    setSelectedPhaseId(nextPos?.phases[0]?.id ?? "");
  };

  const handleGo = () => {
    if (!effectivePositionId || !effectivePhase) return;
    setOpen(false);
    router.push(
      `${routes.positionPhase(effectivePositionId, effectivePhase.id)}#esercizio` as Route,
    );
  };

  const positionItems = useMemo(
    () =>
      positions.map((pos) => ({
        value: pos.id,
        label: `${pos.title} (${getPositionStatusPresentation(pos.status).label})`,
      })),
    [positions],
  );

  const phaseItems = useMemo(
    () =>
      (activePosition?.phases ?? []).map((phase) => ({
        value: phase.id,
        label: [phase.name, phaseTypeHint(phase)].filter(Boolean).join(" · "),
      })),
    [activePosition],
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button
            type="button"
            size="sm"
            data-demo-target="exercises-create-for-phase"
          />
        }
      >
        <Plus className="mr-1 size-4" />
        Crea esercizio per una fase
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Crea esercizio per una fase</DialogTitle>
          <DialogDescription>
            Ogni esercizio pratico appartiene a una fase di una posizione (al
            massimo uno per fase). Scegli la fase da configurare.
          </DialogDescription>
        </DialogHeader>

        {positions.length === 0 ? (
          <div className="flex flex-col gap-3 py-2 text-sm text-muted-foreground">
            <p>
              Tutte le fasi delle tue posizioni attive hanno già un esercizio
              collegato, oppure non ci sono ancora posizioni con fasi libere.
            </p>
            <div>
              <Link
                href={routes.positions()}
                onClick={() => setOpen(false)}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Vai alle posizioni
                <ArrowRight className="ml-1 size-4" />
              </Link>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4 py-2">
            <div className="flex flex-col gap-1.5">
              <Label id={positionSelectId}>Posizione</Label>
              <Select
                items={positionItems}
                value={effectivePositionId}
                onValueChange={handlePositionChange}
              >
                <SelectTrigger
                  className="w-full"
                  aria-labelledby={positionSelectId}
                >
                  <SelectValue placeholder="Scegli una posizione..." />
                </SelectTrigger>
                <SelectContent>
                  {positionItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label id={phaseSelectId}>Fase senza esercizio</Label>
              <Select
                items={phaseItems}
                value={effectivePhase?.id ?? ""}
                onValueChange={(value) => {
                  if (value) setSelectedPhaseId(value);
                }}
              >
                <SelectTrigger
                  className="w-full"
                  aria-labelledby={phaseSelectId}
                >
                  <SelectValue placeholder="Scegli una fase..." />
                </SelectTrigger>
                <SelectContent>
                  {phaseItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(false)}
          >
            Chiudi
          </Button>
          {positions.length > 0 && (
            <Button
              type="button"
              disabled={!effectivePositionId || !effectivePhase}
              onClick={handleGo}
            >
              Apri sezione esercizio
              <ArrowRight className="ml-1 size-4" />
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
