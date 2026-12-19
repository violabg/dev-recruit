import {
  BadgeSkeleton,
  ButtonSkeleton,
  FieldSkeleton,
  PageHeaderSkeleton,
  TextSkeleton,
} from "@/components/skeletons";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { ReactNode } from "react";

/** Mirrors ApplicationHeader: trail, name, the context line and the action. */
export function ApplicationHeaderSkeleton() {
  return (
    <PageHeaderSkeleton
      titleClassName="w-72 max-w-full"
      breadcrumbs={["Posizioni", null, null]}
      info={
        <>
          <TextSkeleton className="w-40" />
          <TextSkeleton className="w-32" />
          <BadgeSkeleton className="w-20" />
          <TextSkeleton className="w-44" />
        </>
      }
      actions={<ButtonSkeleton size="sm" className="w-32" />}
    />
  );
}

function StopSkeleton({ children }: { children: ReactNode }) {
  return (
    <div className="relative pl-10">
      <span className="top-3 left-0 absolute bg-background border rounded-full size-[22px]" />
      {children}
    </div>
  );
}

/**
 * Mirrors the story on its rail: a concluded stop on one row, the open card
 * of the current one, the dashed stops ahead.
 */
export function StorySkeleton() {
  return (
    <div className="relative flex flex-col gap-3 before:absolute before:left-[11px] before:top-4 before:bottom-4 before:w-0.5 before:bg-border">
      <StopSkeleton>
        <div className="items-center gap-x-4 gap-y-1 grid grid-cols-[minmax(0,1fr)_auto] @3xl/page:grid-cols-[9rem_minmax(0,1fr)_auto] bg-card px-4 py-3 border rounded-xl">
          <TextSkeleton lineClassName="h-6" className="w-24 h-4" />
          <TextSkeleton
            lineClassName="h-5 @max-3xl/page:order-last @max-3xl/page:col-span-2"
            className="w-2/3"
          />
          <ButtonSkeleton size="sm" className="w-14" />
        </div>
      </StopSkeleton>
      <StopSkeleton>
        <div className="flex flex-col gap-4 bg-card p-4 sm:p-6 border rounded-xl">
          <TextSkeleton lineClassName="h-7" className="w-48 h-5" />
          <div>
            <TextSkeleton className="w-full" />
            <TextSkeleton className="w-3/4" />
          </div>
          <Skeleton className="rounded-lg w-full h-24" />
          <ButtonSkeleton className="w-40" />
        </div>
      </StopSkeleton>
      {Array.from({ length: 2 }, (_, i) => (
        <StopSkeleton key={i}>
          <div className="flex flex-col gap-1 px-4 py-3 border border-dashed rounded-xl">
            <TextSkeleton lineClassName="h-6" className="w-32 h-4" />
            <TextSkeleton className="w-64 max-w-full" />
          </div>
        </StopSkeleton>
      ))}
    </div>
  );
}

/** Mirrors ApplicationSide: contacts, practical information, position. */
export function SideSkeleton() {
  return (
    <div className="flex flex-[1_1_18rem] flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Contatti</CardTitle>
        </CardHeader>
        <CardContent className="items-center gap-x-4 gap-y-2 grid grid-cols-[auto_1fr]">
          <span className="text-muted-foreground">Email</span>
          <TextSkeleton className="w-40" />
          <span className="text-muted-foreground">CV</span>
          <TextSkeleton className="w-32" />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Informazioni pratiche</CardTitle>
          <div>
            <TextSkeleton className="w-full" />
            <TextSkeleton className="w-full" />
            <TextSkeleton className="w-1/2" />
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <FieldSkeleton
            label={<Skeleton className="inline-block w-28 h-3.5" />}
          />
          <FieldSkeleton label="Preavviso" />
          <FieldSkeleton label="Disponibile dal" />
          <FieldSkeleton label="Modalità" />
          <FieldSkeleton label="Luogo" />
          <ButtonSkeleton className="w-full" />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Posizione</CardTitle>
        </CardHeader>
        <CardContent>
          <TextSkeleton className="w-40" />
        </CardContent>
      </Card>
    </div>
  );
}
