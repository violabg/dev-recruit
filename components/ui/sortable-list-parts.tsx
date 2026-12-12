"use client";

import { createParts } from "@ui-sdk/react/primitive";
import { sortableList } from "./sortable-list";

const {
  Root: SortableList,
  Item: SortableItem,
  Handle: SortableHandle,
} = createParts(sortableList, {
  root: "ol",
  item: "li",
  handle: "button",
});

export { SortableList, SortableItem, SortableHandle };
