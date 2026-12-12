import { DemoCompanionClient } from "@/components/demo/demo-companion-client";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth-server";
import { inspectHrDemoState } from "@/lib/demo/hr-demo-scenario";
import { isPocMode } from "@/lib/poc";
import prisma from "@/lib/prisma";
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
  const user = await requireUser();

  const initialHealth = await inspectHrDemoState(prisma);

  return (
    <DemoCompanionClient
      initialHealth={initialHealth}
      initialPersonaEmail={user.email}
    />
  );
}

function DemoCompanionSkeleton() {
  return (
    <div className="min-h-dvh bg-background">
      <div className="border-b border-t-4 border-t-primary bg-band px-4 py-3">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2">
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-3.5 w-48" />
          </div>
          <Skeleton className="h-8 w-32 rounded-md" />
        </div>
      </div>
      <div className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-5">
        <Skeleton className="h-14 w-full rounded-xl" />
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-32 w-full rounded-xl" />
        <Skeleton className="h-32 w-full rounded-xl" />
      </div>
    </div>
  );
}
