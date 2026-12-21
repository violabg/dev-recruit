import PageHeader from "@/components/page-header";
import { AccountInfo } from "@/components/profile/account-info";
import { TextSkeleton } from "@/components/skeletons";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { getProfile } from "@/lib/data/profile";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

function ProfileSkeleton() {
  const infoRows = [
    "Email",
    "Ruolo in DevRecruit",
    "Ruolo aziendale",
    "Dipartimento",
    "Account creato",
    "Ultimo accesso",
  ];
  return (
    <div className="flex flex-col gap-6 mx-auto w-full max-w-2xl">
      <PageHeader
        title="Profilo"
        description="Dettagli del tuo account aziendale"
      />

      <Card>
        <CardHeader>
          <CardTitle>Informazioni Account</CardTitle>
          <CardDescription>
            Dati sincronizzati dal tuo account aziendale Microsoft Entra ID
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <div className="flex items-center gap-4">
            <Skeleton className="rounded-full size-8" />
            <div className="flex flex-col gap-1">
              <TextSkeleton lineClassName="h-7" className="w-40 h-5" />
              <TextSkeleton className="w-24" />
            </div>
          </div>
          <Separator />
          <div className="flex flex-col gap-3">
            {infoRows.map((label) => (
              <div key={label}>
                <h4 className="font-medium text-sm">{label}</h4>
                <TextSkeleton className="w-40" />
              </div>
            ))}
          </div>
          <Separator />
          <div className="flex flex-col gap-3">
            <h4 className="font-medium text-sm">Azioni Account</h4>
            <div className="flex flex-col gap-2">
              <Skeleton className="rounded-lg w-full h-8" />
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

async function ProfileContent() {
  await connection();
  const { user, error } = await getProfile();

  if (error || !user) {
    redirect("/auth/login");
  }

  return (
    <div className="flex flex-col gap-6 mx-auto w-full max-w-2xl">
      <PageHeader
        title="Profilo"
        description="Dettagli del tuo account aziendale"
      />

      <AccountInfo user={user} />
    </div>
  );
}

export default async function ProfilePage() {
  return (
    <Suspense fallback={<ProfileSkeleton />}>
      <ProfileContent />
    </Suspense>
  );
}
