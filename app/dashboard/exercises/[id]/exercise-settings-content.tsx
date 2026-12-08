import { Fact, FactStrip } from "@/components/detail-blocks";
import { Briefcase, Clock, GraduationCap, ListChecks } from "lucide-react";
import { getExerciseById } from "@/lib/data/exercises";

type Props = {
  params: Promise<{ id: string }>;
};

/** Facts of the exercise: position, level, time limit, questions by type. */
export async function ExerciseSettingsContent({ params }: Props) {
  const { id } = await params;
  const exercise = await getExerciseById(id);

  if (!exercise) {
    return null;
  }

  const position = exercise.position;
  const typeCounts = [
    ["multiple_choice", "multiple"],
    ["open_question", "aperte"],
    ["code_snippet", "codice"],
    ["behavioral_scenario", "scenari"],
    ["codebase", "codebase"],
  ]
    .map(([type, label]) => {
      const count = exercise.questions.filter((q) => q.type === type).length;
      return count > 0 ? `${count} ${label}` : null;
    })
    .filter(Boolean)
    .join(" · ");

  return (
    <FactStrip>
      <Fact icon={Briefcase} label="Posizione">
        {position?.title ?? "—"}
      </Fact>
      <Fact icon={GraduationCap} label="Livello">
        {position?.experienceLevel ?? "—"}
      </Fact>
      <Fact icon={Clock} label="Limite di tempo">
        {exercise.timeLimit ? `${exercise.timeLimit} minuti` : "Nessun limite"}
      </Fact>
      <Fact icon={ListChecks} label="Domande">
        {exercise.questions.length}
        {typeCounts && (
          <span className="block font-normal text-muted-foreground text-xs">
            {typeCounts}
          </span>
        )}
      </Fact>
    </FactStrip>
  );
}
