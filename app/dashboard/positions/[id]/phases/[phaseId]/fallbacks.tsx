import {
  ButtonSkeleton,
  PageHeaderSkeleton,
  StatusLineSkeleton,
  TextSkeleton,
} from "@/components/skeletons";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SESSION_ITEM_GROUPS } from "@/lib/presentation/session";
import { WorkSection } from "@/components/work-section";

/** Mirrors the list of what to verify, or of the questions, while reading. */
function LinesSkeleton({ rows }: { rows: number }) {
  return (
    <div className="flex flex-col gap-2 pl-5">
      {Array.from({ length: rows }, (_, i) => (
        <TextSkeleton key={i} className={i % 2 ? "w-3/4" : "w-full"} />
      ))}
    </div>
  );
}

/**
 * Mirrors the preparation page: header, then the status line, what to
 * verify and to ask, the interviewers, the exercise, and the side column with who is in the phase.
 */
export function PhasePreparationSkeleton() {
  return (
    <div className="flex flex-col">
      <PageHeaderSkeleton
        description
        breadcrumbs={["Posizioni", null, "Percorso", null]}
        actions={
          <>
            <ButtonSkeleton size="sm" className="w-32" />
            <ButtonSkeleton size="sm" className="w-32" />
          </>
        }
      />

      <div className="flex flex-wrap items-start gap-8">
        <div className="flex flex-col flex-[999_1_36rem] gap-4 min-w-0">
          <StatusLineSkeleton
            actions={
              <>
                <ButtonSkeleton className="w-52" />
                <ButtonSkeleton className="w-20" />
              </>
            }
          />
          <div className="grid items-start gap-4 @4xl/page:grid-cols-2">
            <WorkSection
              title={SESSION_ITEM_GROUPS.checklist}
              description="Finisce nel resoconto di ogni intervistatore."
            >
              <LinesSkeleton rows={4} />
            </WorkSection>
            <WorkSection
              title={SESSION_ITEM_GROUPS.questions}
              description="Facoltativo: aiuta a condurre il colloquio."
            >
              <LinesSkeleton rows={4} />
            </WorkSection>
          </div>
          <WorkSection title="Intervistatori predefiniti">
            <TextSkeleton className="w-48" />
          </WorkSection>
          <Card className="border-s-4 border-s-section-exercises">
            <CardHeader>
              <CardTitle>Esercizio pratico (facoltativo)</CardTitle>
            </CardHeader>
            <CardContent>
              <TextSkeleton className="w-60" />
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-[1_1_16rem] flex-col gap-4">
          <Card>
            <CardHeader>
              <TextSkeleton lineClassName="h-7" className="w-32 h-5" />
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              {Array.from({ length: 2 }, (_, i) => (
                <div key={i}>
                  <TextSkeleton className="w-32" />
                  <TextSkeleton lineClassName="h-4" className="w-24 h-3" />
                </div>
              ))}
            </CardContent>
          </Card>
          <p className="pl-3 border-primary border-l-2 text-muted-foreground text-sm">
            La preparazione è la stessa per tutti i candidati della fase: le
            domande su un solo candidato vanno nella sua sessione.
          </p>
        </div>
      </div>
    </div>
  );
}
