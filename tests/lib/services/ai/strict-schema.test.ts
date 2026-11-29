import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  nullsToUndefined,
  strictOutputSchema,
  toStrictJsonSchema,
  zodToJsonSchema,
} from "@/lib/services/ai/strict-schema";
import { aiSessionQuestionsSchema } from "@/lib/schemas/session";

type Node = Record<string, unknown>;

const schema = z.object({
  title: z.string().min(3).max(10),
  count: z.number().int().min(1).max(5),
  note: z.string().optional(),
  level: z.enum(["a", "b"]).optional(),
  tags: z.array(z.object({ name: z.string(), extra: z.string().optional() })),
});

describe("zodToJsonSchema", () => {
  it("describes the input of the schema with validation keywords", () => {
    const json = zodToJsonSchema(schema) as Node;
    const properties = json.properties as Record<string, Node>;
    expect(properties.title.minLength).toBe(3);
    expect(properties.count.maximum).toBe(5);
  });
});

describe("toStrictJsonSchema", () => {
  const strict = toStrictJsonSchema(zodToJsonSchema(schema)) as Node;
  const properties = strict.properties as Record<string, Node>;

  it("requires every property and closes the object", () => {
    expect(strict.required).toEqual([
      "title",
      "count",
      "note",
      "level",
      "tags",
    ]);
    expect(strict.additionalProperties).toBe(false);
  });

  it("drops the validation keywords", () => {
    expect(properties.title.minLength).toBeUndefined();
    expect(properties.title.maxLength).toBeUndefined();
    expect(properties.count.maximum).toBeUndefined();
    expect(strict.$schema).toBeUndefined();
  });

  it("makes the optional properties nullable instead of optional", () => {
    expect(properties.note.type).toEqual(["string", "null"]);
    expect(properties.level.enum).toEqual(["a", "b", null]);
  });

  it("recurses into arrays and nested objects", () => {
    const items = properties.tags.items as Node;
    expect(items.required).toEqual(["name", "extra"]);
    expect(items.additionalProperties).toBe(false);
    const extra = (items.properties as Record<string, Node>).extra;
    expect(extra.type).toEqual(["string", "null"]);
  });

  it("keeps an already nullable property as it is", () => {
    const alreadyNullable = z.object({ value: z.string().nullable() });
    const json = toStrictJsonSchema(zodToJsonSchema(alreadyNullable)) as Node;
    const value = (json.properties as Record<string, Node>).value;
    expect(value.type).toEqual(["string", "null"]);
  });
});

describe("nullsToUndefined", () => {
  const original = zodToJsonSchema(schema) as Node;

  it("removes the nulls of optional, non-nullable properties", () => {
    const value = {
      title: "abc",
      count: 2,
      note: null,
      level: null,
      tags: [],
    };
    expect(nullsToUndefined(value, original)).toEqual({
      title: "abc",
      count: 2,
      tags: [],
    });
  });

  it("keeps a null of a nullable property", () => {
    const nullable = z.object({ value: z.string().nullable() });
    const json = zodToJsonSchema(nullable) as Node;
    expect(nullsToUndefined({ value: null }, json)).toEqual({ value: null });
  });

  it("recurses into arrays", () => {
    const value = {
      title: "abc",
      count: 2,
      tags: [{ name: "uno", extra: null }],
    };
    expect(nullsToUndefined(value, original)).toEqual({
      title: "abc",
      count: 2,
      tags: [{ name: "uno" }],
    });
  });
});

describe("strictOutputSchema", () => {
  it("makes the session questions schema strict", () => {
    const strict = toStrictJsonSchema(zodToJsonSchema(aiSessionQuestionsSchema)) as Node;
    expect(strict.required).toEqual(["questions"]);
    expect(strict.additionalProperties).toBe(false);
    const items = (strict.properties as Record<string, Node>).questions.items as Node;
    expect(items.required).toEqual(["text", "origin", "sourceRef"]);
    expect((items.properties as Record<string, Node>).origin.enum).toEqual([
      "cv",
      "resume_gap",
    ]);
  });

  it("validates the output with the original Zod schema", async () => {
    const output = strictOutputSchema(schema);
    const valid = await output.validate?.({
      title: "abc",
      count: 2,
      note: null,
      level: null,
      tags: [],
    });
    expect(valid).toMatchObject({ success: true });
    if (valid && valid.success) {
      expect(valid.value).toEqual({ title: "abc", count: 2, tags: [] });
    }
  });

  it("refuses an output that breaks the original rules", async () => {
    const output = strictOutputSchema(schema);
    const invalid = await output.validate?.({
      title: "ab",
      count: 9,
      tags: [],
    });
    expect(invalid).toMatchObject({ success: false });
  });

  it("accepts a separate wire schema for the model", async () => {
    const wire = z.object({ questions: z.array(z.string()) });
    const output = strictOutputSchema(
      z.object({ questions: z.array(z.string()).optional() }),
      wire,
    );
    const valid = await output.validate?.({ questions: ["uno"] });
    expect(valid).toMatchObject({ success: true });
  });
});
