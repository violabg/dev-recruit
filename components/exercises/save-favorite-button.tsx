"use client";

import { toast } from "@/components/ui/toast";
import { Toggle, ToggleIcon } from "@/components/ui/toggle";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useAction } from "@/hooks/use-action";
import { toggleQuestionFavoriteAction } from "@/lib/actions/questions";
import { FlexibleQuestion } from "@/lib/schemas";
import { cn } from "cn";
import { Heart } from "lucide-react";
import { useState } from "react";

type SaveFavoriteButtonProps = {
  question: FlexibleQuestion;
};

export function SaveFavoriteButton({ question }: SaveFavoriteButtonProps) {
  const [isFavorite, setIsFavorite] = useState(question.isFavorite ?? false);
  const { run, isPending } = useAction();

  const hasDbId = !!question.dbId;

  const handlePressedChange = () => {
    if (!hasDbId) {
      toast.error("Questa domanda non può essere aggiunta ai preferiti");
      return;
    }

    run(() => toggleQuestionFavoriteAction(question.dbId!), {
      success: ({ isFavorite: next }) =>
        next
          ? "Domanda aggiunta ai preferiti"
          : "Domanda rimossa dai preferiti",
      onSuccess: ({ isFavorite: next }) => setIsFavorite(next),
    });
  };

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Toggle
            variant="ghost"
            size="icon-sm"
            pressed={isFavorite}
            onPressedChange={handlePressedChange}
            disabled={isPending || !hasDbId}
            focusableWhenDisabled
            aria-label={hasDbId ? "Preferito" : "Domanda non salvata"}
            className="data-pressed:text-destructive"
          />
        }
      >
        <ToggleIcon>
          <Heart
            className={cn(
              "size-4",
              isFavorite && "fill-destructive text-destructive",
            )}
          />
        </ToggleIcon>
      </TooltipTrigger>
      <TooltipContent>
        {!hasDbId
          ? "Domanda non salvata"
          : isFavorite
            ? "Rimuovi dai preferiti"
            : "Aggiungi ai preferiti"}
      </TooltipContent>
    </Tooltip>
  );
}
