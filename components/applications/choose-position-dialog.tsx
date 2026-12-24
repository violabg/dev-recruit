"use client";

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
import { toast } from "@/components/ui/toast";
import { useAction } from "@/hooks/use-action";
import type { ActionResult } from "@/lib/utils/action-result";
import { triageHandoffMessage } from "@/lib/utils/triage-handoff";
import { useState, type ReactNode } from "react";

/** What a person's dialog knows of them and of where they can apply */
export type PositionChoice = {
  positions: { id: string; title: string }[];
  doNotContact: boolean;
  doNotContactNote: string | null;
};

/**
 * Chooses the position a person gets a new triage application for. The
 * success toast names who takes the triage over. Nothing shows without a
 * position to choose.
 */
export function ChoosePositionDialog<D extends { responsibles: string[] }>({
  trigger,
  title,
  description,
  placeholder,
  confirmLabel,
  positions,
  doNotContact,
  doNotContactNote,
  action,
  successTitle,
  onSuccess,
}: PositionChoice & {
  /** Content of the button that opens the dialog */
  trigger: ReactNode;
  title: string;
  description: string;
  placeholder: string;
  confirmLabel: string;
  action: (positionId: string) => Promise<ActionResult<D>>;
  successTitle: (result: D) => string;
  onSuccess?: (result: D) => void;
}) {
  const [open, setOpen] = useState(false);
  const [positionId, setPositionId] = useState("");
  const { run, isPending } = useAction();

  if (positions.length === 0) return null;

  const items = positions.map((position) => ({
    value: position.id,
    label: position.title,
  }));

  const confirm = () => {
    void run(() => action(positionId), {
      onSuccess: (result) => {
        toast.success(successTitle(result), {
          description: triageHandoffMessage(result.responsibles),
        });
        setPositionId("");
        setOpen(false);
        onSuccess?.(result);
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={<Button type="button" variant="outline" size="sm" />}
      >
        {trigger}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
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
            <SelectValue placeholder={placeholder} />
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
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
