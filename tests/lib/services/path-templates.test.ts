import { savePathTemplate } from "@/lib/services/path-templates";
import { describe, expect, it, vi } from "vitest";
import { NoRowError, databaseOver } from "@/tests/mocks/memory-db";

function tx(findFirst = vi.fn(), findUnique = vi.fn(), create = vi.fn(), update = vi.fn()) {
  return {
    pathTemplate: { findFirst, findUnique, create, update },
    pathTemplatePhase: { deleteMany: vi.fn(), createMany: vi.fn() },
    position: { update: vi.fn() },
  };
}

const data = {
  name: "Standard dev",
  description: "Percorso base",
  phases: [
    { name: "Conoscitivo", type: "screening" as const },
    { name: "Tecnico", type: "technical" as const },
  ],
};

describe("savePathTemplate", () => {
  it("creates a template and writes its phases with order = index", async () => {
    const client = tx();
    client.pathTemplate.findUnique.mockResolvedValue(null);
    client.pathTemplate.create.mockResolvedValue({ id: "t-1" });

    await expect(
      savePathTemplate(databaseOver(client), null, data),
    ).resolves.toEqual({ templateId: "t-1" });

    expect(client.pathTemplate.create).toHaveBeenCalledWith({
      data: { name: "Standard dev", description: "Percorso base" },
    });
    expect(client.pathTemplatePhase.deleteMany).toHaveBeenCalledWith({
      where: { templateId: "t-1" },
    });
    expect(client.pathTemplatePhase.createMany).toHaveBeenCalledWith({
      data: [
        { templateId: "t-1", name: "Conoscitivo", type: "screening", order: 0 },
        { templateId: "t-1", name: "Tecnico", type: "technical", order: 1 },
      ],
    });
    expect(client.position.update).not.toHaveBeenCalled();
  });

  it("writes a null description when none is given", async () => {
    const client = tx();
    client.pathTemplate.findUnique.mockResolvedValue(null);
    client.pathTemplate.create.mockResolvedValue({ id: "t-1" });

    await savePathTemplate(databaseOver(client), null, {
      ...data,
      description: undefined,
    });

    expect(client.pathTemplate.create).toHaveBeenCalledWith({
      data: { name: "Standard dev", description: null },
    });
  });

  it("replaces the phases of an existing template", async () => {
    const client = tx();
    client.pathTemplate.findFirst.mockResolvedValue(null);
    client.pathTemplate.update.mockResolvedValue({ id: "t-1" });

    await expect(
      savePathTemplate(databaseOver(client), "t-1", data),
    ).resolves.toEqual({ templateId: "t-1" });

    expect(client.pathTemplate.findFirst).toHaveBeenCalledWith({
      where: { name: "Standard dev", id: { not: "t-1" } },
      select: { id: true },
    });
    expect(client.pathTemplate.update).toHaveBeenCalledWith({
      where: { id: "t-1" },
      data: { name: "Standard dev", description: "Percorso base" },
      select: { id: true },
    });
    expect(client.pathTemplatePhase.deleteMany).toHaveBeenCalledWith({
      where: { templateId: "t-1" },
    });
    expect(client.pathTemplatePhase.createMany).toHaveBeenCalledTimes(1);
  });

  it("refuses the name of another template", async () => {
    const client = tx();
    client.pathTemplate.findUnique.mockResolvedValue({ id: "t-2" });

    await expect(
      savePathTemplate(databaseOver(client), null, data),
    ).rejects.toThrow("Esiste già un modello con questo nome");

    expect(client.pathTemplate.create).not.toHaveBeenCalled();
    expect(client.pathTemplate.update).not.toHaveBeenCalled();
    expect(client.pathTemplatePhase.createMany).not.toHaveBeenCalled();
  });

  it("refuses a missing template to update", async () => {
    const client = tx();
    client.pathTemplate.findFirst.mockResolvedValue(null);
    client.pathTemplate.update.mockRejectedValue(new NoRowError());

    await expect(
      savePathTemplate(databaseOver(client), "missing", data),
    ).rejects.toThrow("Modello non trovato");

    expect(client.pathTemplatePhase.deleteMany).not.toHaveBeenCalled();
    expect(client.pathTemplatePhase.createMany).not.toHaveBeenCalled();
  });
});
