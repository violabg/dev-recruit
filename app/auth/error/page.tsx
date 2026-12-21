import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { oauthErrorMessage } from "@/lib/utils/auth-errors";
import Link from "next/link";
import { Suspense } from "react";

type ErrorSearchParams = Promise<{ error?: string }>;

export default function Page({
  searchParams,
}: {
  searchParams: ErrorSearchParams;
}) {
  return (
    <div className="flex justify-center items-center p-6 md:p-10 w-full min-h-dvh">
      <div className="w-full max-w-sm">
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="font-title font-normal text-2xl">
                Accesso non riuscito
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <Suspense
                fallback={
                  <div className="flex items-center h-5">
                    <Skeleton className="w-56 h-3.5" />
                  </div>
                }
              >
                <ErrorCode searchParams={searchParams} />
              </Suspense>
              <Link
                href="/auth/login"
                className={buttonVariants({ variant: "outline", className: "w-full" })}
              >
                Torna all&apos;accesso
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

async function ErrorCode({ searchParams }: { searchParams: ErrorSearchParams }) {
  const params = await searchParams;
  return (
    <p className="text-muted-foreground text-sm">
      {oauthErrorMessage(params?.error)}
    </p>
  );
}
