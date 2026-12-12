"use client";

import { routes } from "@/lib/routes";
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
import { addApplicationToPositionAction } from "@/lib/actions/applications";
import { triageHandoffMessage } from "@/lib/utils/triage-handoff";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { toast } from "@/components/ui/toast";

/** "Aggiungi a un'altra posizione": a new triage application, nothing copied. */
export function AddToPositionDialog({
  applicationId,
  positions,
  doNotContact,
  doNotContactNote,
  trigger,
}: {
  applicationId: string;
  positions: { id: string; title: string }[];
  doNotContact: boolean;
  doNotContactNote: string | null;
  trigger: ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [positionId, setPositionId] = useState("");
  const { run, isPending } = useAction();

  const items = positions.map((position) => ({
    value: position.id,
    label: position.title,
  }));

  const confirm = () => {
    if (!positionId) return;

    run(() => addApplicationToPositionAction({ applicationId, positionId }), {
      onSuccess: (result) => {
        toast.success("Candidatura creata in triage", {
          description: triageHandoffMessage(result.responsibles),
        });
        setOpen(false);
        router.push(routes.application(result.applicationId));
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger as React.ReactElement} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Aggiungi a un&apos;altra posizione</DialogTitle>
          <DialogDescription>
            La nuova candidatura parte da Triage. La candidatura attuale resta
            com&apos;è.
          </DialogDescription>
        </DialogHeader>

        {doNotContact && (
          <p className="bg-warning/10 px-3 py-2 rounded-md text-warning text-sm">
            Non ricontattare
            {doNotContactNote ? `: ${doNotContactNote}` : "."}
          </p>
        )}

        {positions.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            Nessuna posizione disponibile.
          </p>
        ) : (
          <Select
            items={items}
            value={positionId}
            onValueChange={(value) => setPositionId(value ?? "")}
          >
            <SelectTrigger aria-label="Posizione">
              <SelectValue placeholder="Scegli una posizione" />
            </SelectTrigger>
            <SelectContent>
              {items.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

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
            Aggiungi
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
