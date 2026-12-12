import { getCurrentUser } from "@/lib/auth-server";
import prisma from "@/lib/prisma";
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
    prisma.position.findMany({
      where: {
        title: { contains: q, mode: "insensitive" },
      },
      select: {
        id: true,
        title: true,
        status: true,
      },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    isInterviewer
      ? Promise.resolve([])
      : prisma.candidate.findMany({
          where: {
            OR: [
              { firstName: { contains: q, mode: "insensitive" } },
              { lastName: { contains: q, mode: "insensitive" } },
              { email: { contains: q, mode: "insensitive" } },
            ],
          },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          },
          orderBy: { createdAt: "desc" },
          take: 5,
        }),
    prisma.phaseSession.findMany({
      where: {
        status: { in: ["scheduled", "in_progress"] },
        ...(isInterviewer
          ? { interviewers: { some: { userId: user.id } } }
          : {}),
        OR: [
          {
            applicationPhase: {
              application: {
                candidate: {
                  OR: [
                    { firstName: { contains: q, mode: "insensitive" } },
                    { lastName: { contains: q, mode: "insensitive" } },
                  ],
                },
              },
            },
          },
          {
            applicationPhase: {
              application: {
                position: {
                  title: { contains: q, mode: "insensitive" },
                },
              },
            },
          },
        ],
      },
      select: {
        id: true,
        scheduledAt: true,
        applicationPhase: {
          select: {
            positionPhase: { select: { name: true } },
            application: {
              select: {
                candidate: { select: { firstName: true, lastName: true } },
                position: { select: { title: true } },
              },
            },
          },
        },
      },
      orderBy: { scheduledAt: "asc" },
      take: 5,
    }),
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
