import { routes } from "@/lib/routes";
import type { Route } from "next";
import { BOARD_CLOSED_LABEL } from "@/lib/presentation/application-stage";
import type { PositionPhaseRow } from "@/lib/data/position-phases";
import { cn } from "cn";
import { Check } from "lucide-react";
import Link from "next/link";
import { UNPREPARED_PHASE_LABEL } from "@/lib/presentation/phase";

type PathStation = {
  key: string;
  label: string;
  count: number;
  href: Route;
  /** Phases only: prepared or still to prepare */
  prepared?: boolean;
};

const candidates = (count: number) =>
  count === 1 ? "1 candidato" : `${count} candidati`;

/**
 * The path of a position in its header band: Triage, every phase, Chiuse.
 * Each station is a link (triage and closed to the board, a phase to its
 * preparation) and says how many candidates stand there; a phase also says
 * whether it is ready. Not a progress track: no station is "current".
 */
export function PositionPathTrack({
  positionId,
  phases,
  counts,
  showCounts = true,
}: {
  positionId: string;
  phases: PositionPhaseRow[];
  /** Candidates per board column key (`triage`, `phase:<id>`, `closed`) */
  counts: Record<string, number>;
  /** False for interviewers (independence view rule: no Triage/Chiuse or counts) */
  showCounts?: boolean;
}) {
  const board = routes.position(positionId, "candidati");
  const phaseStations: PathStation[] = phases.map((phase) => ({
    key: `phase:${phase.id}`,
    label: phase.name,
    count: counts[`phase:${phase.id}`] ?? 0,
    href: routes.positionPhase(positionId, phase.id),
    prepared: phase.isPrepared,
  }));
  const stations: PathStation[] = showCounts
    ? [
        { key: "triage", label: "Triage", count: counts.triage ?? 0, href: board },
        ...phaseStations,
        {
          key: "closed",
          label: BOARD_CLOSED_LABEL,
          count: counts.closed ?? 0,
          href: board,
        },
      ]
    : phaseStations;

  if (stations.length === 0) return null;

  return (
    <ol
      aria-label="Percorso della posizione"
      className="grid overflow-x-auto"
      style={{
        gridTemplateColumns: `repeat(${stations.length}, minmax(7rem, 1fr))`,
      }}
    >
      {stations.map((station, index) => {
        const isPhase = station.prepared !== undefined;
        const unprepared = station.prepared === false;

        return (
          <li key={station.key} className="relative flex flex-col min-w-0">
            {index < stations.length - 1 && (
              <span
                aria-hidden
                className="top-[9px] left-[11px] absolute bg-track-rail rounded-full w-full h-1"
              />
            )}
            <Link
              href={station.href}
              title={
                isPhase
                  ? `Apri la preparazione di ${station.label}`
                  : "Vai alla bacheca candidature"
              }
              className="group relative flex flex-col items-start gap-1.5 pr-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span
                aria-hidden
                className={cn(
                  "z-10 flex justify-center items-center border-4 rounded-full size-[22px]",
                  station.prepared === true &&
                    "bg-track-done border-track-done text-white",
                  unprepared && "bg-band border-warning",
                  !isPhase && "bg-band border-track-rail",
                )}
              >
                {station.prepared === true && (
                  <Check className="size-2.5" strokeWidth={4} />
                )}
              </span>
              <span className="max-w-full font-display font-semibold text-heading text-sm truncate group-hover:underline">
                {station.label}
              </span>
              <span className="flex flex-col text-muted-foreground text-xs leading-tight">
                {showCounts && <span>{candidates(station.count)}</span>}
                {isPhase && (
                  <span className={cn(unprepared && "font-medium text-warning")}>
                    {unprepared ? UNPREPARED_PHASE_LABEL : "pronta"}
                  </span>
                )}
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
