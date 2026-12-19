import { act } from "@testing-library/react";
import { Suspense } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";

import { Sidebar, SidebarProvider } from "@/components/ui/sidebar";
import { sidebarPreference } from "@/lib/preferences";

const tree = (
  <SidebarProvider>
    <Suspense fallback={null}>
      <Sidebar collapsible="icon">Menu</Sidebar>
    </Suspense>
  </SidebarProvider>
);

let root: Root | undefined;

afterEach(async () => {
  await act(async () => root?.unmount());
  sidebarPreference.set("expanded", { reason: "toggle-press" });
  document.body.replaceChildren();
});

it("hydrates a streamed sidebar without a mismatch, then applies the saved collapsed state", async () => {
  const container = document.createElement("div");
  container.innerHTML = renderToString(tree);
  document.body.append(container);
  const rail = () => container.querySelector(".group.peer[data-slot=sidebar]");
  expect(rail()).toHaveAttribute("data-state", "expanded");

  sidebarPreference.set("collapsed", { reason: "toggle-press" });
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  const onRecoverableError = vi.fn();
  await act(async () => {
    root = hydrateRoot(container, tree, { onRecoverableError });
  });

  expect(consoleError.mock.calls).toEqual([]);
  expect(onRecoverableError).not.toHaveBeenCalled();
  expect(rail()).toHaveAttribute("data-state", "collapsed");
  expect(rail()).toHaveAttribute("data-collapsible", "icon");
  consoleError.mockRestore();
});
