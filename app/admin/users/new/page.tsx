import PageHeader from "@/components/page-header";
import { SECTIONS } from "@/components/dashboard/sections";
import { Card, CardContent } from "@/components/ui/card";
import { AddDirectoryUserForm } from "@/components/users/add-directory-user-form";
import { requireAdminPage } from "@/lib/auth-server";
import { sectionTrail } from "@/components/breadcrumbs";
import { connection } from "next/server";
import { Suspense } from "react";
import { CreateUserSkeleton } from "../fallbacks";

async function NewUserContent() {
  await connection();
  await requireAdminPage();

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title="Aggiungi da Spindox"
        description="Cerca un dipendente aziendale e assegna il suo ruolo nell'app"
        breadcrumbs={sectionTrail(SECTIONS.users, {
          label: "Aggiungi da Spindox",
        })}
      />
      <Card>
        <CardContent>
          <AddDirectoryUserForm />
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
