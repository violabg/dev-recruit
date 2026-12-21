import { LoginForm } from "@/components/auth/login-form";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Suspense } from "react";

type LoginSearchParams = Promise<{
  error?: string;
  callbackUrl?: string;
}>;

function sanitizeCallbackUrl(raw: string | undefined): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) {
    return "/dashboard";
  }
  try {
    const parsed = new URL(raw, "http://localhost");
    if (parsed.origin !== "http://localhost") {
      return "/dashboard";
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return "/dashboard";
  }
}

async function LoginCard({ searchParams }: { searchParams: LoginSearchParams }) {
  const params = await searchParams;
  return (
    <LoginForm
      errorCode={params.error}
      callbackUrl={sanitizeCallbackUrl(params.callbackUrl)}
    />
  );
}

export default function Page({
  searchParams,
}: {
  searchParams: LoginSearchParams;
}) {
  return (
    <div className="flex justify-center items-center bg-linear-to-br from-background via-background/95 to-muted/30 p-6 md:p-10 w-full min-h-dvh">
      <div className="w-full max-w-sm">
        <Suspense
          fallback={
            <Card>
              <CardHeader>
                <CardTitle className="font-title font-normal text-2xl">
                  Accedi
                </CardTitle>
                <CardDescription>
                  Usa il tuo account aziendale Spindox per accedere a DevRecruit
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <Skeleton className="h-9 w-full rounded-md" />
                <p className="text-muted-foreground text-xs text-center">
                  Al primo accesso entri come Intervistatore. Per richiedere il
                  ruolo Responsabile o Amministratore contatta un
                  amministratore.
                </p>
              </CardContent>
            </Card>
          }
        >
          <LoginCard searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}
