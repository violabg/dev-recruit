import { PositionPhasesEditor } from "@/components/positions/position-phases-editor";
import { requireViewer } from "@/lib/auth-server";
import { getPositionPhases } from "@/lib/data/position-phases";
import { getPositionById } from "@/lib/data/positions";

type Props = {
  params: Promise<{ id: string }>;
};

/** Tab Percorso: the phases of the position, each with its preparation. */
export async function PositionPathContent({ params }: Props) {
  const { id } = await params;
  const [position, phases, user] = await Promise.all([
    getPositionById(id),
    getPositionPhases(id),
    requireViewer(),
  ]);

  if (!position) return null;

  return (
    <PositionPhasesEditor
      positionId={position.id}
      phases={phases}
      positionStatus={position.status}
      readOnly={user.actor === "interviewer"}
    />
  );
}
