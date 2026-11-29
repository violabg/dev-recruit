import { PositionPhasesEditor } from "@/components/positions/position-phases-editor";
import { getPositionPhases } from "@/lib/data/position-phases";
import { getPositionById } from "@/lib/data/positions";

type Props = {
  params: Promise<{ id: string }>;
};

/** Tab Percorso: the phases of the position, each with its preparation. */
export async function PositionPathContent({ params }: Props) {
  const { id } = await params;
  const [position, phases] = await Promise.all([
    getPositionById(id),
    getPositionPhases(id),
  ]);

  if (!position) return null;

  return <PositionPhasesEditor positionId={position.id} phases={phases} />;
}
