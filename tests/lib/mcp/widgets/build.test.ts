import { describe, expect, it } from "vitest";
import { toneOf } from "@/lib/mcp/widgets/build";

describe("toneOf", () => {
  it("maps the stage tokens of the presentation maps", () => {
    expect(toneOf("bg-stage-pending/10 text-stage-pending")).toBe("pending");
    expect(toneOf("bg-stage-progress/10 text-stage-progress")).toBe("progress");
    expect(toneOf("bg-stage-done/10 text-stage-done")).toBe("done");
    expect(toneOf("bg-stage-cancelled/10 text-stage-cancelled")).toBe(
      "cancelled",
    );
    expect(toneOf("bg-stage-expired/10 text-stage-expired")).toBe("expired");
  });

  it("maps success and warning tints", () => {
    expect(toneOf("bg-success/10 text-success")).toBe("done");
    expect(toneOf("bg-warning/10 text-warning")).toBe("warning");
  });

  it("falls back to muted for unknown classes", () => {
    expect(toneOf("bg-muted text-muted-foreground")).toBe("muted");
    expect(toneOf("bg-stage-unknown")).toBe("muted");
    expect(toneOf("")).toBe("muted");
  });
});
