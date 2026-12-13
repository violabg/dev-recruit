"use client";
import { routes } from "@/lib/routes";
import { buttonVariants } from "@/components/ui/button";
import { DeleteWithConfirm } from "@/components/ui/delete-with-confirm";
import { deleteExerciseAction } from "@/lib/actions/exercises";
import { Edit } from "lucide-react";
import Link from "next/link";

type ExerciseDetailActionsClientProps = {
  exerciseId: string;
};

export function ExerciseDetailActionsClient({
  exerciseId,
}: ExerciseDetailActionsClientProps) {
  return (
    <>
      <Link
        href={routes.exerciseEdit(exerciseId)}
        className={buttonVariants({ variant: "outline", size: "sm" })}
      >
        <Edit className="mr-1 size-4" />
        Modifica
      </Link>

      <DeleteWithConfirm
        deleteAction={deleteExerciseAction.bind(null, exerciseId)}
        redirectTo={routes.exercises()}
        description="Questa azione non può essere annullata. L'esercizio verrà eliminato permanentemente."
        errorMessage="Errore durante l'eliminazione dell'esercizio"
      />
    </>
  );
}
