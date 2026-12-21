import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import prisma from "@/lib/prisma";
import {
  isMicrosoftDirectoryConfigured,
  searchDirectoryEmployees,
  type DirectorySearchResult,
} from "@/lib/services/microsoft-directory";
import { authLogger } from "@/lib/services/logger";

const NO_STORE_HEADERS = { "Cache-Control": "private, no-store" };

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Autenticazione richiesta" },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  if (user.actor === "interviewer") {
    return NextResponse.json(
      { error: "Operazione non consentita" },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  const query = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (query.length < 2) {
    return NextResponse.json(
      { users: [] satisfies DirectorySearchResult[] },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  }

  if (!isMicrosoftDirectoryConfigured()) {
    return NextResponse.json(
      { error: "Directory aziendale non configurata" },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const employees = await searchDirectoryEmployees(query, 20);
    const accounts = employees.length
      ? await prisma.account.findMany({
          where: {
            providerId: "microsoft",
            accountId: { in: employees.map((employee) => employee.oid) },
          },
          select: {
            accountId: true,
            user: { select: { id: true, actor: true, banned: true } },
          },
        })
      : [];

    const byOid = new Map(
      accounts.map((account) => [account.accountId, account.user]),
    );

    const users: DirectorySearchResult[] = employees.map((employee) => {
      const local = byOid.get(employee.oid);
      return {
        ...employee,
        localUserId: local?.id ?? null,
        actor: local?.actor ?? null,
        banned: local?.banned === true,
      };
    });

    return NextResponse.json(
      { users },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    authLogger.error("Directory search route failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Impossibile cercare nella directory Spindox" },
      { status: 502, headers: NO_STORE_HEADERS },
    );
  }
}
