import {
  createChange,
  createReorder,
  definePrimitive,
  type ChangeDetails,
  type ReorderDraft,
  type ReorderMessage,
  type ReorderOrientation,
  type ReorderReason,
} from "@ui-sdk/core";

export type SortableListItemMeta = {
  value: string;
  label: string;
};

export type SortableListOptions = {
  value?: string[];
  defaultValue?: string[];
  items?: SortableListItemMeta[];
  onValueChange?: (
    value: string[],
    details: ChangeDetails<ReorderReason>,
  ) => void;
  disabled?: boolean;
  orientation?: ReorderOrientation;
  debug?: boolean;
};

type SortableListState = {
  value: string[];
  items: SortableListItemMeta[];
  moving: ReorderDraft | null;
  disabled: boolean;
  orientation: ReorderOrientation;
};

type SortableItemProps = {
  value: string;
  disabled?: boolean;
};

function italianReorderMessage({
  type,
  label,
  position,
  total,
}: ReorderMessage): string {
  switch (type) {
    case "grab":
      return `Afferrato ${label}, posizione ${position} di ${total}. Usa le frecce per spostare, Spazio per rilasciare, Esc per annullare.`;
    case "move":
      return `${label}, posizione ${position} di ${total}.`;
    case "drop":
      return `Rilasciato ${label} in posizione ${position} di ${total}.`;
    case "cancel":
      return `Riordinamento di ${label} annullato.`;
  }
}

export const sortableList = definePrimitive({
  name: "sortable-list",
  options: {
    value: "list",
    defaultValue: "list",
    items: "list",
    onValueChange: "callback",
    disabled: "boolean",
    orientation: "string",
  },
  controlled: ["value"],
  state: (options: SortableListOptions): SortableListState => ({
    value: options.value ?? options.defaultValue ?? [],
    items: options.items ?? [],
    moving: null,
    disabled: options.disabled ?? false,
    orientation: options.orientation ?? "vertical",
  }),
  sync: (options: SortableListOptions) => ({
    ...(options.value !== undefined ? { value: options.value } : {}),
    ...(options.items !== undefined ? { items: options.items } : {}),
    disabled: options.disabled ?? false,
    orientation: options.orientation ?? "vertical",
  }),
  api: (context) => {
    const change = createChange<SortableListOptions, SortableListState>(context);
    const reorder = createReorder<SortableListState, SortableItemProps>(
      context,
      {
        slot: "item",
        key: "value",
        draft: "moving",
        orientation: () => context.store.get().orientation,
        disabled: ({ props }) =>
          context.store.get().disabled || Boolean(props.disabled),
        message: italianReorderMessage,
        set: (value, details) => change("value", value, details),
      },
    );

    return {
      reorder,
      getItems: () => context.store.get().items,
      move: (key: string, index: number) => {
        if (context.store.get().disabled) return false;
        return reorder.move(key, index);
      },
      setValue: (next: string[]) => {
        if (context.store.get().disabled) return false;
        return change("value", next, { reason: "imperative" });
      },
    };
  },
  slots: (slot) => ({
    root: slot<object, { order: string[]; disabled: boolean }>({
      state: (state, { api }) => ({
        order: api.reorder.order(state),
        disabled: state.disabled,
      }),
      attrs: (state) => ({
        "data-disabled": state.disabled ? "" : undefined,
        "data-orientation": state.orientation,
      }),
    }),
    item: slot<
      SortableItemProps,
      { dragging: boolean; moving: boolean; disabled: boolean }
    >({
      props: { value: "string", disabled: "boolean" },
      state: (state, { api, key, props }) => ({
        dragging: api.reorder.dragging(state, key),
        moving: api.reorder.moving(state, key),
        disabled: state.disabled || Boolean(props.disabled),
      }),
      attrs: (state, { api, key, props }) => ({
        "data-dragging": api.reorder.dragging(state, key) ? "" : undefined,
        "data-moving": api.reorder.moving(state, key) ? "" : undefined,
        "data-disabled": state.disabled || props.disabled ? "" : undefined,
      }),
      bind: (el, part) => part.api.reorder.bind(el, part),
    }),
    handle: slot<
      SortableItemProps,
      { dragging: boolean; moving: boolean; disabled: boolean }
    >({
      props: { value: "string", disabled: "boolean" },
      state: (state, { api, key, props }) => ({
        dragging: api.reorder.dragging(state, key),
        moving: api.reorder.moving(state, key),
        disabled: state.disabled || Boolean(props.disabled),
      }),
      attrs: (state, { api, key, props }) => {
        const disabled = state.disabled || Boolean(props.disabled);
        const moving = api.reorder.moving(state, key);
        return {
          type: "button",
          disabled: disabled ? "" : undefined,
          "aria-pressed": String(moving),
          "aria-roledescription": "maniglia di riordinamento",
          "data-dragging": api.reorder.dragging(state, key) ? "" : undefined,
          "data-moving": moving ? "" : undefined,
          "data-disabled": disabled ? "" : undefined,
          style: "touch-action:none",
        };
      },
      on: {
        keydown: (event, { api, key }) => {
          api.reorder.keydown(event, key);
        },
        pointerdown: (event, { api, key }) => {
          api.reorder.pointerdown(event, key);
        },
      },
    }),
  }),
  agent: {
    actions: ["move", "setValue"],
    items: (api) => api.getItems(),
  },
});
