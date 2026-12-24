import { getCurrentUser } from "@/lib/auth-server";
import { or } from "@prisma/orm-postgres/orm-client";
import { db } from "@/lib/db";
import { containsPattern } from "@/lib/db-query";
import { fullName } from "@/lib/presentation/person";
import { POSITION_STATUS_PRESENTATION } from "@/lib/presentation/position-status";
import { routes } from "@/lib/routes";
import { formatDateTime } from "@/lib/utils/dates";
import { NextRequest, NextResponse } from "next/server";

export type CommandSearchItem = {
  id: string;
  kind: "position" | "candidate" | "session";
  label: string;
  subtitle: string;
  href: string;
};

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Non autenticato" }, { status: 401 });
  }

  const raw = request.nextUrl.searchParams.get("q") ?? "";
  const q = raw.trim().slice(0, 80);
  if (q.length < 2) {
    return NextResponse.json({ items: [] satisfies CommandSearchItem[] });
  }

  const isInterviewer = user.actor === "interviewer";

  const [positions, candidates, sessions] = await Promise.all([
    db.orm.public.Position.where((p) => p.title.ilike(containsPattern(q)))
      .select("id", "title", "status")
      .orderBy((p) => p.createdAt.desc())
      .limit(5)
      .all(),
    isInterviewer
      ? Promise.resolve([])
      : db.orm.public.Candidate.where((c) =>
          or(
            c.firstName.ilike(containsPattern(q)),
            c.lastName.ilike(containsPattern(q)),
            c.email.ilike(containsPattern(q)),
          ),
        )
          .select("id", "firstName", "lastName", "email")
          .orderBy((c) => c.createdAt.desc())
          .limit(5)
          .all(),
    db.orm.public.PhaseSession.where((s) =>
      s.status.in(["scheduled", "in_progress"]),
    )
      .with(
        (q) =>
          isInterviewer &&
          q.where((s) => s.interviewers.some({ userId: user.id })),
      )
      .where((s) =>
        s.applicationPhase.some((p) =>
          p.application.some((a) =>
            or(
              a.candidate.some((c) =>
                or(
                  c.firstName.ilike(containsPattern(q)),
                  c.lastName.ilike(containsPattern(q)),
                ),
              ),
              a.position.some((p) => p.title.ilike(containsPattern(q))),
            ),
          ),
        ),
      )
      .select("id", "scheduledAt")
      .include("applicationPhase", (p) =>
        p
          .select("id")
          .include("positionPhase", (p) => p.select("name"))
          .include("application", (a) =>
            a
              .select("id")
              .include("candidate", (c) => c.select("firstName", "lastName"))
              .include("position", (p) => p.select("title")),
          ),
      )
      .orderBy((s) => s.scheduledAt.asc())
      .limit(5)
      .all(),
  ]);

  const items: CommandSearchItem[] = [
    ...positions.map((position) => ({
      id: `position:${position.id}`,
      kind: "position" as const,
      label: position.title,
      subtitle: POSITION_STATUS_PRESENTATION[position.status].label,
      href: routes.position(position.id),
    })),
    ...candidates.map((candidate) => ({
      id: `candidate:${candidate.id}`,
      kind: "candidate" as const,
      label: fullName(candidate),
      subtitle: candidate.email,
      href: routes.candidate(candidate.id),
    })),
    ...sessions.map((session) => ({
      id: `session:${session.id}`,
      kind: "session" as const,
      label: `${fullName(session.applicationPhase.application.candidate)} · ${session.applicationPhase.positionPhase.name}`,
      subtitle: `${session.applicationPhase.application.position.title} · ${formatDateTime(session.scheduledAt)}`,
      href: routes.session(session.id),
    })),
  ];

  return NextResponse.json({ items });
}
