"use client";

import { routes } from "@/lib/routes";
import { EditExerciseForm } from "@/components/exercises/edit-exercise-form";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { DeleteWithConfirm } from "@/components/ui/delete-with-confirm";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { removeExerciseFromPhaseAction } from "@/lib/actions/exercises";
import type { Preset } from "@/lib/data/presets";
import type { QuestionWithMetadata } from "@/lib/data/questions";
import type { ExerciseForEdit } from "@/lib/data/exercises";
import { cn } from "cn";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AddExistingExercisesDialog,
  type ExerciseCopyOption,
} from "./add-existing-exercises-dialog";

export type PhaseExerciseSectionProps = {
  positionId: string;
  positionPhaseId: string;
  exercise: { id: string; title: string } | null;
  position: {
    id: string;
    title: string;
    experienceLevel: string;
    skills: string[];
  };
  presetsPromise: Promise<Preset[]>;
  favoriteQuestionsPromise: Promise<QuestionWithMetadata[]>;
  exercisesPromise: Promise<ExerciseCopyOption[]>;
  languageOptions?: React.ReactNode;
  skillSuggestions?: string[];
  /** Shown as a reminder when the preparation form above has unsaved edits */
  hasUnsavedPreparation?: boolean;
};

/**
 * The practical exercise of a phase: the current one, or the actions to create
 * it or copy an existing one. Managed independently from the interview
 * preparation above.
 */
export function PhaseExerciseSection({
  positionId,
  positionPhaseId,
  exercise,
  position,
  presetsPromise,
  favoriteQuestionsPromise,
  exercisesPromise,
  languageOptions,
  skillSuggestions,
  hasUnsavedPreparation = false,
}: PhaseExerciseSectionProps) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);

  const blankExercise: ExerciseForEdit = {
    id: `new-${positionPhaseId}`,
    title: `Esercizio per ${position.title}`,
    positionId,
    questions: [],
    timeLimit: null,
  };

  return (
    <Card id="esercizio" className="scroll-mt-6 border-s-4 border-s-section-exercises">
      <CardHeader className="flex flex-wrap flex-row items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>Esercizio pratico (facoltativo)</CardTitle>
            <Badge variant="outline" className="text-xs font-normal">
              Gestito a parte
            </Badge>
          </div>
          <CardDescription>
            Prova pratica per il candidato (codice, quiz o codebase).
            L&apos;intervistatore la apre durante la call e condivide il link;
            si salva separatamente dalla preparazione sopra.
          </CardDescription>
        </div>
        {exercise ? (
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={routes.exercise(exercise.id)}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              Vedi l&apos;esercizio
            </Link>
            <Link
              href={routes.exerciseEdit(exercise.id)}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              Modifica l&apos;esercizio
            </Link>
            <DeleteWithConfirm
              deleteAction={removeExerciseFromPhaseAction.bind(
                null,
                exercise.id,
              )}
              title="Rimuovere l'esercizio dalla fase?"
              description="La fase resta senza esercizio e potrà averne un altro, creato o copiato. L'esercizio resta nella libreria."
              label="Rimuovi dalla fase"
              variant="outline"
              destructive={false}
              successMessage="Esercizio rimosso dalla fase"
              errorMessage="Errore durante la rimozione dell'esercizio dalla fase"
              onSuccess={() => router.refresh()}
            />
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-demo-target="phase-create-exercise"
              onClick={() => setCreateOpen(true)}
            >
              <Plus className="mr-1 size-4" />
              Crea un esercizio
            </Button>
            <AddExistingExercisesDialog
              positionPhaseId={positionPhaseId}
              exercisesPromise={exercisesPromise}
            />
          </div>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {hasUnsavedPreparation && (
          <p className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-foreground">
            Hai modifiche non salvate nella preparazione del colloquio sopra:
            salvale prima di uscire da questa pagina.
          </p>
        )}
        {exercise ? (
          <p className="font-medium">{exercise.title}</p>
        ) : (
          <p className="text-muted-foreground text-sm">
            Nessun esercizio pratico collegato a questa fase.
          </p>
        )}
      </CardContent>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-4xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Nuovo esercizio pratico</DialogTitle>
          </DialogHeader>
          <EditExerciseForm
            exercise={blankExercise}
            position={position}
            mode="create"
            positionPhaseId={positionPhaseId}
            onCancel={() => setCreateOpen(false)}
            onSaveSuccess={() => {
              setCreateOpen(false);
              router.refresh();
            }}
            languageOptions={languageOptions}
            skillSuggestions={skillSuggestions}
            presetsPromise={presetsPromise}
            favoriteQuestionsPromise={favoriteQuestionsPromise}
          />
        </DialogContent>
      </Dialog>
    </Card>
  );
}
