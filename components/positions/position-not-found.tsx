import { buttonVariants } from "@/components/ui/button";
import { routes } from "@/lib/routes";
import { cn } from "cn";
import Link from "next/link";

/** In place of a position that does not exist */
export function PositionNotFound() {
  return (
    <div className="flex flex-col justify-center items-center h-100">
      <p className="font-medium text-lg">Posizione non trovata</p>
      <Link
        href={routes.positions()}
        className={cn(
          "mt-4",
          buttonVariants({ variant: "outline", size: "sm" }),
        )}
      >
        Vai alle posizioni
      </Link>
    </div>
  );
}
