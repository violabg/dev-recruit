import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

describe("TabsContent", () => {
  it("keeps what was typed in a tab while another one is open", () => {
    render(
      <Tabs defaultValue="a">
        <TabsList aria-label="Prova">
          <TabsTrigger value="a">A</TabsTrigger>
          <TabsTrigger value="b">B</TabsTrigger>
        </TabsList>
        <TabsContent value="a">
          <input aria-label="Nota" />
        </TabsContent>
        <TabsContent value="b">Altro</TabsContent>
      </Tabs>,
    );
    fireEvent.change(screen.getByLabelText("Nota"), {
      target: { value: "bozza" },
    });
    fireEvent.click(screen.getByRole("tab", { name: "B" }));
    expect(screen.getByText("Altro")).toBeVisible();
    expect(screen.getByLabelText("Nota")).not.toBeVisible();

    fireEvent.click(screen.getByRole("tab", { name: "A" }));
    expect(screen.getByLabelText("Nota")).toBeVisible();
    expect(screen.getByLabelText("Nota")).toHaveValue("bozza");
  });
});
