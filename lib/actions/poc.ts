"use server";

import { routes } from "../routes";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireSignedInAdmin } from "@/lib/auth-server";
import { isPocMode, POC_USER_COOKIE } from "@/lib/poc";
import prisma from "@/lib/prisma";
import { userIdSchema } from "@/lib/schemas/user";
import type { ActionResult } from "@/lib/utils/action-result";
import { runAction, UserError } from "./run-action";

/**
 * Switches who the app acts as: writes the selected user id in the cookie the
 * POC identity reads, then sends the person to the home of the new actor.
 * It stores no data about the flow (O8, D4, D9).
 */
export async function selectPocUserAction(
  userId: string,
): Promise<ActionResult | void> {
  return runAction("selectPocUserAction", async () => {
    await requireSignedInAdmin();
    const id = userIdSchema.parse(userId);

    if (!isPocMode()) {
      throw new UserError(
        "Selettore utente disponibile solo nella modalità POC",
      );
    }

    const user = await prisma.user.findUnique({
      where: { id },
      select: { id: true, actor: true, banned: true },
    });

    if (!user || user.banned) {
      throw new UserError("Utente non disponibile");
    }

    (await cookies()).set(POC_USER_COOKIE, user.id, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 30,
    });

    redirect(user.actor === "admin" ? routes.admin.home() : routes.home());
  });
}
