import { DemoCompanionClient } from "@/components/demo/demo-companion-client";
import { Skeleton } from "@/components/ui/skeleton";
import { getIdentity, isAdmin } from "@/lib/auth-server";
import { inspectHrDemoState } from "@/lib/demo/hr-demo-scenario";
import { isPocMode } from "@/lib/poc";
import { db } from "@/lib/db";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Guida Demo HR · DevRecruit",
  description:
    "Percorso guidato passo passo per la dimostrazione HR con ripristino dei dati dimostrativi.",
};

export default function DemoCompanionPage() {
  return (
    <Suspense fallback={<DemoCompanionSkeleton />}>
      <DemoCompanionContent />
    </Suspense>
  );
}

async function DemoCompanionContent() {
  await connection();
  if (!isPocMode()) {
    notFound();
  }
  const identity = await getIdentity();
  if (!identity || !isAdmin(identity.signedIn)) {
    notFound();
  }

  const initialHealth = await inspectHrDemoState(db);

  return (
    <DemoCompanionClient
      initialHealth={initialHealth}
      initialPersonaEmail={identity.actingAs.email}
    />
  );
}

function DemoCompanionSkeleton() {
  return (
    <div className="min-h-dvh bg-background">
      <div className="border-b border-t-4 border-t-primary bg-band px-3.5 py-2.5">
        <div className="mx-auto flex max-w-2xl flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-col gap-1.5">
              <Skeleton className="h-5 w-36" />
              <Skeleton className="h-3.5 w-48" />
            </div>
            <Skeleton className="h-8 w-28 rounded-md" />
          </div>
          <div className="flex gap-1.5">
            <Skeleton className="h-6 w-32 rounded-full" />
            <Skeleton className="h-6 w-36 rounded-full" />
          </div>
        </div>
      </div>
      <div className="mx-auto flex max-w-2xl flex-col gap-4 px-3.5 py-4">
        <Skeleton className="h-10 w-full rounded-xl" />
        <div className="grid grid-cols-2 gap-2">
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="col-span-2 h-20 w-full rounded-xl" />
        </div>
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    </div>
  );
}
