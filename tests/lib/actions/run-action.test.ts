import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("@/lib/services/logger", () => ({
  logger: { error: vi.fn() },
  aiLogger: { warn: vi.fn(), error: vi.fn() },
}));

import { runAction, UserError } from "@/lib/actions/run-action";
import { AIErrorCode, AIGenerationError } from "@/lib/services/ai/types";
import {
  ExerciseErrorCode,
  ExerciseSystemError,
} from "@/lib/services/error-handler";
import { logger } from "@/lib/services/logger";
import { errorMessage, GENERIC_ERROR, unwrap } from "@/lib/utils/action-result";

describe("runAction", () => {
  it("merges what the body returns into a success result", async () => {
    await expect(runAction("op", async () => ({ id: "1" }))).resolves.toEqual({
      success: true,
      id: "1",
    });
  });

  it("returns a bare success when the body returns nothing", async () => {
    await expect(runAction("op", async () => {})).resolves.toEqual({
      success: true,
    });
  });

  it("shows the message of a UserError", async () => {
    const result = await runAction("op", async () => {
      throw new UserError("Posizione non trovata");
    });

    expect(result).toEqual({ success: false, error: "Posizione non trovata" });
  });

  it("shows the first validation message", async () => {
    const schema = z.object({ title: z.string().min(2, "Titolo troppo corto") });

    const result = await runAction("op", async () => {
      schema.parse({ title: "" });
    });

    expect(result).toEqual({ success: false, error: "Titolo troppo corto" });
  });

  it("translates exercise and AI errors", async () => {
    const exercise = await runAction("op", async () => {
      throw new ExerciseSystemError("internal", ExerciseErrorCode.EXERCISE_NOT_FOUND);
    });
    const ai = await runAction("op", async () => {
      throw new AIGenerationError("internal", AIErrorCode.TIMEOUT);
    });

    expect(exercise).toEqual({
      success: false,
      error: "Esercizio non trovato o accesso negato.",
    });
    expect(ai).toMatchObject({
      success: false,
      error: expect.stringContaining("non ha risposto in tempo"),
    });
  });

  it("reports an expired session", async () => {
    const result = await runAction("op", async () => {
      throw new Error("UNAUTHENTICATED");
    });

    expect(result).toMatchObject({
      success: false,
      error: expect.stringContaining("Sessione scaduta"),
    });
  });

  it("hides and logs unexpected errors", async () => {
    const result = await runAction("saveThing", async () => {
      throw new Error("connection refused at 10.0.0.1");
    });

    expect(logger.error).toHaveBeenCalledWith("saveThing failed", {
      errorCode: expect.stringMatching(/^[0-9A-F]{8}$/),
      error: expect.any(Error),
    });
    const { errorCode } = vi.mocked(logger.error).mock.lastCall![1] as {
      errorCode: string;
    };
    expect(result).toEqual({
      success: false,
      error: `${GENERIC_ERROR} Codice errore: ${errorCode}`,
    });
  });

  it("lets redirects through", async () => {
    const { redirect } = await vi.importActual<
      typeof import("next/navigation")
    >("next/navigation");

    await expect(
      runAction("op", async () => {
        redirect("/dashboard");
      }),
    ).rejects.toMatchObject({
      digest: expect.stringContaining("NEXT_REDIRECT"),
    });
  });
});

describe("unwrap", () => {
  it("returns a successful result", () => {
    expect(unwrap({ success: true as const, id: "1" })).toEqual({
      success: true,
      id: "1",
    });
  });

  it("throws the action's message on failure", () => {
    expect(() =>
      unwrap({ success: false as const, error: "Esercizio non trovato" }),
    ).toThrow("Esercizio non trovato");
  });

  it("throws a generic message when there is no result", () => {
    expect(() => unwrap(undefined)).toThrow(GENERIC_ERROR);
  });
});

describe("errorMessage", () => {
  it("uses the error's message, or the fallback", () => {
    expect(errorMessage(new Error("Dettaglio"))).toBe("Dettaglio");
    expect(errorMessage(null)).toBe(GENERIC_ERROR);
    expect(errorMessage("", "Riprova")).toBe("Riprova");
  });

  it("uses the message of an ActionFailure", () => {
    expect(errorMessage("Candidatura non trovata", "Riprova")).toBe(
      "Candidatura non trovata",
    );
  });
});
