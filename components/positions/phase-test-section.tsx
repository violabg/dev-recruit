"use client";

import { EditQuizForm } from "@/components/quiz/edit-quiz-form";
import { Button, buttonVariants } from "@/components/ui/button";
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
import type { Preset } from "@/lib/data/presets";
import type { QuestionWithMetadata } from "@/lib/data/questions";
import type { QuizForEdit } from "@/lib/data/quizzes";
import { cn } from "cn";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AddExistingQuizzesDialog,
  type QuizCopyOption,
} from "./add-existing-quizzes-dialog";

export type PhaseTestSectionProps = {
  positionId: string;
  positionPhaseId: string;
  test: { id: string; title: string } | null;
  position: {
    id: string;
    title: string;
    experienceLevel: string;
    skills: string[];
  };
  presetsPromise: Promise<Preset[]>;
  favoriteQuestionsPromise: Promise<QuestionWithMetadata[]>;
  quizzesPromise: Promise<QuizCopyOption[]>;
  languageOptions?: React.ReactNode;
};

/**
 * The test of a phase: the current one, or the actions to create it or copy
 * an existing one. Saving goes through upsertQuizAction with the phase id.
 */
export function PhaseTestSection({
  positionId,
  positionPhaseId,
  test,
  position,
  presetsPromise,
  favoriteQuestionsPromise,
  quizzesPromise,
  languageOptions,
}: PhaseTestSectionProps) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);

  const blankQuiz: QuizForEdit = {
    id: `new-${positionPhaseId}`,
    title: `Test per ${position.title}`,
    positionId,
    questions: [],
    timeLimit: null,
  };

  return (
    <Card>
      <CardHeader className="flex flex-wrap flex-row items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <CardTitle>4. Test</CardTitle>
          <CardDescription>
            Facoltativo. L&apos;intervistatore lo apre durante la call e
            incolla il link nella chat della riunione. Si salva a parte.
          </CardDescription>
        </div>
        {test ? (
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/dashboard/quizzes/${test.id}`}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              Vedi il test
            </Link>
            <Link
              href={`/dashboard/quizzes/${test.id}/edit`}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              Modifica il test
            </Link>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setCreateOpen(true)}
            >
              <Plus className="mr-1 size-4" />
              Crea un test
            </Button>
            <AddExistingQuizzesDialog
              positionPhaseId={positionPhaseId}
              quizzesPromise={quizzesPromise}
            />
          </div>
        )}
      </CardHeader>
      <CardContent>
        {test ? (
          <p className="font-medium">{test.title}</p>
        ) : (
          <p className="text-muted-foreground text-sm">
            Nessun test per questa fase.
          </p>
        )}
      </CardContent>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-4xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Nuovo test</DialogTitle>
          </DialogHeader>
          <EditQuizForm
            quiz={blankQuiz}
            position={position}
            mode="create"
            positionPhaseId={positionPhaseId}
            onSaveSuccess={() => {
              setCreateOpen(false);
              router.refresh();
            }}
            languageOptions={languageOptions}
            presetsPromise={presetsPromise}
            favoriteQuestionsPromise={favoriteQuestionsPromise}
          />
        </DialogContent>
      </Dialog>
    </Card>
  );
}
