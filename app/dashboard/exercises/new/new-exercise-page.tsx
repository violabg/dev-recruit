"use client";

import { routes } from "@/lib/routes";
import { EditExerciseForm } from "@/components/exercises/edit-exercise-form";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "cn";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SaveExerciseResult } from "@/hooks/use-edit-exercise-form";
import type { Preset } from "@/lib/data/presets";
import type { QuestionWithMetadata } from "@/lib/data/questions";
import { ExerciseForEdit } from "@/lib/data/exercises";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

export type PositionOption = {
  id: string;
  title: string;
  experienceLevel: string;
  skills: string[];
};

type NewExercisePageProps = {
  positions?: PositionOption[];
  fixedPosition?: PositionOption;
  languageOptions?: React.ReactNode;
  presetsPromise: Promise<Preset[]>;
  favoriteQuestionsPromise: Promise<QuestionWithMetadata[]>;
};

export const NewExerciseCreationPage = ({
  positions = [],
  fixedPosition,
  languageOptions,
  presetsPromise,
  favoriteQuestionsPromise,
}: NewExercisePageProps) => {
  const [selectedPositionId, setSelectedPositionId] = useState(
    fixedPosition?.id ?? ""
  );
  const router = useRouter();

  const selectedPosition = useMemo(() => {
    if (fixedPosition) {
      return fixedPosition;
    }
    return (
      positions.find((position) => position.id === selectedPositionId) || null
    );
  }, [fixedPosition, positions, selectedPositionId]);

  const blankExercise = useMemo<ExerciseForEdit | null>(() => {
    if (!selectedPosition) {
      return null;
    }

    return {
      id: `new-${selectedPosition.id}`,
      title: `Esercizio per ${selectedPosition.title} (${selectedPosition.experienceLevel})`,
      positionId: selectedPosition.id,
      questions: [],
      timeLimit: null,
    };
  }, [selectedPosition]);

  const availablePositions = [
    {
      value: null,
      label: "Seleziona una posizione",
    },
    ...(fixedPosition ? [fixedPosition] : positions).map((position) => ({
      value: position.id,
      label: `${position.title} (${position.experienceLevel})`,
    })),
  ];

  const noPositionsAvailable =
    !fixedPosition && availablePositions.length === 0;

  const handleSaveSuccess = (result?: SaveExerciseResult) => {
    if (result?.id) {
      router.push(routes.exercise(result.id));
    }
  };

  return (
    <>
      {!fixedPosition && (
        <Select
          value={selectedPositionId || null}
          items={availablePositions}
          onValueChange={(value: string | null) =>
            setSelectedPositionId(value ?? "")
          }
          disabled={availablePositions.length === 0}
        >
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {availablePositions.map((position) => (
              <SelectItem
                key={String(position.value ?? "none")}
                value={position.value}
              >
                {position.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      {noPositionsAvailable ? (
        <div className="p-6 border border-muted/50 border-dashed rounded-xl text-center">
          <p className="text-muted-foreground">
            Non ci sono ancora posizioni disponibili. Crea una posizione prima
            di costruire l&apos;esercizio.
          </p>
          <Link
            href={routes.positions()}
            className={cn(
              "mt-4",
              buttonVariants({ variant: "outline", size: "sm" }),
            )}
          >
            Vai alle posizioni
          </Link>
        </div>
      ) : !selectedPosition || !blankExercise ? (
        <div className="p-6 border border-muted/50 rounded-xl text-center">
          <p>Seleziona una posizione per iniziare la creazione dell&apos;esercizio.</p>
        </div>
      ) : (
        <EditExerciseForm
          key={selectedPosition.id}
          exercise={blankExercise}
          position={selectedPosition}
          mode="create"
          onSaveSuccess={handleSaveSuccess}
          languageOptions={languageOptions}
          presetsPromise={presetsPromise}
          favoriteQuestionsPromise={favoriteQuestionsPromise}
        />
      )}
    </>
  );
};
