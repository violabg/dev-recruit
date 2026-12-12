import {
  createChange,
  createInputHistory,
  createStickToBottom,
  definePrimitive,
  isComposing,
  type ChangeDetails,
  type StickToBottomState,
} from "@ui-sdk/core";

export type ChatLogOptions = {
  threshold?: number;
  debug?: boolean;
};

type ChatLogState = StickToBottomState;

export const chatLog = definePrimitive({
  name: "chat-log",
  options: {
    threshold: "number",
  },
  state: (_options: ChatLogOptions): ChatLogState => ({
    following: true,
    atBottom: true,
    unseen: false,
  }),
  api: (context) => {
    const stick = createStickToBottom({
      threshold: context.options().threshold,
      onChange: (next) => context.store.set(next),
    });

    return {
      stick,
      scrollToBottom: (behavior: ScrollBehavior = "smooth") => {
        stick.scrollToBottom({ behavior });
        context.element("log")?.focus({ preventScroll: true });
      },
    };
  },
  slots: (slot) => ({
    root: slot<object, ChatLogState>({
      state: (state) => state,
    }),
    log: slot<object, ChatLogState>({
      state: (state) => state,
      attrs: (state) => ({
        role: "log",
        tabindex: "0",
        "data-following": state.following ? "" : undefined,
        "data-at-bottom": state.atBottom ? "" : undefined,
        "data-unseen": state.unseen ? "" : undefined,
      }),
      bind: (el, { api }) => api.stick.connect(el),
    }),
    jump: slot<object, ChatLogState>({
      state: (state) => state,
      attrs: (state) => ({
        type: "button",
        hidden: !state.following && !state.atBottom ? undefined : "",
        "data-unseen": state.unseen ? "" : undefined,
      }),
      press: ({ api }) => api.scrollToBottom("smooth"),
    }),
  }),
  agent: {
    actions: ["scrollToBottom"],
  },
});

export type PromptHistoryEntry = {
  id: string;
  text: string;
};

// "history-key" and "input-change" cover recalled and typed prompt updates.
export type PromptComposerChangeReason =
  | "input-change"
  | "history-key"
  | "imperative";

export type PromptComposerOptions = {
  value?: string;
  defaultValue?: string;
  onValueChange?: (
    value: string,
    details: ChangeDetails<PromptComposerChangeReason>,
  ) => void;
  history?: PromptHistoryEntry[];
  onSend?: (value: string) => void;
  disabled?: boolean;
  menuOpen?: boolean;
  debug?: boolean;
};

type PromptComposerState = {
  value: string;
  disabled: boolean;
  menuOpen: boolean;
};

export const promptComposer = definePrimitive({
  name: "prompt-composer",
  options: {
    value: "string",
    defaultValue: "string",
    onValueChange: "callback",
    history: "list",
    onSend: "callback",
    disabled: "boolean",
    menuOpen: "boolean",
  },
  controlled: ["value"],
  state: (options: PromptComposerOptions): PromptComposerState => ({
    value: options.value ?? options.defaultValue ?? "",
    disabled: options.disabled ?? false,
    menuOpen: options.menuOpen ?? false,
  }),
  sync: (options: PromptComposerOptions) => ({
    ...(options.value !== undefined ? { value: options.value } : {}),
    disabled: options.disabled ?? false,
    menuOpen: options.menuOpen ?? false,
  }),
  api: (context) => {
    const { store, options } = context;
    const change = createChange<PromptComposerOptions, PromptComposerState>(
      context,
    );

    const history = createInputHistory<PromptHistoryEntry>({
      entries: () => options().history,
      getEntryKey: (entry) => entry.id,
      read: () => ({ id: "__draft__", text: store.get().value }),
      write: (entry, event) =>
        change("value", entry.text, { reason: "history-key", event }),
    });

    const send = () => {
      const value = store.get().value;
      if (!value.trim() || store.get().disabled) return;
      history.reset();
      options().onSend?.(value);
    };

    return {
      history,
      send,
      setValue: (value: string, event?: Event) =>
        change("value", value, {
          reason: event ? "input-change" : "imperative",
          event,
        }),
    };
  },
  slots: (slot) => ({
    input: slot<object, PromptComposerState>({
      state: (state) => state,
      attrs: (state) => ({
        value: state.value,
        disabled: state.disabled ? "" : undefined,
      }),
      bind: (el, { api, store }) => {
        // Sync programmatic DOM edits (e.g. TriggerMenu textFieldAdapter.replace)
        // that dispatch a native input event without tripping React's value tracker.
        const onNativeInput = (event: Event) => {
          const next = (el as HTMLTextAreaElement).value;
          if (next !== store.get().value) {
            api.setValue(next, event);
          }
        };
        el.addEventListener("input", onNativeInput);
        return () => el.removeEventListener("input", onNativeInput);
      },
      on: {
        input: (event, { api, store }) => {
          const next = (event.target as HTMLTextAreaElement).value;
          if (next !== store.get().value) {
            api.setValue(next, event);
          }
        },
        keydown: (event, { api, store }) => {
          const state = store.get();
          if (state.disabled || state.menuOpen || event.defaultPrevented) {
            return;
          }
          if (api.history.keydown(event)) return;
          if (event.key === "Enter" && !event.shiftKey && !isComposing(event)) {
            event.preventDefault();
            api.send();
          }
        },
      },
    }),
  }),
  agent: {
    actions: ["setValue", "send"],
  },
});
