import { LegalReminder } from "@/components/sessions/legal-reminder";
import {
  ButtonSkeleton,
  PageHeaderSkeleton,
  StationTrackSkeleton,
  TextSkeleton,
} from "@/components/skeletons";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ActionBar, WorkSection } from "@/components/work-section";
import { SESSION_ITEM_GROUPS } from "@/lib/presentation/session";
import type { ReactNode } from "react";

/** Mirrors SessionPageHeader: trail, title, position and the three steps. */
function SessionHeaderSkeleton({ actions }: { actions?: ReactNode }) {
  return (
    <PageHeaderSkeleton
      titleClassName="w-80 max-w-full"
      description
      breadcrumbs={["Posizioni", null, null, "Sessione"]}
      actions={actions}
    >
      <div className="max-w-2xl">
        <StationTrackSkeleton count={3} />
      </div>
    </PageHeaderSkeleton>
  );
}

/** Mirrors the rows of a session item: check, text and its note. */
function ItemRowsSkeleton({ rows }: { rows: number }) {
  return (
    <ul className="flex flex-col gap-2">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="flex flex-col gap-2 rounded-lg border p-3">
          <div className="flex items-center gap-2">
            <Skeleton className="rounded-sm size-4" />
            <TextSkeleton className="w-72 max-w-full" />
          </div>
          <Skeleton className="rounded-lg w-full h-16" />
        </li>
      ))}
    </ul>
  );
}

/** Mirrors the session before the call: facts, then the two question panels. */
export function SessionPageSkeleton() {
  return (
    <div className="flex flex-col">
      <SessionHeaderSkeleton
        actions={
          <>
            <ButtonSkeleton size="sm" className="w-36" />
            <ButtonSkeleton size="sm" className="w-32" />
            <ButtonSkeleton size="sm" className="w-32" />
            <ButtonSkeleton size="sm" className="w-36" />
            <ButtonSkeleton size="sm" className="w-14" />
            <ButtonSkeleton size="sm" className="w-32" />
          </>
        }
      />
      <div className="flex flex-col gap-4">
        <LegalReminder />
        <div className="rounded-lg border-s-4 border-primary bg-primary/5 px-4 py-3">
          <TextSkeleton className="w-full max-w-2xl" />
        </div>
        <div className="gap-4 grid @5xl/page:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row flex-wrap justify-between items-start gap-3">
              <CardTitle>Quando e con chi</CardTitle>
              <ButtonSkeleton size="sm" className="w-24" />
            </CardHeader>
            <CardContent className="items-center gap-x-4 gap-y-2 grid grid-cols-[auto_1fr]">
              {["Quando", "Riunione", "Intervistatori", "Responsabile"].map(
                (label) => (
                  <div key={label} className="contents">
                    <span className="text-muted-foreground">{label}</span>
                    <TextSkeleton className="w-44 max-w-full" />
                  </div>
                ),
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Candidato</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              <TextSkeleton className="w-32" />
              <TextSkeleton className="w-48" />
              <TextSkeleton className="w-20" />
            </CardContent>
          </Card>
        </div>
        <div className="grid items-start gap-4 @5xl/page:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          {(["shared", "plain"] as const).map((tone) => (
            <WorkSection
              key={tone}
              tone={tone}
              title={<Skeleton className="w-56 max-w-full h-5" />}
              description={<TextSkeleton className="w-72 max-w-full" />}
            >
              <div className="flex flex-col gap-2">
                <TextSkeleton className="w-full" />
                <TextSkeleton className="w-5/6" />
                <TextSkeleton className="w-2/3" />
              </div>
              <ButtonSkeleton className="w-40" />
            </WorkSection>
          ))}
        </div>
        <ActionBar hint={<TextSkeleton className="w-80 max-w-full" />}>
          <ButtonSkeleton className="w-32" />
        </ActionBar>
      </div>
    </div>
  );
}

/** Mirrors the live session: checklist, questions and free notes. */
export function SessionLiveSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <SessionHeaderSkeleton />
      <div className="flex flex-col gap-6">
        <LegalReminder />
        <WorkSection title={SESSION_ITEM_GROUPS.checklist}>
          <ItemRowsSkeleton rows={3} />
        </WorkSection>
        <WorkSection title={SESSION_ITEM_GROUPS.questions}>
          <ItemRowsSkeleton rows={2} />
        </WorkSection>
      </div>
    </div>
  );
}

/** Mirrors the feedback page: own feedback, then the items to review. */
export function SessionFeedbackSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <SessionHeaderSkeleton />
      <LegalReminder />
      <div className="flex flex-col gap-4">
        <WorkSection title="Il tuo riscontro" tone="active">
          <div className="flex flex-col gap-2">
            <TextSkeleton className="w-16" />
            <Skeleton className="rounded-lg w-full h-24" />
          </div>
        </WorkSection>
        <WorkSection title={SESSION_ITEM_GROUPS.checklist}>
          <ItemRowsSkeleton rows={3} />
        </WorkSection>
      </div>
    </div>
  );
}
