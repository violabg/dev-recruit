import { requireViewer } from "@/lib/auth-server";
import { routes } from "@/lib/routes";
import PageHeader from "@/components/page-header";
import { PageHeaderSkeleton } from "@/components/skeletons";
import { cn } from "cn";
import { PositionFormWithData } from "@/components/positions/position-form-with-data";
import { buttonVariants } from "@/components/ui/button";

import {
  Card,
  CardContent,
  } from "@/components/ui/card";
import { PositionFormSkeleton } from "@/components/positions/position-form-skeleton";
import { getPositionById } from "@/lib/data/positions";
import { positionTrail } from "@/components/breadcrumbs";
import Link from "next/link";
import { Suspense } from "react";

type EditPositionPageProps = {
  params: Promise<{ id: string }>;
};

/** Mirrors EditPositionContent: header band and the form card. */
function EditPositionSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeaderSkeleton
        title="Modifica posizione"
        description
        breadcrumbs={["Posizioni", null, "Modifica"]}
      />
      <Card>
        <CardContent>
          <PositionFormSkeleton mode="edit" />
        </CardContent>
      </Card>
    </div>
  );
}

export default function EditPositionPage({ params }: EditPositionPageProps) {
  return (
    <Suspense fallback={<EditPositionSkeleton />}>
      <EditPositionContent params={params} />
    </Suspense>
  );
}

async function EditPositionContent({
  params: incomingParams,
}: EditPositionPageProps) {
  await requireViewer();
  const params = await incomingParams;
  const position = await getPositionById(params.id);

  if (!position) {
    return (
      <div className="flex flex-col justify-center items-center h-100">
        <p className="font-medium text-lg">Posizione non trovata</p>
        <Link
          href={routes.positions()}
          className={cn("mt-4", buttonVariants({ variant: "outline", size: "sm" }))}
        >
          Vai alle posizioni
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Modifica posizione"
        description={`${position.title}`}
        breadcrumbs={positionTrail(position, { label: "Modifica" })}
      />
      <Card>
      <CardContent>
        <PositionFormWithData position={position} />
      </CardContent>
      </Card>
    </div>
  );
}
