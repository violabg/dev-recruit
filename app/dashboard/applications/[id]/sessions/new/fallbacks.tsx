import {
  ButtonSkeleton,
  FieldSkeleton,
  PageHeaderSkeleton,
  TextSkeleton,
} from "@/components/skeletons";

/**
 * Mirrors the scheduling page: band with the phrase line, then the date and
 * duration row, the meeting link, the interviewers and the submit button.
 */
export function NewSessionSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeaderSkeleton
        title="Pianifica sessione"
        description
        breadcrumbs={["Posizioni", null, null, null, "Pianifica sessione"]}
      />

      <div className="flex flex-col gap-6 w-full max-w-3xl">
        <div className="gap-4 grid @3xl/page:grid-cols-[1fr_10rem]">
          <div className="flex flex-col gap-1.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_8.5rem]">
              <FieldSkeleton label="Data" required />
              <FieldSkeleton label="Ora" required />
            </div>
            <p className="text-muted-foreground text-sm">
              Non nel passato, e dopo la fine delle altre sessioni della
              candidatura.
            </p>
          </div>
          <FieldSkeleton label="Durata (minuti)" required />
        </div>

        <FieldSkeleton label="Link della riunione" />
        <FieldSkeleton label="Intervistatori" />
        <TextSkeleton className="w-full max-w-md" />
        <ButtonSkeleton className="w-28" />
      </div>
    </div>
  );
}
