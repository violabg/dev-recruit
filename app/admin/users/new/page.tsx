import PageHeader from "@/components/page-header";
import { SECTIONS } from "@/components/dashboard/sections";
import { Card, CardContent } from "@/components/ui/card";
import { CreateUserForm } from "@/components/users/create-user-form";
import { requireAdminPage } from "@/lib/auth-server";
import { isPocMode } from "@/lib/poc";
import { sectionTrail } from "@/components/breadcrumbs";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CreateUserSkeleton } from "../fallbacks";

/**
 * Administrators only, with the POC flag off: under the flag nobody signs in,
 * so creating an account is not available.
 */
async function NewUserContent() {
  await connection();
  await requireAdminPage();

  if (isPocMode()) {
    notFound();
  }

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title="Nuovo utente"
        description="Crea un account e comunica a mano la password iniziale"
        breadcrumbs={sectionTrail(SECTIONS.users, { label: "Nuovo utente" })}
      />
      <Card>
        <CardContent>
          <CreateUserForm />
        </CardContent>
      </Card>
    </div>
  );
}

export default function NewUserPage() {
  return (
    <Suspense fallback={<CreateUserSkeleton />}>
      <NewUserContent />
    </Suspense>
  );
}
