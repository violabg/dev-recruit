/**
 * Tests for the user-management schemas (lib/schemas/user.ts).
 */

import {
  actorTypeSchema,
  authSessionIdSchema,
  banUserSchema,
  buildDisplayName,
  deleteUserSchema,
  provisionDirectoryUserSchema,
  userIdSchema,
} from "@/lib/schemas/user";
import { describe, expect, it } from "vitest";

const VALID_OID = "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d";

function firstMessage(result: { success: boolean; error?: any }): string {
  return result.error.issues[0].message;
}

describe("provisionDirectoryUserSchema", () => {
  it("accepts a valid Entra GUID and actor", () => {
    const result = provisionDirectoryUserSchema.safeParse({
      oid: `  ${VALID_OID.toUpperCase()}  `,
      actor: "owner",
    });

    expect(result.success).toBe(true);
    expect((result as any).data).toEqual({
      oid: VALID_OID.toUpperCase(),
      actor: "owner",
    });
  });

  it("refuses a malformed GUID", () => {
    const result = provisionDirectoryUserSchema.safeParse({
      oid: "not-a-guid",
      actor: "interviewer",
    });

    expect(result.success).toBe(false);
    expect(firstMessage(result as any)).toBe("Dipendente Spindox non valido");
  });

  it("refuses an unknown actor", () => {
    const result = provisionDirectoryUserSchema.safeParse({
      oid: VALID_OID,
      actor: "boss",
    });

    expect(result.success).toBe(false);
    expect(firstMessage(result as any)).toBe("Attore non valido");
  });
});

describe("banUserSchema", () => {
  it("refuses a reason shorter than 3 characters after trimming", () => {
    const result = banUserSchema.safeParse({ reason: "  ab " });

    expect(result.success).toBe(false);
    expect(firstMessage(result as any)).toBe(
      "Indica il motivo del blocco (almeno 3 caratteri)",
    );
  });

  it("accepts a 3-character reason", () => {
    const result = banUserSchema.safeParse({ reason: "abc" });

    expect(result.success).toBe(true);
    expect((result as any).data?.reason).toBe("abc");
  });

  it("refuses a reason longer than 500 characters", () => {
    const result = banUserSchema.safeParse({ reason: "a".repeat(501) });

    expect(result.success).toBe(false);
    expect(firstMessage(result as any)).toBe(
      "Il motivo può avere al massimo 500 caratteri",
    );
  });
});

describe("actorTypeSchema", () => {
  it("accepts the three actors only", () => {
    expect(actorTypeSchema.safeParse("owner").success).toBe(true);
    expect(actorTypeSchema.safeParse("interviewer").success).toBe(true);
    expect(actorTypeSchema.safeParse("admin").success).toBe(true);
    expect(actorTypeSchema.safeParse("user").success).toBe(false);
  });
});

describe("id schemas", () => {
  it("rejects empty user and session ids", () => {
    expect(userIdSchema.safeParse("  ").success).toBe(false);
    expect(authSessionIdSchema.safeParse("").success).toBe(false);
  });
});

describe("deleteUserSchema", () => {
  it("accepts missing or non-empty recipient ids and rejects blanks", () => {
    expect(deleteUserSchema.safeParse({}).success).toBe(true);
    expect(
      deleteUserSchema.safeParse({ reassignToUserId: "admin-1" }).success,
    ).toBe(true);
    expect(
      deleteUserSchema.safeParse({ reassignToUserId: "   " }).success,
    ).toBe(false);
  });
});

describe("buildDisplayName", () => {
  it("joins the trimmed names", () => {
    expect(buildDisplayName(" Anna ", " Rossi ")).toBe("Anna Rossi");
  });
});
