import { beforeEach, describe, expect, it, vi } from "vitest";

const cache = vi.hoisted(() => ({
  invalidateApplicationPhaseCacheInRouteHandler: vi.fn(),
  invalidateCandidateCacheInRouteHandler: vi.fn(),
  invalidatePhasePreparationCacheInRouteHandler: vi.fn(),
  invalidatePositionCacheInRouteHandler: vi.fn(),
  invalidateExerciseCacheInRouteHandler: vi.fn(),
  invalidateSessionCacheInRouteHandler: vi.fn(),
}));
vi.mock("@/lib/utils/cache-utils", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/utils/cache-utils")>()),
  ...cache,
}));

const audit = vi.hoisted(() => ({ recordMcpAudit: vi.fn() }));
vi.mock("@/lib/mcp/audit", () => audit);
vi.mock("@/lib/mcp/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ allowed: true })),
  clientIp: vi.fn(),
}));
vi.mock("@/lib/services/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

import type { McpActor } from "@/lib/mcp/auth";
import { applyInvalidation, GENERIC_ERROR, runTool } from "@/lib/mcp/server";
import type { McpToolDefinition } from "@/lib/mcp/tools/types";
import { AIErrorCode, AIGenerationError } from "@/lib/services/ai/types";
import {
  ExerciseErrorCode,
  ExerciseSystemError,
} from "@/lib/services/error-handler";
import { UserError } from "@/lib/services/user-error";
import { z } from "zod";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("applyInvalidation", () => {
  const ref = {
    applicationId: "app-1",
    candidateId: "cand-1",
    positionId: "pos-1",
    applicationPhaseId: "ap-1",
  };

  it("routes a preparation save to the preparation helper", () => {
    applyInvalidation({ kind: "phase_preparation", positionId: "pos-1", positionPhaseId: "ph-1" });
    expect(cache.invalidatePhasePreparationCacheInRouteHandler).toHaveBeenCalledWith("pos-1", "ph-1");
  });

  it("routes a session write to the session helper", () => {
    applyInvalidation({ kind: "session", sessionId: "sess-1", ...ref });
    expect(cache.invalidateSessionCacheInRouteHandler).toHaveBeenCalledWith({
      sessionId: "sess-1",
      ...ref,
    });
  });

  it("routes an application phase change to its helper", () => {
    applyInvalidation({ kind: "application_phase", ...ref });
    expect(cache.invalidateApplicationPhaseCacheInRouteHandler).toHaveBeenCalledWith(ref);
  });
});

describe("runTool error mapping", () => {
  const actor = {
    userId: "user-1",
    clientId: "client-1",
    scopes: ["positions:read"],
  } as unknown as McpActor;

  const toolThrowing = (error: unknown) =>
    ({
      name: "test_tool",
      scope: "positions:read",
      inputSchema: z.object({}),
      handler: async () => {
        throw error;
      },
    }) as unknown as McpToolDefinition;

  it("keeps the message of a UserError", async () => {
    const result = await runTool(toolThrowing(new UserError("Posizione chiusa")), actor, {});
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toBe("Posizione chiusa");
  });

  it("maps an AI failure to an Italian message without provider detail", async () => {
    const error = new AIGenerationError(
      "groq 503: upstream secret detail",
      AIErrorCode.TIMEOUT,
    );
    const result = await runTool(toolThrowing(error), actor, {});
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toBe(
      "Il servizio AI non ha risposto in tempo. Riprova.",
    );
    expect(result.content[0].text).not.toContain("groq");
    expect(audit.recordMcpAudit).toHaveBeenCalledWith(
      expect.objectContaining({ status: "error", summary: "ai_error: TIMEOUT" }),
    );
  });

  it("maps an exhausted AI quota to a retry message", async () => {
    const error = new AIGenerationError("quota", AIErrorCode.QUOTA_EXCEEDED);
    const result = await runTool(toolThrowing(error), actor, {});
    expect(result.content[0].text).toContain("Limite di richieste");
  });

  it("maps an ExerciseSystemError to its friendly message", async () => {
    const error = new ExerciseSystemError(
      "prisma P2002 at table exercises",
      ExerciseErrorCode.EXERCISE_NOT_FOUND,
    );
    const result = await runTool(toolThrowing(error), actor, {});
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toBe("Esercizio non trovato o accesso negato.");
  });

  it("keeps the generic text for an unknown error", async () => {
    const result = await runTool(toolThrowing(new Error("boom")), actor, {});
    expect(result.content[0].text).toBe(GENERIC_ERROR);
  });
});
