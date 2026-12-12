import { fireEvent, render, screen } from "@testing-library/react";
import { createAgent } from "@ui-sdk/core/agent";
import { useState } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TagInput } from "@/components/ui/tag-input";

function Harness({
  initial = ["React", "TypeScript"],
  maxTags,
  showClear = true,
}: {
  initial?: string[];
  maxTags?: number;
  showClear?: boolean;
}) {
  const [tags, setTags] = useState<string[]>(initial);
  return (
    <TagInput
      aria-label="Competenze"
      value={tags}
      onValueChange={setTags}
      maxTags={maxTags}
      showClear={showClear}
    />
  );
}

describe("TagInput", () => {
  it("adds tags on Enter or comma, deduplicates case-insensitively, and respects maxTags", () => {
    render(<Harness initial={["React"]} maxTags={3} />);

    const input = screen.getByLabelText("Competenze (nuovo tag)");
    fireEvent.input(input, { target: { value: "Next.js, react, Node.js, Go" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(screen.getByText("React")).toBeInTheDocument();
    expect(screen.getByText("Next.js")).toBeInTheDocument();
    expect(screen.getByText("Node.js")).toBeInTheDocument();
    expect(screen.queryByText("Go")).not.toBeInTheDocument();
  });

  it("removes last tag on Backspace when input is empty and clears all tags", () => {
    render(<Harness initial={["React", "TypeScript"]} />);

    const input = screen.getByLabelText("Competenze (nuovo tag)");
    fireEvent.keyDown(input, { key: "Backspace" });
    expect(screen.queryByText("TypeScript")).not.toBeInTheDocument();
    expect(screen.getByText("React")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Rimuovi tutti i tag" }));
    expect(screen.queryByText("React")).not.toBeInTheDocument();
  });

  it("exposes add, remove, setValue, and clear actions to createAgent", async () => {
    render(<Harness initial={["React"]} />);
    const agent = createAgent();

    const entry = agent.snapshot().find((c) => c.label === "Competenze");
    expect(entry).toBeDefined();
    expect(entry?.actions).toEqual(
      expect.arrayContaining(["add", "remove", "setValue", "clear"]),
    );

    const addRes = await agent.act({
      steps: [{ ref: "Competenze", action: "add", args: ["GraphQL"] }],
    });
    expect(addRes.error).toBeUndefined();
    expect(addRes.ok).toBe(true);

    const removeRes = await agent.act({
      steps: [{ ref: "Competenze", action: "remove", args: ["React"] }],
    });
    expect(removeRes.error).toBeUndefined();
    expect(removeRes.ok).toBe(true);

    expect(screen.queryByText("React")).not.toBeInTheDocument();
    expect(screen.getByText("GraphQL")).toBeInTheDocument();

    const setRes = await agent.act({
      steps: [
        { ref: "Competenze", action: "setValue", args: [["Rust", "SQL"]] },
      ],
    });
    expect(setRes.error).toBeUndefined();
    expect(setRes.ok).toBe(true);

    expect(screen.getByText("Rust")).toBeInTheDocument();
    expect(screen.getByText("SQL")).toBeInTheDocument();
  });

  it("renders on the server without throwing", () => {
    const html = renderToString(<Harness initial={["React", "SQL"]} />);
    expect(html).toContain("React");
    expect(html).toContain("SQL");
  });
});
