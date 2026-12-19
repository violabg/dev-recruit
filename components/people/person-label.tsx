import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "cn";

/** A person's name, or "tu" when it is the viewer. */
export function personName(
  person: { id: string; name: string },
  viewerId: string,
): string {
  return viewerId && person.id === viewerId ? "tu" : person.name;
}

/** Names of a list of people, the viewer shown as "tu". */
export function peopleNames(
  people: { id: string; name: string }[],
  viewerId: string,
): string {
  return people.map((person) => personName(person, viewerId)).join(", ");
}

/**
 * "Responsabile: Nome" (or "Responsabile: tu"): the person who decides on a
 * position, shown the same way on every page.
 */
export function ResponsibleLabel({
  owner,
  viewerId,
  className,
}: {
  owner: { id: string; name: string };
  viewerId: string;
  className?: string;
}) {
  return (
    <span className={cn("text-muted-foreground", className)}>
      Responsabile:{" "}
      <span className="font-medium text-foreground">
        {personName(owner, viewerId)}
      </span>
    </span>
  );
}

/** Mirrors ResponsibleLabel while the viewer is read: the name or "tu". */
export function ResponsibleLabelSkeleton({
  className,
}: {
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-muted-foreground",
        className,
      )}
    >
      Responsabile: <Skeleton className="w-24 h-3.5" />
    </span>
  );
}

/**
 * "Tocca a Anna Conti · triage", the viewer as "te" ("Tocca a te ·
 * riscontro"): who acts next on an application.
 */
export function turnLabel(
  turn: { people: { id: string; name: string }[]; action: string },
  viewerId: string,
): string {
  const names = turn.people
    .map((person) =>
      viewerId && person.id === viewerId ? "te" : person.name,
    )
    .join(", ");
  return `Tocca a ${names || "nessuno"} · ${turn.action}`;
}
