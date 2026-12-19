import { requireViewer } from "@/lib/auth-server";
import { notFound } from "next/navigation";

/** The viewer of the candidate pages: an Intervistatore does not open them. */
export async function candidateViewer() {
  const viewer = await requireViewer();
  if (viewer.actor === "interviewer") notFound();
  return viewer;
}
