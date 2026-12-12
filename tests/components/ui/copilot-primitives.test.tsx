import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  ChatLog,
  ChatLogJump,
  ChatLogViewport,
  PromptComposer,
  PromptComposerInput,
} from "@/components/dashboard/copilot-parts";
import type { PromptHistoryEntry } from "@/components/dashboard/copilot-primitives";

function ComposerHarness({
  history = [],
  onSend,
}: {
  history?: PromptHistoryEntry[];
  onSend?: (value: string) => void;
}) {
  const [value, setValue] = useState("");
  return (
    <PromptComposer
      value={value}
      onValueChange={setValue}
      history={history}
      onSend={(text) => {
        onSend?.(text);
        setValue("");
      }}
    >
      <PromptComposerInput aria-label="Prompt" />
    </PromptComposer>
  );
}

describe("Copilot primitives", () => {
  it("recalls prior prompts with ArrowUp/ArrowDown and preserves draft", () => {
    const onSend = vi.fn();
    render(
      <ComposerHarness
        history={[
          { id: "1", text: "Primo prompt" },
          { id: "2", text: "Secondo prompt" },
        ]}
        onSend={onSend}
      />,
    );

    const textarea = screen.getByLabelText("Prompt") as HTMLTextAreaElement;
    fireEvent.input(textarea, { target: { value: "Bozza" } });
    textarea.setSelectionRange(0, 0);

    fireEvent.keyDown(textarea, { key: "ArrowUp" });
    expect(textarea).toHaveValue("Secondo prompt");

    fireEvent.keyDown(textarea, { key: "ArrowUp" });
    expect(textarea).toHaveValue("Primo prompt");

    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    fireEvent.keyDown(textarea, { key: "ArrowDown" });
    expect(textarea).toHaveValue("Secondo prompt");

    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    fireEvent.keyDown(textarea, { key: "ArrowDown" });
    expect(textarea).toHaveValue("Bozza");

    fireEvent.keyDown(textarea, { key: "Enter" });
    expect(onSend).toHaveBeenCalledWith("Bozza");
    expect(textarea).toHaveValue("");
  });

  it("renders ChatLog with log role on the server", () => {
    const html = renderToString(
      <ChatLog>
        <ChatLogViewport aria-label="Messaggi">
          <div>Ciao</div>
        </ChatLogViewport>
        <ChatLogJump>Vai in fondo</ChatLogJump>
      </ChatLog>,
    );
    expect(html).toContain('role="log"');
    expect(html).toContain("Ciao");
  });
});
