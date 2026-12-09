/**
 * Tests for the position schemas
 */

import {
  POSITION_STATUS_VALUES,
  positionCreateSchema,
  positionDescriptionSchema,
  positionEditSchema,
  positionFormSchema,
  positionStatusSchema,
  updatePositionStatusSchema,
} from "@/lib/schemas/position";
import { describe, expect, it } from "vitest";

describe("positionStatusSchema", () => {
  it("lists draft, open and closed", () => {
    expect(POSITION_STATUS_VALUES).toEqual(["draft", "open", "closed"]);
  });

  it.each(["draft", "open", "closed"])("accepts %s", (status) => {
    expect(positionStatusSchema.parse(status)).toBe(status);
  });

  it("refuses an unknown status with the Italian message", () => {
    const result = positionStatusSchema.safeParse("archived");
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe(
      "Stato della posizione non valido",
    );
  });
});

describe("updatePositionStatusSchema", () => {
  it("accepts a position id and a status", () => {
    expect(
      updatePositionStatusSchema.parse({ positionId: "p1", status: "closed" }),
    ).toEqual({ positionId: "p1", status: "closed" });
  });

  it("refuses a missing position id", () => {
    expect(
      updatePositionStatusSchema.safeParse({ positionId: "", status: "open" })
        .success,
    ).toBe(false);
  });

  it("refuses an unknown status", () => {
    expect(
      updatePositionStatusSchema.safeParse({ positionId: "p1", status: "x" })
        .success,
    ).toBe(false);
  });
});

describe("positionCreateSchema: the four creation fields", () => {
  const valid = {
    title: "  Backend Developer  ",
    description: "API e integrazioni",
    engagementType: "external" as const,
    pathTemplateId: "tpl-1",
  };

  it("accepts title, description, engagement type and path model", () => {
    expect(positionCreateSchema.parse(valid)).toEqual({
      title: "Backend Developer",
      description: "API e integrazioni",
      engagementType: "external",
      pathTemplateId: "tpl-1",
    });
  });

  it("accepts an optional owner", () => {
    expect(
      positionCreateSchema.parse({ ...valid, ownerId: "owner-1" }),
    ).toMatchObject({ ownerId: "owner-1" });
  });

  it("strips experience level, skills and every other extra field", () => {
    const parsed = positionCreateSchema.parse({
      ...valid,
      experienceLevel: "senior",
      skills: ["React"],
      status: "open",
    } as never);

    expect(parsed).not.toHaveProperty("experienceLevel");
    expect(parsed).not.toHaveProperty("skills");
    expect(parsed).not.toHaveProperty("status");
  });

  it("refuses a short title with the Italian message", () => {
    const result = positionCreateSchema.safeParse({ ...valid, title: "A" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe(
      "Il titolo deve avere almeno 2 caratteri",
    );
  });

  it("accepts a missing or empty path model to build phases from scratch", () => {
    const empty = positionCreateSchema.parse({
      ...valid,
      pathTemplateId: "",
    });
    expect(empty.pathTemplateId).toBeUndefined();

    const omitted = positionCreateSchema.parse({
      title: valid.title,
      description: valid.description,
      engagementType: valid.engagementType,
    });
    expect(omitted.pathTemplateId).toBeUndefined();
  });

  it("refuses an unknown engagement type", () => {
    expect(
      positionCreateSchema.safeParse({ ...valid, engagementType: "unknown" })
        .success,
    ).toBe(false);
  });
});

describe("positionFormSchema: the draft form of the MCP widget", () => {
  it("requires title, description, level and skills", () => {
    expect(
      positionFormSchema.safeParse({
        title: "Senior Developer",
        description: "We are looking for a senior developer",
        experienceLevel: "senior",
        skills: ["React", "TypeScript"],
      }).success,
    ).toBe(true);
  });

  it("accepts optional soft skills and contract type", () => {
    const result = positionFormSchema.safeParse({
      title: "Developer",
      description: "Description here",
      experienceLevel: "mid",
      skills: ["JavaScript"],
      softSkills: ["Communication", "Teamwork"],
      contractType: "full-time",
    });
    expect(result.success).toBe(true);
  });

  it("refuses a short title with the Italian message", () => {
    const result = positionFormSchema.safeParse({
      title: "A",
      description: "Description",
      experienceLevel: "mid",
      skills: ["React"],
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe(
      "Il titolo deve contenere almeno 2 caratteri.",
    );
  });

  it("refuses an empty experience level with the Italian message", () => {
    const result = positionFormSchema.safeParse({
      title: "Developer",
      description: "Description",
      experienceLevel: "",
      skills: ["React"],
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe(
      "Seleziona un livello di esperienza.",
    );
  });

  it("refuses an empty skills array with the Italian message", () => {
    const result = positionFormSchema.safeParse({
      title: "Developer",
      description: "Description",
      experienceLevel: "mid",
      skills: [],
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe(
      "Seleziona almeno una competenza.",
    );
  });

  it("drops a status sent with the form", () => {
    const parsed = positionFormSchema.parse({
      title: "Developer",
      description: "Description",
      experienceLevel: "senior",
      skills: ["React"],
      status: "open",
    } as never);
    expect(parsed).not.toHaveProperty("status");
  });
});

describe("positionEditSchema: the edit form", () => {
  const minimal = {
    title: "Backend Developer",
    description: "API e integrazioni",
    ownerId: "owner-1",
  };

  it("requires the owner with the Italian message", () => {
    expect(
      positionEditSchema.safeParse({
        title: "Backend Developer",
        description: "API e integrazioni",
      }).success,
    ).toBe(false);

    const result = positionEditSchema.safeParse({
      title: "Backend Developer",
      description: "API e integrazioni",
      ownerId: "",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe("Scegli un responsabile");
  });

  it("accepts the minimal input without any extended field", () => {
    expect(positionEditSchema.parse(minimal)).toEqual({
      title: "Backend Developer",
      description: "API e integrazioni",
      ownerId: "owner-1",
    });
  });

  it("accepts every optional extended field", () => {
    const parsed = positionEditSchema.parse({
      ...minimal,
      engagementType: "external",
      experienceLevel: "senior",
      skills: ["React", "TypeScript"],
      softSkills: ["Comunicazione"],
      contractType: "full-time",
    });

    expect(parsed).toMatchObject({
      engagementType: "external",
      experienceLevel: "senior",
      skills: ["React", "TypeScript"],
      softSkills: ["Comunicazione"],
      contractType: "full-time",
    });
  });

  it("trims the title and refuses a short one", () => {
    expect(
      positionEditSchema.parse({ ...minimal, title: "  Dev  " }).title,
    ).toBe("Dev");

    const result = positionEditSchema.safeParse({ ...minimal, title: "D" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe(
      "Il titolo deve avere almeno 2 caratteri",
    );
  });

  it("strips an unknown field", () => {
    expect(
      positionEditSchema.parse({ ...minimal, status: "open" } as never),
    ).not.toHaveProperty("status");
  });
});

describe("positionDescriptionSchema", () => {
  it("accepts a full description request", () => {
    expect(
      positionDescriptionSchema.safeParse({
        title: "Frontend Developer",
        experienceLevel: "senior",
        skills: ["React", "TypeScript", "CSS"],
        currentDescription: "Existing description",
      }).success,
    ).toBe(true);
  });

  it("accepts optional soft skills and contract type", () => {
    expect(
      positionDescriptionSchema.safeParse({
        title: "Backend Developer",
        experienceLevel: "mid",
        skills: ["Node.js"],
        softSkills: ["Problem solving"],
        contractType: "part-time",
        currentDescription: "Description",
      }).success,
    ).toBe(true);
  });

  it("accepts a request without title, level and skills", () => {
    expect(
      positionDescriptionSchema.safeParse({
        title: "",
        experienceLevel: "",
        skills: [],
        currentDescription: "Testo di partenza",
      }).success,
    ).toBe(true);
  });

  it("refuses a description longer than 2000 characters", () => {
    const result = positionDescriptionSchema.safeParse({
      title: "Developer",
      currentDescription: "x".repeat(2001),
    });
    expect(result.success).toBe(false);
  });
});
