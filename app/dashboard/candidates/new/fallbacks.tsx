import { CandidateFormBodySkeleton } from "@/components/candidates/candidate-form-skeleton";
import { PageHeaderSkeleton } from "@/components/skeletons";
import { Card, CardContent } from "@/components/ui/card";

/** Mirrors the new/edit candidate pages: header band, then the form card. */
export function CandidateFormSkeleton({
  mode = "new",
}: {
  mode?: "new" | "edit";
}) {
  return (
    <div className="flex flex-col gap-6">
      {mode === "edit" ? (
        <PageHeaderSkeleton
          title="Modifica candidato"
          description
          breadcrumbs={["Candidati", null, "Modifica"]}
        />
      ) : (
        <PageHeaderSkeleton
          title="Nuovo candidato"
          description="Inserisci i dati del candidato da aggiungere"
          breadcrumbs={["Candidati", "Nuovo candidato"]}
        />
      )}
      <Card>
        <CardContent>
          <CandidateFormBodySkeleton mode={mode} />
        </CardContent>
      </Card>
    </div>
  );
}
