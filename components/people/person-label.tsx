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
