import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  createTriggerMenuController,
  textFieldAdapter,
  TriggerMenu,
  TriggerMenuContent,
  TriggerMenuItem,
  TriggerMenuList,
  type TextEditorAdapter,
  type TriggerMenuDataItem,
} from "@ui-sdk/react/trigger-menu";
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

  it("defers Enter to TriggerMenu while slash suggestions are open", async () => {
    const onSend = vi.fn();
    const menu = createTriggerMenuController();
    const triggers = [
      {
        char: "/",
        boundary: "start" as const,
        items: [{ value: "riassumi", label: "riassumi" }],
        insert: () => "Riassumi questa pagina",
      },
    ];

    function TriggerComposerHarness() {
      const [value, setValue] = useState("");
      const [editor, setEditor] = useState<TextEditorAdapter>();
      const [menuOpen, setMenuOpen] = useState(false);
      return (
        <PromptComposer
          value={value}
          onValueChange={setValue}
          onSend={onSend}
          menuOpen={menuOpen}
        >
          <TriggerMenu
            controller={menu}
            editor={editor}
            onOpenChange={setMenuOpen}
            triggers={triggers}
          >
            <PromptComposerInput
              aria-label="Prompt con comandi"
              ref={(el) => {
                if (el && editor?.element !== el) {
                  setEditor(textFieldAdapter(el));
                }
              }}
            />
            <TriggerMenuContent>
              <TriggerMenuList>
                {(state) =>
                  (state.items as TriggerMenuDataItem<string>[]).map((item) => (
                    <TriggerMenuItem
                      key={item.value}
                      value={item.value}
                      label={item.label}
                    >
                      /{item.label}
                    </TriggerMenuItem>
                  ))
                }
              </TriggerMenuList>
            </TriggerMenuContent>
          </TriggerMenu>
        </PromptComposer>
      );
    }

    render(<TriggerComposerHarness />);
    const textarea = screen.getByLabelText(
      "Prompt con comandi",
    ) as HTMLTextAreaElement;
    textarea.focus();

    await act(async () => {
      void menu.open({ trigger: "/" });
    });

    expect(await screen.findByText("/riassumi")).toBeInTheDocument();
    expect(textarea.value).toBe("/");

    await act(async () => {
      fireEvent.keyDown(textarea, { key: "Enter" });
    });
    expect(onSend).not.toHaveBeenCalled();
    expect(textarea.value).toBe("Riassumi questa pagina");

    await act(async () => {
      fireEvent.keyDown(textarea, { key: "Enter" });
    });
    expect(onSend).toHaveBeenCalledWith("Riassumi questa pagina");
  });
});
