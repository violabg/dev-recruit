import { EditExerciseFormSkeleton } from "@/components/exercises/edit-exercise-form-skeleton";
import { PageHeaderSkeleton } from "@/components/skeletons";

/** The edit page: page header, then EditExerciseForm. */
export function EditExerciseSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeaderSkeleton
        title="Modifica esercizio"
        breadcrumbs={["Esercizi", null, "Modifica"]}
      />
      <EditExerciseFormSkeleton questions={3} />
    </div>
  );
}
