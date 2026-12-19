"use client";

import { Columns, Story } from "@/components/storyboard/story";
import { Button } from "@/components/ui/button";
import {
  CheckboxField,
  DateField,
  DateTimeField,
  InputField,
  InputWithTagField,
  MultiSelectField,
  NumberField,
  PasswordField,
  SelectField,
  SliderField,
  SwitchField,
  TextareaField,
} from "@/components/ui/rhf-inputs";
import { useEffect } from "react";
import { useForm } from "react-hook-form";

const OPTIONS = [
  { value: "frontend", label: "Frontend" },
  { value: "backend", label: "Backend" },
  { value: "data", label: "Data" },
];

type DemoForm = {
  title: string;
  notes: string;
  area: string;
  skills: string[];
  tags: string[];
  seats: number | null;
  start: string;
  interview: string;
  password: string;
  score: number;
  remote: boolean;
  confirmed: boolean;
};

const EMPTY: DemoForm = {
  title: "",
  notes: "",
  area: "",
  skills: [],
  tags: [],
  seats: null,
  start: "",
  interview: "",
  password: "",
  score: 5,
  remote: false,
  confirmed: false,
};

const FILLED: DemoForm = {
  title: "Sviluppatore frontend",
  notes: "Serve esperienza con React.",
  area: "frontend",
  skills: ["frontend", "data"],
  tags: ["React"],
  seats: 2,
  start: "2027-01-11",
  interview: "2027-01-11T14:30",
  password: "segreta",
  score: 7,
  remote: true,
  confirmed: true,
};

function FormDemo({ values, errors }: { values: DemoForm; errors?: boolean }) {
  const { control, setError } = useForm<DemoForm>({ defaultValues: values });

  useEffect(() => {
    if (!errors) return;
    for (const name of Object.keys(values) as (keyof DemoForm)[]) {
      setError(name, { message: "Campo da correggere" });
    }
  }, [errors, setError, values]);

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => event.preventDefault()}
    >
      <Columns>
        <InputField
          control={control}
          name="title"
          label="Titolo"
          placeholder="Titolo della posizione"
          description="Come la vede il candidato."
          required
        />
        <SelectField
          control={control}
          name="area"
          label="Area"
          options={OPTIONS}
          placeholder="Scegli un'area"
        />
        <NumberField control={control} name="seats" label="Posti" />
        <DateField control={control} name="start" label="Inizio" />
        <DateTimeField control={control} name="interview" />
        <PasswordField control={control} name="password" label="Password" />
        <MultiSelectField
          control={control}
          name="skills"
          label="Competenze"
          options={OPTIONS}
        />
        <InputWithTagField control={control} name="tags" label="Tag" />
        <SliderField
          control={control}
          name="score"
          label="Punteggio minimo"
          max={10}
          showValue
        />
        <TextareaField control={control} name="notes" label="Note" />
        <SwitchField control={control} name="remote" label="Da remoto" />
        <CheckboxField control={control} name="confirmed" label="Confermo" />
      </Columns>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline">
          Annulla
        </Button>
        <Button type="submit">Salva</Button>
      </div>
    </form>
  );
}

export function FormStories() {
  return (
    <>
      <Story title="Form vuoto" file="ui/rhf-inputs">
        <FormDemo values={EMPTY} />
      </Story>
      <Story title="Form compilato" file="ui/rhf-inputs">
        <FormDemo values={FILLED} />
      </Story>
      <Story title="Form con errori" file="ui/rhf-inputs">
        <FormDemo values={EMPTY} errors />
      </Story>
    </>
  );
}
