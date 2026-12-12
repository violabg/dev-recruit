import {
  createChange,
  createFocusRecovery,
  createRovingFocus,
  definePrimitive,
  isComposing,
  type ChangeDetails,
} from "@ui-sdk/core";

// "tag-add" and "tag-remove" aren't in the shared vocabulary.
export type TagInputChangeReason =
  | "tag-add"
  | "tag-remove"
  | "clear-press"
  | "imperative";

export type TagInputPrimitiveOptions = {
  value?: string[];
  defaultValue?: string[];
  onValueChange?: (
    value: string[],
    details: ChangeDetails<TagInputChangeReason>,
  ) => void;
  maxTags?: number;
  allowDuplicates?: boolean;
  disabled?: boolean;
  debug?: boolean;
};

type TagInputState = {
  value: string[];
  inputValue: string;
  focused: string | null;
  disabled: boolean;
  maxTags: number | undefined;
  allowDuplicates: boolean;
};

type TagSlotProps = {
  value: string;
  index: number;
};

export const tagInput = definePrimitive({
  name: "tag-input",
  options: {
    value: "list",
    defaultValue: "list",
    onValueChange: "callback",
    maxTags: "number",
    allowDuplicates: "boolean",
    disabled: "boolean",
  },
  controlled: ["value"],
  state: (options: TagInputPrimitiveOptions): TagInputState => ({
    value: options.value ?? options.defaultValue ?? [],
    inputValue: "",
    focused: null,
    disabled: options.disabled ?? false,
    maxTags: options.maxTags,
    allowDuplicates: options.allowDuplicates ?? false,
  }),
  sync: (options: TagInputPrimitiveOptions) => ({
    ...(options.value !== undefined ? { value: options.value } : {}),
    disabled: options.disabled ?? false,
    maxTags: options.maxTags,
    allowDuplicates: options.allowDuplicates ?? false,
  }),
  api: (context) => {
    const { store } = context;
    const change = createChange<TagInputPrimitiveOptions, TagInputState>(
      context,
    );
    const roving = createRovingFocus<TagInputState, TagSlotProps>(context, {
      slot: "tag",
      key: "focused",
      orientation: () => "horizontal",
    });

    const recovery = createFocusRecovery<TagSlotProps>({
      fallback: (lost) => {
        const items = roving.items();
        const neighbor = items[lost.props.index - 1] ?? items[0];
        if (neighbor) return neighbor.el;
        return context.element("input");
      },
    });

    const add = (raw: string, event?: Event): boolean => {
      const state = store.get();
      if (state.disabled) return false;

      const tagsToAdd = raw
        .split(",")
        .map((tag) => tag.trim())
        .filter((tag) => tag.length > 0);

      if (tagsToAdd.length === 0) {
        store.set({ inputValue: "" });
        return false;
      }

      const next = [...state.value];
      let added = false;
      for (const candidate of tagsToAdd) {
        if (
          !state.allowDuplicates &&
          next.some((tag) => tag.toLowerCase() === candidate.toLowerCase())
        ) {
          continue;
        }
        if (typeof state.maxTags === "number" && next.length >= state.maxTags) {
          break;
        }
        next.push(candidate);
        added = true;
      }

      store.set({ inputValue: "" });
      if (!added) return false;
      return change("value", next, { reason: "tag-add", event });
    };

    const remove = (tag: string, event?: Event): boolean => {
      const state = store.get();
      if (state.disabled) return false;
      if (!state.value.includes(tag)) return false;
      const next = state.value.filter((item) => item !== tag);
      return change("value", next, { reason: "tag-remove", event });
    };

    const setValue = (tags: string[], event?: Event): boolean => {
      const state = store.get();
      if (state.disabled) return false;
      const normalized: string[] = [];
      for (const raw of tags) {
        const clean = raw.trim();
        if (!clean) continue;
        if (
          !state.allowDuplicates &&
          normalized.some((t) => t.toLowerCase() === clean.toLowerCase())
        ) {
          continue;
        }
        if (
          typeof state.maxTags === "number" &&
          normalized.length >= state.maxTags
        ) {
          break;
        }
        normalized.push(clean);
      }
      store.set({ inputValue: "" });
      return change("value", normalized, { reason: "imperative", event });
    };

    const clear = (event?: Event): boolean => {
      const state = store.get();
      if (state.disabled) return false;
      store.set({ inputValue: "" });
      if (state.value.length === 0) return false;
      const ok = change("value", [], { reason: "clear-press", event });
      context.element("input")?.focus();
      return ok;
    };

    const setInputValue = (inputValue: string) => {
      store.set({ inputValue });
    };

    return {
      roving,
      recovery,
      add,
      remove,
      setValue,
      clear,
      setInputValue,
    };
  },
  slots: (slot) => ({
    root: slot<object, { value: string[]; disabled: boolean }>({
      role: "group",
      state: (state) => ({ value: state.value, disabled: state.disabled }),
      attrs: (state) => ({
        "data-disabled": state.disabled ? "" : undefined,
        "data-empty": state.value.length === 0 ? "" : undefined,
      }),
    }),
    tag: slot<TagSlotProps, { disabled: boolean }>({
      props: { value: "string", index: "number" },
      state: (state) => ({ disabled: state.disabled }),
      attrs: (state, part) => ({
        tabindex: state.disabled ? "-1" : part.api.roving.tabIndex(state, part),
        "data-disabled": state.disabled ? "" : undefined,
      }),
      on: {
        keydown: (event, { el, api, key }) => {
          if (event.key === "Backspace" || event.key === "Delete") {
            event.preventDefault();
            api.remove(key, event);
            return;
          }
          api.roving.keydown(event, el!);
        },
      },
      bind: (el, part) => {
        const unbindRoving = part.api.roving.bind(el, part);
        const unbindRecovery = part.api.recovery.bind(el, part);
        return () => {
          unbindRoving();
          unbindRecovery();
        };
      },
    }),
    "tag-remove": slot<{ value: string }, { disabled: boolean }>({
      props: { value: "string" },
      state: (state) => ({ disabled: state.disabled }),
      attrs: (state, { key }) => ({
        type: "button",
        tabindex: "-1",
        disabled: state.disabled ? "" : undefined,
        "aria-label": `Rimuovi ${key}`,
      }),
      press: ({ api, key }, event) => {
        api.remove(key, event);
      },
    }),
    input: slot<object, { inputValue: string; disabled: boolean }>({
      state: (state) => ({
        inputValue: state.inputValue,
        disabled: state.disabled,
      }),
      attrs: (state) => ({
        type: "text",
        value: state.inputValue,
        disabled: state.disabled ? "" : undefined,
      }),
      on: {
        input: (event, { api }) => {
          api.setInputValue((event.target as HTMLInputElement).value);
        },
        keydown: (event, { api, store }) => {
          const state = store.get();
          if (state.disabled || isComposing(event)) return;

          if (event.key === "Enter" || event.key === ",") {
            event.preventDefault();
            api.add(state.inputValue, event);
            return;
          }

          if (event.key === "Backspace" && state.inputValue.length === 0) {
            const last = state.value.at(-1);
            if (last !== undefined) {
              event.preventDefault();
              api.remove(last, event);
            }
          }
        },
        focusout: (event, { api, store }) => {
          const state = store.get();
          if (state.disabled) return;
          if (state.inputValue.trim().length > 0) {
            api.add(state.inputValue, event);
          }
        },
      },
    }),
    clear: slot<object, { disabled: boolean; empty: boolean }>({
      state: (state) => ({
        disabled: state.disabled,
        empty: state.value.length === 0,
      }),
      attrs: (state) => ({
        type: "button",
        disabled: state.disabled ? "" : undefined,
        "aria-label": "Rimuovi tutti i tag",
      }),
      press: ({ api }, event) => {
        api.clear(event);
      },
    }),
  }),
  agent: {
    actions: ["add", "remove", "setValue", "clear"],
  },
});
