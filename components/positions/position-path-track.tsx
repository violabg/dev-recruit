import { routes } from "@/lib/routes";
import type { Route } from "next";
import { BOARD_CLOSED_LABEL } from "@/lib/presentation/application-stage";
import type { PositionPhaseRow } from "@/lib/data/position-phases";
import { cn } from "cn";
import { Check } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { TextSkeleton } from "@/components/skeletons";
import { UNPREPARED_PHASE_LABEL } from "@/lib/presentation/phase";

type PathStation = {
  key: string;
  label: string;
  /** Shown under the name; `null` while the candidates are read */
  count?: number | null;
  href: Route;
  /** Phases only: prepared or still to prepare */
  prepared?: boolean;
};

const candidates = (count: number) =>
  count === 1 ? "1 candidato" : `${count} candidati`;

function phaseStation(positionId: string, phase: PositionPhaseRow): PathStation {
  return {
    key: `phase:${phase.id}`,
    label: phase.name,
    href: routes.positionPhase(positionId, phase.id),
    prepared: phase.isPrepared,
  };
}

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
  const phaseStations = phases.map((phase) => phaseStation(positionId, phase));
  if (!showCounts) {
    if (phaseStations.length === 0) return null;
    return (
      <PathRail columns={phaseStations.length}>
        {phaseStations.map((station, index) => (
          <Station
            key={station.key}
            station={station}
            isLast={index === phaseStations.length - 1}
          />
        ))}
      </PathRail>
    );
  }

  const board = routes.position(positionId, "candidati");
  const stations: PathStation[] = [
    { key: "triage", label: "Triage", href: board },
    ...phaseStations,
    { key: "closed", label: BOARD_CLOSED_LABEL, href: board },
  ];

  return (
    <PathRail columns={stations.length}>
      {stations.map((station, index) => (
        <Station
          key={station.key}
          station={{ ...station, count: counts[station.key] ?? 0 }}
          isLast={index === stations.length - 1}
        />
      ))}
    </PathRail>
  );
}

/**
 * The same path before the viewer is known: the real phases, with
 * placeholders for what an interviewer must not see (the two ends and the
 * counts).
 */
export function PositionPathTrackPending({
  positionId,
  phases,
}: {
  positionId: string;
  phases: PositionPhaseRow[];
}) {
  return (
    <PathRail columns={phases.length + 2}>
      <StationPlaceholder />
      {phases.map((phase) => (
        <Station
          key={phase.id}
          station={{ ...phaseStation(positionId, phase), count: null }}
        />
      ))}
      <StationPlaceholder isLast />
    </PathRail>
  );
}

function PathRail({
  columns,
  children,
}: {
  columns: number;
  children: ReactNode;
}) {
  return (
    <ol
      aria-label="Percorso della posizione"
      className="grid overflow-x-auto"
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(7rem, 1fr))` }}
    >
      {children}
    </ol>
  );
}

/** The stretch of rail from a station to the next one. */
function RailSegment() {
  return (
    <span
      aria-hidden
      className="top-[9px] left-[11px] absolute bg-track-rail rounded-full w-full h-1"
    />
  );
}

function StationPlaceholder({ isLast = false }: { isLast?: boolean }) {
  return (
    <li
      aria-hidden
      className="relative flex flex-col items-start gap-1.5 min-w-0"
    >
      {!isLast && <RailSegment />}
      <span className="z-10 bg-band border-4 border-track-rail rounded-full size-[22px]" />
      <TextSkeleton className="w-16" />
      <TextSkeleton lineClassName="h-[15px]" className="w-16 h-3" />
    </li>
  );
}

function Station({
  station,
  isLast = false,
}: {
  station: PathStation;
  isLast?: boolean;
}) {
  const isPhase = station.prepared !== undefined;
  const unprepared = station.prepared === false;

  return (
    <li className="relative flex flex-col min-w-0">
      {!isLast && <RailSegment />}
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
          {station.count === null && (
            <TextSkeleton lineClassName="h-[15px]" className="w-16 h-3" />
          )}
          {typeof station.count === "number" && (
            <span>{candidates(station.count)}</span>
          )}
          {isPhase && (
            <span className={cn(unprepared && "font-medium text-warning")}>
              {unprepared ? UNPREPARED_PHASE_LABEL : "pronta"}
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}
