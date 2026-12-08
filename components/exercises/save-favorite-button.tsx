"use client";

import { useAction } from "@/hooks/use-action";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { toggleQuestionFavoriteAction } from "@/lib/actions/questions";
import { FlexibleQuestion } from "@/lib/schemas";
import { Heart } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

type SaveFavoriteButtonProps = {
  question: FlexibleQuestion;
};

export function SaveFavoriteButton({ question }: SaveFavoriteButtonProps) {
  const [isFavorite, setIsFavorite] = useState(question.isFavorite ?? false);
  const { run, isPending } = useAction();

  // Check if this question has a database ID (is linked to Question entity)
  const hasDbId = !!question.dbId;

  const handleToggleFavorite = () => {
    if (!hasDbId) {
      toast.error("Questa domanda non può essere aggiunta ai preferiti");
      return;
    }

    run(() => toggleQuestionFavoriteAction(question.dbId!), {
      success: ({ isFavorite }) =>
        isFavorite
          ? "Domanda aggiunta ai preferiti"
          : "Domanda rimossa dai preferiti",
      onSuccess: ({ isFavorite }) => setIsFavorite(isFavorite),
    });
  };

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleToggleFavorite}
            disabled={isPending || !hasDbId}
            className={isFavorite ? "text-destructive" : ""}
          />
        }
      >
        <Heart
          className={cn(
            "size-4",
            isFavorite && "fill-destructive text-destructive",
          )}
        />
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
