import { beforeEach, describe, expect, it, vi } from "vitest";

const cache = vi.hoisted(() => ({
  invalidateApplicationPhaseCacheInRouteHandler: vi.fn(),
  invalidateCandidateCacheInRouteHandler: vi.fn(),
  invalidatePhasePreparationCacheInRouteHandler: vi.fn(),
  invalidatePositionCacheInRouteHandler: vi.fn(),
  invalidateQuizCacheInRouteHandler: vi.fn(),
  invalidateSessionCacheInRouteHandler: vi.fn(),
}));
vi.mock("@/lib/utils/cache-utils", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/utils/cache-utils")>()),
  ...cache,
}));

import { applyInvalidation } from "@/lib/mcp/server";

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
