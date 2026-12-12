"use client";

import { useAction } from "@/hooks/use-action";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { addCandidatesToPositionAction } from "@/lib/actions/applications";
import { triageHandoffMessage } from "@/lib/utils/triage-handoff";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "@/components/ui/toast";

/**
 * Associates a single candidate with an open position they haven't applied to
 * yet, starting the new application in Triage.
 */
export function AssignPositionDialog({
  candidateId,
  onAssigned,
  positions,
  doNotContact,
  doNotContactNote,
}: {
  candidateId: string;
  onAssigned?: () => void;
  positions: { id: string; title: string }[];
  doNotContact: boolean;
  doNotContactNote: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [positionId, setPositionId] = useState("");
  const { run, isPending } = useAction();

  if (positions.length === 0) return null;

  const items = positions.map((position) => ({
    value: position.id,
    label: position.title,
  }));

  const confirm = () => {
    if (!positionId) return;

    run(
      () =>
        addCandidatesToPositionAction({
          positionId,
          candidateIds: [candidateId],
        }),
      {
        onSuccess: (result) => {
          toast.success(
            result.created > 0
              ? "Candidatura creata in triage"
              : "Candidato già presente in questa posizione",
            { description: triageHandoffMessage(result.responsibles) },
          );
          setPositionId("");
          setOpen(false);
          if (onAssigned) onAssigned();
          else router.refresh();
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={<Button type="button" variant="outline" size="sm" />}
      >
        <Plus className="mr-1 size-4" />
        Associa a una posizione
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Associa a una posizione</DialogTitle>
          <DialogDescription>
            Crea una nuova candidatura in Triage per una posizione aperta.
          </DialogDescription>
        </DialogHeader>

        {doNotContact && (
          <p className="bg-warning/10 px-3 py-2 rounded-md text-warning text-sm">
            Non ricontattare
            {doNotContactNote ? `: ${doNotContactNote}` : "."}
          </p>
        )}

        <Select
          items={items}
          value={positionId}
          onValueChange={(value) => setPositionId(value ?? "")}
        >
          <SelectTrigger aria-label="Posizione" className="w-full">
            <SelectValue placeholder="Scegli una posizione aperta" />
          </SelectTrigger>
          <SelectContent>
            {items.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(false)}
            disabled={isPending}
          >
            Annulla
          </Button>
          <Button
            type="button"
            onClick={confirm}
            disabled={!positionId || isPending}
          >
            Associa
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
