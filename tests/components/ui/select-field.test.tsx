import { render, screen } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { describe, expect, it } from "vitest";

import { SelectField } from "@/components/ui/rhf-inputs/select-field";
import { SelectItem } from "@/components/ui/select";

type FormValues = { type: string };

/** The children form: the trigger must show the label, not the raw value. */
function ChildrenSelect({ defaultValue }: { defaultValue: string }) {
  const form = useForm<FormValues>({ defaultValues: { type: defaultValue } });

  return (
    <SelectField<FormValues>
      control={form.control}
      name="type"
      label="Tipo di fase"
    >
      <SelectItem value="screening">Conoscitivo</SelectItem>
      <SelectItem value="technical">Tecnico</SelectItem>
    </SelectField>
  );
}

/** The options form: same expectation through the explicit list. */
function OptionsSelect({ defaultValue }: { defaultValue: string }) {
  const form = useForm<FormValues>({ defaultValues: { type: defaultValue } });

  return (
    <SelectField<FormValues>
      control={form.control}
      name="type"
      label="Tipo di fase"
      options={[
        { value: "screening", label: "Conoscitivo" },
        { value: "technical", label: "Tecnico" },
      ]}
    />
  );
}

describe("SelectField", () => {
  it("shows the label of the selected child item", () => {
    render(<ChildrenSelect defaultValue="screening" />);

    expect(screen.getByRole("combobox")).toHaveTextContent("Conoscitivo");
    expect(screen.getByRole("combobox")).not.toHaveTextContent("screening");
  });

  it("follows the form value across items", () => {
    render(<ChildrenSelect defaultValue="technical" />);

    expect(screen.getByRole("combobox")).toHaveTextContent("Tecnico");
  });

  it("shows the label of the selected option", () => {
    render(<OptionsSelect defaultValue="technical" />);

    expect(screen.getByRole("combobox")).toHaveTextContent("Tecnico");
  });

  it("shows the label of the empty option when nothing is chosen", () => {
    function EmptySelect() {
      const form = useForm<{ type: string | null }>({ defaultValues: { type: null } });
      return (
        <SelectField
          control={form.control}
          name="type"
          label="Motivo"
          options={[
            { value: "", label: "Nessuno" },
            { value: "salary", label: "Stipendio" },
          ]}
        />
      );
    }
    render(<EmptySelect />);

    expect(screen.getByRole("combobox")).toHaveTextContent("Nessuno");
  });
});
