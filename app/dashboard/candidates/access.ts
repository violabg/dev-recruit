import { getCurrentUser } from "@/lib/auth-server";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";

export const candidateViewer = cache(async () => {
  await connection();
  const viewer = await getCurrentUser();
  if (!viewer || viewer.actor === "interviewer") notFound();
  return viewer;
});
