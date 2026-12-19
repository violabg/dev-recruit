"use client";

import { Columns, Row, Story } from "@/components/storyboard/story";
import { Button } from "@/components/ui/button";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { FileUpload } from "@/components/ui/file-upload";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import { LLMModelSelect } from "@/components/ui/llm-model-select";
import { MultiSelect } from "@/components/ui/multi-select";
import {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from "@/components/ui/number-input";
import PasswordInput from "@/components/ui/password-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TagInput } from "@/components/ui/tag-input";
import { Textarea } from "@/components/ui/textarea";
import { TimeInput } from "@/components/ui/time-input";
import { LLM_MODELS } from "@/lib/services/ai/models";
import { Search, Send } from "lucide-react";
import { useState } from "react";

const LEVELS = [
  { value: "junior", label: "Junior" },
  { value: "middle", label: "Middle" },
  { value: "senior", label: "Senior" },
];

const SKILLS = [
  { value: "react", label: "React", category: "Frontend" },
  { value: "typescript", label: "TypeScript", category: "Frontend" },
  { value: "java", label: "Java", category: "Backend" },
  { value: "postgres", label: "PostgreSQL", category: "Backend" },
];

function LevelSelect({
  size,
  ...props
}: {
  size?: "sm" | "default";
  "aria-label": string;
  defaultValue?: string;
  disabled?: boolean;
  invalid?: boolean;
}) {
  const { invalid, defaultValue, disabled, ...label } = props;
  return (
    <Select items={LEVELS} defaultValue={defaultValue} disabled={disabled}>
      <SelectTrigger
        {...label}
        size={size}
        aria-invalid={invalid}
        className="w-full"
      >
        <SelectValue placeholder="Scegli un livello" />
      </SelectTrigger>
      <SelectContent>
        {LEVELS.map((level) => (
          <SelectItem key={level.value} value={level.value}>
            {level.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function NumberDemo({
  label,
  ...props
}: {
  label: string;
  defaultValue?: number;
  disabled?: boolean;
}) {
  return (
    <NumberInput {...props}>
      <NumberInputGroup>
        <NumberInputDecrement />
        <NumberInputControl aria-label={label} />
        <NumberInputIncrement />
      </NumberInputGroup>
    </NumberInput>
  );
}

export function FieldStories() {
  const [skills, setSkills] = useState(["react", "postgres"]);
  const [tags, setTags] = useState(["React", "Node.js"]);
  const [model, setModel] = useState<string>(LLM_MODELS.BEAM_CONTRIBUTOR);

  return (
    <>
      <Story
        title="Tutti i campi insieme"
        file="ui/ui-customizations"
        note="Stesso sfondo, stesso bordo, stesso raggio, stessa altezza."
      >
        <Columns>
          <Input aria-label="Testo" defaultValue="Testo" />
          <LevelSelect aria-label="Livello" defaultValue="middle" />
          <DatePicker aria-label="Data" defaultValue="2026-12-18" />
          <TimeInput aria-label="Ora" defaultValue="14:30" />
          <NumberDemo label="Numero" defaultValue={3} />
          <PasswordInput aria-label="Password" defaultValue="segreta" />
          <InputGroup>
            <InputGroupAddon>
              <Search className="size-4" aria-hidden />
            </InputGroupAddon>
            <InputGroupInput aria-label="Cerca" placeholder="Cerca…" />
          </InputGroup>
          <MultiSelect
            ariaLabel="Competenze"
            options={SKILLS}
            selected={skills}
            onChange={setSkills}
          />
          <TagInput aria-label="Tag" value={tags} onValueChange={setTags} />
        </Columns>
      </Story>
      <Story title="Field, Label e Input" file="ui/field, ui/label, ui/input">
        <Columns>
          <Field>
            <FieldLabel htmlFor="sb-empty">Vuoto</FieldLabel>
            <Input id="sb-empty" placeholder="Segnaposto" />
            <FieldDescription>Descrizione del campo.</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="sb-filled">Compilato</FieldLabel>
            <Input id="sb-filled" defaultValue="Sviluppatore frontend" />
          </Field>
          <Field invalid>
            <FieldLabel htmlFor="sb-error">Con errore</FieldLabel>
            <Input id="sb-error" aria-invalid defaultValue="abc" />
            <FieldError>Inserisci un indirizzo valido.</FieldError>
          </Field>
          <Field>
            <FieldLabel htmlFor="sb-disabled">Disabilitato</FieldLabel>
            <Input id="sb-disabled" disabled defaultValue="Non modificabile" />
          </Field>
          <Field>
            <FieldLabel htmlFor="sb-file">File</FieldLabel>
            <Input id="sb-file" type="file" />
          </Field>
          <div className="flex flex-col gap-2">
            <Label htmlFor="sb-label">Label da sola</Label>
            <Input id="sb-label" />
          </div>
        </Columns>
      </Story>
      <Story title="Textarea" file="ui/textarea">
        <Columns>
          <Textarea aria-label="Vuota" placeholder="Scrivi una nota…" />
          <Textarea aria-label="Con errore" aria-invalid defaultValue="Corta" />
          <Textarea aria-label="Disabilitata" disabled defaultValue="Bloccata" />
        </Columns>
      </Story>
      <Story title="InputGroup" file="ui/input-group">
        <Columns>
          <InputGroup>
            <InputGroupInput aria-label="Durata" defaultValue="45" />
            <InputGroupAddon align="inline-end">
              <InputGroupText>minuti</InputGroupText>
            </InputGroupAddon>
          </InputGroup>
          <InputGroup>
            <InputGroupInput aria-label="Messaggio" placeholder="Messaggio" />
            <InputGroupAddon align="inline-end">
              <InputGroupButton size="icon-xs" aria-label="Invia">
                <Send />
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
          <InputGroup>
            <InputGroupTextarea aria-label="Nota" placeholder="Nota lunga" />
            <InputGroupAddon align="block-end">
              <InputGroupButton>Riscrivi</InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
        </Columns>
      </Story>
      <Story title="Select" file="ui/select">
        <Columns>
          <LevelSelect aria-label="Vuoto" />
          <LevelSelect aria-label="Con errore" invalid />
          <LevelSelect aria-label="Bloccato" disabled defaultValue="senior" />
          <LevelSelect aria-label="Piccolo" size="sm" defaultValue="junior" />
        </Columns>
        <Row label="Modello AI (ui/llm-model-select)">
          <LLMModelSelect
            value={model}
            onValueChange={setModel}
            className="w-full max-w-sm"
          />
        </Row>
      </Story>
      <Story title="Combobox e MultiSelect" file="ui/combobox, ui/multi-select">
        <Columns>
          <Combobox items={LEVELS}>
            <ComboboxInput
              aria-label="Livello"
              placeholder="Cerca un livello"
            />
            <ComboboxContent>
              <ComboboxEmpty>Nessun risultato</ComboboxEmpty>
              <ComboboxList>
                {LEVELS.map((level) => (
                  <ComboboxItem key={level.value} value={level.value}>
                    {level.label}
                  </ComboboxItem>
                ))}
              </ComboboxList>
            </ComboboxContent>
          </Combobox>
          <MultiSelect
            ariaLabel="Competenze per area"
            options={SKILLS}
            selected={skills}
            onChange={setSkills}
            grouped
            showClear
          />
          <MultiSelect
            ariaLabel="Competenze bloccate"
            options={SKILLS}
            selected={["java"]}
            onChange={() => {}}
            disabled
          />
          <MultiSelect
            ariaLabel="Competenze con errore"
            options={SKILLS}
            selected={[]}
            onChange={() => {}}
            invalid
          />
        </Columns>
      </Story>
      <Story
        title="Data, ora e numero"
        file="ui/date-picker, ui/time-input, ui/number-input"
      >
        <Columns>
          <DatePicker aria-label="Data vuota" />
          <DatePicker
            aria-label="Data bloccata"
            defaultValue="2026-12-18"
            disabled
          />
          <TimeInput aria-label="Ora vuota" />
          <TimeInput aria-label="Ora bloccata" defaultValue="09:00" disabled />
          <NumberDemo label="Numero vuoto" />
          <NumberDemo label="Numero bloccato" defaultValue={5} disabled />
        </Columns>
      </Story>
      <Story title="Password e tag" file="ui/password-input, ui/tag-input">
        <Columns>
          <PasswordInput aria-label="Password vuota" placeholder="Password" />
          <PasswordInput
            aria-label="Password con errore"
            aria-invalid
            defaultValue="123"
          />
          <TagInput
            aria-label="Tag cancellabili"
            value={tags}
            onValueChange={setTags}
            showClear
          />
          <TagInput
            aria-label="Tag bloccati"
            value={["Java"]}
            onValueChange={() => {}}
            disabled
          />
        </Columns>
      </Story>
      <Story title="FileUpload" file="ui/file-upload">
        <Columns>
          <FileUpload label="Curriculum" onFileSelect={() => {}} />
          <FileUpload
            label="Con errore"
            error="Il file supera 10 MB."
            onFileSelect={() => {}}
          />
          <FileUpload label="Bloccato" disabled onFileSelect={() => {}} />
        </Columns>
      </Story>
      <Story title="Riga di filtri" file="ui/input, ui/select, ui/button">
        <Row label="Campo, select e pulsante sulla stessa riga">
          <Input aria-label="Cerca" placeholder="Cerca…" className="w-48" />
          <div className="w-40">
            <LevelSelect aria-label="Filtro livello" />
          </div>
          <Button size="lg" variant="outline">
            Azzera
          </Button>
        </Row>
      </Story>
    </>
  );
}
