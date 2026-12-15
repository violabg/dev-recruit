"use client";

import { NoteActions } from "@/components/notes/note-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { confirmDialog } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { PREPARATION_ITEM_ORIGIN_LABEL } from "@/lib/presentation/session";
import {
  isDuplicateQuestion,
  mergeProposal,
  type SessionQuestion,
} from "@/lib/utils/session-questions";
import { useState } from "react";

type Proposal = SessionQuestion & { picked: boolean };

/**
 * Preview of the AI proposal: every proposed question can be picked and
 * edited; one already among the session's questions is shown as such and not
 * picked. "Aggiungi" keeps the existing questions; "Sostituisci tutte" asks
 * for an explicit confirmation.
 */
export function QuestionProposalDialog({
  proposal,
  existing,
  onClose,
  onConfirm,
}: {
  proposal: SessionQuestion[] | null;
  existing: SessionQuestion[];
  onClose: () => void;
  onConfirm: (questions: SessionQuestion[]) => void;
}) {
  const [items, setItems] = useState<Proposal[]>([]);
  const [source, setSource] = useState<SessionQuestion[] | null>(null);
  if (proposal !== source) {
    setSource(proposal);
    setItems(
      (proposal ?? []).map((question) => ({
        ...question,
        picked: !isDuplicateQuestion(question.text, existing),
      })),
    );
  }

  const picked = items.filter((item) => item.picked);
  const update = (index: number, change: Partial<Proposal>) =>
    setItems((current) =>
      current.map((item, i) => (i === index ? { ...item, ...change } : item)),
    );
  const confirm = (mode: "add" | "replace") =>
    onConfirm(
      mergeProposal(
        existing,
        picked.map(({ picked: _picked, ...question }) => question),
        mode,
      ),
    );

  const replaceAll = async () => {
    const ok = await confirmDialog({
      title: "Sostituire tutte le domande?",
      description:
        "Le domande personalizzate attuali vengono tolte e restano solo quelle selezionate. Puoi ancora annullare senza salvare.",
      confirmLabel: "Sostituisci tutte",
      destructive: true,
    });
    if (ok) confirm("replace");
  };

  return (
    <Dialog open={proposal !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Proposta dal CV</DialogTitle>
          <DialogDescription>
            Scegli quali domande aggiungere e correggile prima di confermare.
            Le domande già presenti restano come sono.
          </DialogDescription>
        </DialogHeader>
        <ul className="flex max-h-[60vh] flex-col gap-3 overflow-y-auto">
          {items.map((item, index) => {
            const duplicate = isDuplicateQuestion(item.text, existing);
            return (
              <li key={index} className="flex items-start gap-3">
                <div className="pt-2">
                  <Checkbox
                    checked={item.picked}
                    onCheckedChange={(checked) =>
                      update(index, { picked: checked === true })
                    }
                    aria-label={`Aggiungi la domanda ${index + 1}`}
                  />
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap gap-1">
                    <Badge variant="outline">
                      {PREPARATION_ITEM_ORIGIN_LABEL[item.origin]}
                    </Badge>
                    {duplicate && <Badge variant="secondary">Già presente</Badge>}
                  </div>
                  <Textarea
                    value={item.text}
                    maxLength={500}
                    aria-label={`Testo della domanda ${index + 1}`}
                    onChange={(event) =>
                      update(index, { text: event.target.value })
                    }
                  />
                  <NoteActions
                    value={item.text}
                    onChange={(text) => update(index, { text })}
                  />
                </div>
              </li>
            );
          })}
        </ul>
        <DialogFooter className="flex-wrap gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Annulla
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={picked.length === 0}
            onClick={replaceAll}
          >
            Sostituisci tutte
          </Button>
          <Button
            type="button"
            disabled={picked.length === 0}
            onClick={() => confirm("add")}
          >
            Aggiungi le selezionate ({picked.length})
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
