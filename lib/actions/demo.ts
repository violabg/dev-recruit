"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { requireSignedInAdmin } from "@/lib/auth-server";
import {
  inspectHrDemoState,
  resetHrDemoScenario,
  type HrDemoHealth,
  type HrDemoResetSummary,
} from "@/lib/demo/hr-demo-scenario";
import { isPocMode, POC_USER_COOKIE } from "@/lib/poc";
import prisma from "@/lib/prisma";
import type { ActionResult } from "@/lib/utils/action-result";
import { runAction, UserError } from "./run-action";

const ALLOWED_DEMO_EMAILS = new Set([
  "anna.conti@example.com",
  "marco.rossi@example.com",
  "giulia.bianchi@example.com",
  "luca.ferri@example.com",
]);

function setPocCookie(cookieStore: Awaited<ReturnType<typeof cookies>>, userId: string) {
  cookieStore.set(POC_USER_COOKIE, userId, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 30,
  });
}

function assertPocMode() {
  if (!isPocMode()) {
    throw new UserError("Funzionalità disponibile solo nella modalità POC.");
  }
}

export async function checkHrDemoHealthAction(): Promise<
  ActionResult<HrDemoHealth>
> {
  return runAction("checkHrDemoHealthAction", async () => {
    await requireSignedInAdmin();
    assertPocMode();
    return inspectHrDemoState(prisma);
  });
}

export async function resetHrDemoAction(): Promise<
  ActionResult<HrDemoResetSummary & { health: HrDemoHealth }>
> {
  return runAction("resetHrDemoAction", async () => {
    await requireSignedInAdmin();
    assertPocMode();

    const summary = await resetHrDemoScenario(prisma);

    // Return the POC user selector to Anna Conti (Responsabile) for a fresh start.
    setPocCookie(await cookies(), summary.ownerId);

    revalidatePath("/dashboard", "layout");
    revalidatePath("/recruiting", "layout");
    revalidatePath("/demo");

    const health = await inspectHrDemoState(prisma);
    return { ...summary, health };
  });
}

export async function switchDemoPersonaAction(
  email: string,
): Promise<ActionResult<{ id: string; name: string; actor: string }>> {
  return runAction("switchDemoPersonaAction", async () => {
    await requireSignedInAdmin();
    assertPocMode();

    const normalized = email.trim().toLowerCase();
    if (!ALLOWED_DEMO_EMAILS.has(normalized)) {
      throw new UserError("Profilo demo non valido.");
    }

    const user = await prisma.user.findUnique({
      where: { email: normalized },
      select: { id: true, name: true, actor: true, banned: true },
    });

    if (!user || user.banned) {
      throw new UserError("Utente demo non disponibile.");
    }

    setPocCookie(await cookies(), user.id);

    revalidatePath("/dashboard", "layout");
    return { id: user.id, name: user.name, actor: user.actor };
  });
}
