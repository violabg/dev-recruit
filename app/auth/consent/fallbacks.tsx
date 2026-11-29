import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Mirrors the consent card while the request values are read: the title is
 * static, the client name, scopes and account arrive with the request.
 */
export function ConsentSkeleton() {
  return (
    <div className="flex justify-center items-center bg-linear-to-br from-background via-background/95 to-muted/30 p-6 md:p-10 w-full min-h-dvh">
      <div className="w-full max-w-md">
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl">
              Autorizza l&apos;accesso a dev-recruit
            </CardTitle>
            <CardDescription>
              <Skeleton className="mt-1 h-4 w-56" />
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Skeleton className="rounded-lg w-full h-16" />
            <Skeleton className="rounded-lg w-48 h-4" />
            <Skeleton className="rounded-lg w-full h-9" />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
