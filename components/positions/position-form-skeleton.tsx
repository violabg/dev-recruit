import {
  ButtonSkeleton,
  FieldSkeleton,
  TextSkeleton,
} from "@/components/skeletons";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ENGAGEMENT_TYPE_OPTIONS } from "@/lib/presentation/position-status";
import { Brain, Briefcase, ChevronDown, Sparkles } from "lucide-react";

/**
 * Mirrors <PositionForm>: "Dettagli posizione" and "Descrizione AI" cards on
 * the left (8), the buttons card on the right (4). A new position chooses the
 * engagement and the path model; an existing one has its level, contract and
 * the "Competenze" card.
 */
export function PositionFormSkeleton({
  mode = "new",
}: {
  mode?: "new" | "edit";
}) {
  const isEditing = mode === "edit";

  return (
    <div className="gap-6 grid grid-cols-1 @5xl/page:grid-cols-12">
      <div className="flex flex-col gap-6 @5xl/page:col-span-8">
        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Briefcase className="size-5 text-primary" />
              Dettagli posizione
            </CardTitle>
          </CardHeader>
          <CardContent className="gap-6 grid grid-cols-1 @3xl/page:grid-cols-2">
            <div className="@3xl/page:col-span-2">
              <FieldSkeleton
                label="Titolo della posizione"
                required
                description="Inserisci un titolo chiaro e descrittivo"
              />
            </div>
            {isEditing ? (
              <>
                <FieldSkeleton label="Responsabile" required />
                <FieldSkeleton
                  label="Livello di esperienza"
                  description="Indica il livello di esperienza richiesto"
                />
                <FieldSkeleton
                  label="Tipo di contratto"
                  description="Indica il tipo di contratto previsto"
                />
                <TextSkeleton lineClassName="h-7" className="w-44" />
              </>
            ) : (
              <>
                <div className="flex flex-col gap-2 @3xl/page:col-span-2">
                  <span className="font-bold text-sm leading-snug">
                    Tipo di ingaggio
                    <span aria-hidden className="ps-1 text-destructive">
                      *
                    </span>
                  </span>
                  <div className="flex flex-col gap-3 @3xl/page:flex-row">
                    {ENGAGEMENT_TYPE_OPTIONS.map((option) => (
                      <div
                        key={option.value}
                        className="flex items-center gap-2 p-3 border rounded-md font-medium text-sm leading-none"
                      >
                        <span className="border rounded-full size-4" />
                        {option.label}
                      </div>
                    ))}
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  <FieldSkeleton label="Modello di percorso" />
                  <TextSkeleton lineClassName="h-4" className="w-64 h-3" />
                </div>
                <FieldSkeleton label="Responsabile" required />
              </>
            )}
          </CardContent>
        </Card>

        {!isEditing && (
          <Card>
            <CardHeader className="py-3.5">
              <div className="flex w-full items-center justify-between gap-3">
                <div className="min-w-0">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Brain className="size-4 text-primary shrink-0" />
                    <span>Dettagli aggiuntivi (facoltativi)</span>
                  </CardTitle>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Livello di esperienza, contratto, tech stack e soft skills —
                    usati anche per la generazione AI della descrizione.
                  </p>
                </div>
                <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
              </div>
            </CardHeader>
          </Card>
        )}

        <Card className="relative overflow-hidden">
          <div className="top-0 right-0 absolute opacity-10 p-4">
            <Sparkles className="size-24 text-primary" />
          </div>
          <CardHeader className="z-10 relative pb-0">
            <CardTitle className="flex items-center gap-2 text-primary text-lg">
              <Sparkles className="size-5" />
              Descrizione AI
            </CardTitle>
          </CardHeader>
          <CardContent className="z-10 relative flex flex-col gap-4 pt-4">
            <FieldSkeleton
              label="Job Description"
              controlClassName="h-auto min-h-48"
            />
            <div className="flex flex-col gap-1 -mt-2">
              <div className="flex gap-1">
                <ButtonSkeleton size="sm" className="w-7" />
                <ButtonSkeleton size="sm" className="w-7" />
              </div>
              <p className="text-muted-foreground text-sm">
                Descrivi dettagliatamente la posizione. L&apos;IA può aiutarti.
              </p>
            </div>
            <div className="flex justify-end">
              <ButtonSkeleton size="sm" className="w-32" />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-6 @5xl/page:col-span-4">
        {isEditing && (
          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-2 text-lg">
                <Brain className="size-5 text-primary" />
                Competenze
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-6">
              <FieldSkeleton
                label="Tech Stack"
                description="Competenze tecniche richieste"
              />
              <FieldSkeleton
                label="Soft Skills"
                description="Competenze trasversali"
              />
              <TextSkeleton lineClassName="h-7" className="w-44" />
            </CardContent>
          </Card>
        )}
        <Card>
          <CardContent className="flex flex-col gap-3 pt-6">
            {!isEditing && (
              <div>
                <TextSkeleton className="w-full" />
                <TextSkeleton className="w-full" />
                <TextSkeleton className="w-2/3" />
              </div>
            )}
            <Skeleton className="rounded-lg w-full h-8" />
            <Skeleton className="rounded-lg w-full h-8" />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
