import { BrandLockup } from "@/components/brand/spindox";
import {
  ExerciseInstructions,
  ExerciseLeaveWarning,
} from "@/components/recruiting/exercise-intro";
import { TextSkeleton } from "@/components/skeletons";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const DETAIL_ROWS = [
  ["Titolo:", "w-40"],
  ["Numero di domande:", "w-6"],
  ["Limite di tempo domande:", "w-20"],
] as const;

/**
 * Mirrors ExerciseAttemptIntro (first view of a new link): a card with the
 * static welcome copy, exercise details, instructions, warning box and the
 * start button. Only exercise data is skeletoned.
 */
export function ExerciseAttemptSkeleton() {
  return (
    <div className="flex flex-col justify-center items-center p-4 min-h-dvh">
      <Card className="w-full max-w-xl">
        <CardHeader>
          <div className="flex justify-center">
            <BrandLockup />
          </div>
          <CardTitle className="text-2xl text-center">
            Benvenuto all&apos;esercizio tecnico
          </CardTitle>
          <CardDescription className="text-center">
            Stai per iniziare l&apos;esercizio.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="p-4 border rounded-lg">
            <h3 className="font-medium">Dettagli dell&apos;esercizio</h3>
            <div className="flex flex-col gap-2 mt-2 text-sm">
              {DETAIL_ROWS.map(([label, width]) => (
                <div key={label} className="flex justify-between">
                  <span>{label}</span>
                  <TextSkeleton className={width} />
                </div>
              ))}
            </div>
          </div>

          <ExerciseInstructions
            timeLimit={<TextSkeleton className="w-96 max-w-full" />}
          />
          <ExerciseLeaveWarning />
        </CardContent>
        <CardFooter>
          <Skeleton className="rounded-lg w-full h-8" />
        </CardFooter>
      </Card>
    </div>
  );
}
