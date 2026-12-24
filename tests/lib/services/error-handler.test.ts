/**
 * Tests for Error Handler Service
 */
import {
  getUserFriendlyErrorMessage,
  ExerciseErrorCode,
  ExerciseSystemError,
} from "@/lib/services/error-handler";
import { describe, expect, it, vi } from "vitest";

// Mock the logger
vi.mock("@/lib/services/logger", () => ({
  logger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    log: vi.fn(),
  },
}));

// Mock AIErrorCode from ai-service
vi.mock("@/lib/services/ai-service", () => ({
  AIErrorCode: {
    GENERATION_FAILED: "GENERATION_FAILED",
    MODEL_UNAVAILABLE: "MODEL_UNAVAILABLE",
    TIMEOUT: "TIMEOUT",
    RATE_LIMITED: "RATE_LIMITED",
    QUOTA_EXCEEDED: "QUOTA_EXCEEDED",
    INVALID_RESPONSE: "INVALID_RESPONSE",
    CONTENT_FILTERED: "CONTENT_FILTERED",
  },
}));

describe("ExerciseSystemError", () => {
  it("should create error with message and code", () => {
    const error = new ExerciseSystemError(
      "Test error",
      ExerciseErrorCode.INVALID_INPUT
    );

    expect(error.message).toBe("Test error");
    expect(error.code).toBe(ExerciseErrorCode.INVALID_INPUT);
    expect(error.name).toBe("ExerciseSystemError");
    expect(error.context).toBeUndefined();
  });

  it("should create error with context", () => {
    const context = { userId: "123", exerciseId: "456" };
    const error = new ExerciseSystemError(
      "Test error",
      ExerciseErrorCode.EXERCISE_NOT_FOUND,
      context
    );

    expect(error.context).toEqual(context);
  });

  it("should be instanceof Error", () => {
    const error = new ExerciseSystemError("Test", ExerciseErrorCode.INTERNAL_ERROR);

    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(ExerciseSystemError);
  });
});

describe("ExerciseErrorCode", () => {
  it("should have all expected error codes", () => {
    expect(ExerciseErrorCode.INVALID_INPUT).toBe("INVALID_INPUT");
    expect(ExerciseErrorCode.INVALID_EXERCISE_PARAMS).toBe("INVALID_EXERCISE_PARAMS");
    expect(ExerciseErrorCode.UNAUTHORIZED).toBe("UNAUTHORIZED");
    expect(ExerciseErrorCode.POSITION_NOT_FOUND).toBe("POSITION_NOT_FOUND");
    expect(ExerciseErrorCode.EXERCISE_NOT_FOUND).toBe("EXERCISE_NOT_FOUND");
    expect(ExerciseErrorCode.AI_GENERATION_FAILED).toBe("AI_GENERATION_FAILED");
    expect(ExerciseErrorCode.AI_MODEL_UNAVAILABLE).toBe("AI_MODEL_UNAVAILABLE");
    expect(ExerciseErrorCode.DATABASE_ERROR).toBe("DATABASE_ERROR");
    expect(ExerciseErrorCode.INTERNAL_ERROR).toBe("INTERNAL_ERROR");
    expect(ExerciseErrorCode.SERVICE_UNAVAILABLE).toBe("SERVICE_UNAVAILABLE");
    expect(ExerciseErrorCode.TIMEOUT).toBe("TIMEOUT");
    expect(ExerciseErrorCode.RATE_LIMITED).toBe("RATE_LIMITED");
  });
});

describe("getUserFriendlyErrorMessage", () => {
  it("should return Italian message for INVALID_INPUT", () => {
    const error = new ExerciseSystemError("Error", ExerciseErrorCode.INVALID_INPUT);
    expect(getUserFriendlyErrorMessage(error)).toBe(
      "I dati inseriti non sono validi. Controlla e riprova."
    );
  });

  it("should return Italian message for UNAUTHORIZED", () => {
    const error = new ExerciseSystemError("Error", ExerciseErrorCode.UNAUTHORIZED);
    expect(getUserFriendlyErrorMessage(error)).toBe(
      "Non hai i permessi per eseguire questa operazione."
    );
  });

  it("should return Italian message for AI_GENERATION_FAILED", () => {
    const error = new ExerciseSystemError(
      "Error",
      ExerciseErrorCode.AI_GENERATION_FAILED
    );
    expect(getUserFriendlyErrorMessage(error)).toBe(
      "Generazione AI fallita. Riprova tra qualche minuto."
    );
  });

  it("should return Italian message for TIMEOUT", () => {
    const error = new ExerciseSystemError("Error", ExerciseErrorCode.TIMEOUT);
    expect(getUserFriendlyErrorMessage(error)).toBe(
      "L'operazione ha richiesto troppo tempo. Riprova con parametri più semplici."
    );
  });

  it("should return Italian message for RATE_LIMITED", () => {
    const error = new ExerciseSystemError("Error", ExerciseErrorCode.RATE_LIMITED);
    expect(getUserFriendlyErrorMessage(error)).toBe(
      "Troppe richieste. Attendi un minuto prima di riprovare."
    );
  });

  it("should return default message for unknown error code", () => {
    const error = new ExerciseSystemError("Error", "UNKNOWN_CODE" as ExerciseErrorCode);
    expect(getUserFriendlyErrorMessage(error)).toBe(
      "Si è verificato un errore imprevisto."
    );
  });
});
