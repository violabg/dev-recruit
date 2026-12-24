"use client";

import { DictationButton } from "@/components/notes/dictation-button";
import { Button } from "@/components/ui/button";
import type { PromptSuggestion } from "@/lib/assistant/follow-up-prompts";
import {
  toLabel,
  TokenInput,
  TokenInputEditor,
  TokenInputToken,
  TokenInputTokenRemove,
  type createTokenInputController,
  type TokenInputValue,
} from "@ui-sdk/react/token-input";
import {
  TriggerMenu,
  TriggerMenuContent,
  TriggerMenuEmpty,
  TriggerMenuItem,
  TriggerMenuList,
  TriggerMenuStatus,
  type TriggerDefinition,
  type TriggerMenuDataItem,
} from "@ui-sdk/react/trigger-menu";
import { Send, Square, X } from "lucide-react";
import { useMemo, type Dispatch, type SetStateAction } from "react";

const SLASH_COMMANDS = [
  {
    value: "azioni",
    label: "azioni",
    description: "Mostra le tue attività in sospeso di oggi",
    prompt: "Cosa devo fare oggi? Mostrami le mie attività in sospeso",
  },
  {
    value: "riassumi",
    label: "riassumi",
    description: "Riassume la pagina corrente e i prossimi passi",
    prompt: "Riassumi lo stato di questa pagina e i prossimi passi",
  },
  {
    value: "posizioni",
    label: "posizioni",
    description: "Elenca le posizioni aperte",
    prompt: "Mostrami le posizioni aperte",
  },
  {
    value: "sessioni",
    label: "sessioni",
    description: "Mostra le sessioni in programma",
    prompt: "Quali sessioni ho in programma?",
  },
  {
    value: "compila",
    label: "compila",
    description: "Compila in anteprima i campi del modulo visibile",
    prompt: "Compila in anteprima i campi visibili su questa pagina: ",
  },
  {
    value: "filtra",
    label: "filtra",
    description: "Applica un filtro agli elementi visibili",
    prompt: "Filtra gli elementi visibili per ",
  },
] as const;

function tokenValueToPrompt(value: TokenInputValue): string {
  return value
    .map((segment) =>
      typeof segment === "string" ? segment : `"${segment.label}"`,
    )
    .join("");
}

/** The message field, with / for the ready commands and @ for the page's controls */
export function AssistantComposer({
  controller,
  value,
  onValueChange,
  quickPrompts,
  mentionableControls,
  isBusy,
  closeHint,
  onSend,
  onStop,
}: {
  controller: ReturnType<typeof createTokenInputController>;
  value: TokenInputValue;
  onValueChange: Dispatch<SetStateAction<TokenInputValue>>;
  quickPrompts: PromptSuggestion[];
  mentionableControls: string[];
  isBusy: boolean;
  /** The shortcut that closes the panel */
  closeHint: string;
  onSend: (text: string) => void;
  onStop: () => void;
}) {
  const slashPromptMeta = useMemo(() => {
    const map = new Map<string, { description: string; prompt: string }>();
    for (const cmd of SLASH_COMMANDS) {
      map.set(cmd.value, { description: cmd.description, prompt: cmd.prompt });
    }
    quickPrompts.forEach((suggestion, idx) => {
      const key = `pagina-${idx + 1}`;
      map.set(key, {
        description: suggestion.prompt,
        prompt: suggestion.prompt,
      });
    });
    return map;
  }, [quickPrompts]);

  const composerTriggers = useMemo<TriggerDefinition<string>[]>(() => {
    const slashItems: TriggerMenuDataItem<string>[] = [
      ...SLASH_COMMANDS.map((cmd) => ({
        value: cmd.value,
        label: cmd.label,
        keywords: [cmd.description],
      })),
      ...quickPrompts.map((suggestion, idx) => ({
        value: `pagina-${idx + 1}`,
        label: `suggerimento-${idx + 1}`,
        keywords: [suggestion.prompt],
      })),
    ];

    const controlItems: TriggerMenuDataItem<string>[] = mentionableControls.map(
      (label) => ({
        value: label,
        label,
      }),
    );

    const triggers: TriggerDefinition<string>[] = [
      {
        char: "/",
        boundary: "start",
        type: "command",
        items: slashItems,
      },
    ];

    if (controlItems.length > 0) {
      triggers.push({
        char: "@",
        type: "control",
        spaces: 2,
        maxVisible: 12,
        items: controlItems,
      });
    }

    return triggers;
  }, [mentionableControls, quickPrompts]);

  const text = useMemo(() => tokenValueToPrompt(value), [value]);

  const handleComposerChange = (next: TokenInputValue) => {
    const expanded: TokenInputValue = [];
    let didExpandCommand = false;
    for (const segment of next) {
      if (typeof segment !== "string" && segment.type === "command") {
        const prompt = slashPromptMeta.get(segment.value)?.prompt;
        if (prompt) {
          expanded.push(prompt);
          didExpandCommand = true;
          continue;
        }
      }
      expanded.push(segment);
    }
    onValueChange(didExpandCommand ? expanded : next);
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSend(text);
      }}
      className="shrink-0 border-t bg-popover p-3 flex flex-col gap-2"
    >
      <TokenInput
        controller={controller}
        value={value}
        onValueChange={handleComposerChange}
        onSubmit={(val) => onSend(tokenValueToPrompt(val))}
        disabled={isBusy}
        tokenDeletion="whole"
        renderToken={(token) => (
          <TokenInputToken className="mx-0.5 inline-flex items-center gap-1 rounded-md border border-primary/25 bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium text-foreground align-baseline">
            <span>@{token.label}</span>
            <TokenInputTokenRemove
              aria-label={`Rimuovi ${token.label}`}
              className="inline-flex size-3.5 items-center justify-center rounded-sm text-muted-foreground hover:bg-primary/15 hover:text-foreground"
            >
              <X className="size-2.5" aria-hidden="true" />
            </TokenInputTokenRemove>
          </TokenInputToken>
        )}
      >
        <TokenInputEditor
          placeholder="Scrivi una richiesta, @ per citare un controllo o / per comandi…"
          aria-label="Messaggio per l'assistente AI"
          className="min-h-14 max-h-32 w-full overflow-y-auto rounded-lg border border-input bg-transparent px-2.5 py-2 text-xs leading-relaxed transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 data-disabled:cursor-not-allowed data-disabled:bg-input/50 data-disabled:opacity-50 data-empty:before:pointer-events-none data-empty:before:text-muted-foreground data-empty:before:content-[attr(aria-placeholder)] dark:bg-input/30 dark:data-disabled:bg-input/80"
        />
        <TriggerMenu triggers={composerTriggers}>
          <TriggerMenuStatus className="sr-only" />
          <TriggerMenuContent
            side="top"
            align="start"
            sideOffset={6}
            className="z-50 max-h-56 w-80 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-lg bg-popover p-1 text-popover-foreground shadow-lg ring-1 ring-foreground/10 outline-none"
          >
            <TriggerMenuEmpty className="px-2.5 py-2 text-xs text-muted-foreground">
              Nessun suggerimento
            </TriggerMenuEmpty>
            <TriggerMenuList>
              {(state) =>
                (state.items as TriggerMenuDataItem<string>[]).map((item) => {
                  const meta =
                    state.trigger === "/"
                      ? slashPromptMeta.get(item.value)
                      : undefined;
                  return (
                    <TriggerMenuItem
                      key={item.value}
                      value={item.value}
                      label={item.label}
                      className="flex cursor-default flex-col gap-0.5 rounded-md px-2 py-1.5 text-xs outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
                    >
                      <span className="font-medium">
                        {state.trigger === "/"
                          ? `/${item.label}`
                          : `@${item.label}`}
                      </span>
                      {meta?.description && (
                        <span className="line-clamp-1 text-[11px] text-muted-foreground">
                          {meta.description}
                        </span>
                      )}
                    </TriggerMenuItem>
                  );
                })
              }
            </TriggerMenuList>
          </TriggerMenuContent>
        </TriggerMenu>
      </TokenInput>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <DictationButton
            disabled={isBusy}
            onText={(transcript) => {
              const clean = transcript.trim();
              if (!clean) return;
              onValueChange((prev) => {
                const prefix = toLabel(prev).trim();
                return prefix ? [...prev, ` ${clean}`] : [clean];
              });
            }}
          />
          <span className="hidden sm:inline text-[11px] text-muted-foreground truncate">
            Invio spedisce · @ controlli · / comandi · {closeHint} chiude
          </span>
        </div>
        {isBusy ? (
          <Button
            type="button"
            size="sm"
            variant="destructive"
            onClick={onStop}
          >
            <Square className="size-3" />
            Ferma
          </Button>
        ) : (
          <Button type="submit" size="sm" disabled={!text.trim()}>
            <Send className="size-3.5" />
            Invia
          </Button>
        )}
      </div>
    </form>
  );
}
