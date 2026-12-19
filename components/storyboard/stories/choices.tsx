"use client";

import { Columns, Row, Story } from "@/components/storyboard/story";
import { Checkbox, CheckboxGroup } from "@/components/ui/checkbox";
import { ChoicePills } from "@/components/ui/choice-pills";
import { Label } from "@/components/ui/label";
import {
  Listbox,
  ListboxItem,
  ListboxItemIndicator,
} from "@/components/ui/listbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@/components/ui/segmented-control";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { useState } from "react";

const RATINGS = [
  { value: "no", label: "No" },
  { value: "maybe", label: "Forse" },
  { value: "yes", label: "Sì" },
] as const;

const QUESTIONS = [
  { value: "q1", label: "Differenza tra useMemo e useCallback" },
  { value: "q2", label: "Come funziona l'event loop" },
  { value: "q3", label: "Indici in PostgreSQL", disabled: true },
];

export function ChoiceStories() {
  const [rating, setRating] = useState<"no" | "maybe" | "yes" | null>("maybe");

  return (
    <>
      <Story title="Checkbox" file="ui/checkbox">
        <Row label="Stati" className="gap-6">
          <Label>
            <Checkbox /> Vuota
          </Label>
          <Label>
            <Checkbox defaultChecked /> Selezionata
          </Label>
          <Label>
            <Checkbox defaultChecked="indeterminate" /> Parziale
          </Label>
          <Label>
            <Checkbox aria-invalid /> Con errore
          </Label>
          <Label>
            <Checkbox disabled /> Bloccata
          </Label>
          <Label>
            <Checkbox disabled defaultChecked /> Bloccata e selezionata
          </Label>
        </Row>
        <Row label="Gruppo">
          <CheckboxGroup
            aria-label="Aree"
            defaultValue={["frontend"]}
            className="flex gap-6"
          >
            <Label>
              <Checkbox value="frontend" /> Frontend
            </Label>
            <Label>
              <Checkbox value="backend" /> Backend
            </Label>
          </CheckboxGroup>
        </Row>
      </Story>
      <Story title="RadioGroup" file="ui/radio-group">
        <RadioGroup aria-label="Modalità" defaultValue="remote">
          <Label>
            <RadioGroupItem value="remote" /> Da remoto
          </Label>
          <Label>
            <RadioGroupItem value="office" /> In sede
          </Label>
          <Label>
            <RadioGroupItem value="hybrid" disabled /> Ibrida (bloccata)
          </Label>
        </RadioGroup>
      </Story>
      <Story title="Switch" file="ui/switch">
        <Row label="Stati" className="gap-6">
          <Label>
            <Switch /> Spento
          </Label>
          <Label>
            <Switch defaultChecked /> Acceso
          </Label>
          <Label>
            <Switch disabled /> Bloccato
          </Label>
          <Label>
            <Switch disabled defaultChecked /> Bloccato e acceso
          </Label>
        </Row>
      </Story>
      <Story
        title="SegmentedControl"
        file="ui/segmented-control"
        note="Si deve capire a colpo d'occhio quale voce è scelta."
      >
        <SegmentedControl aria-label="Vista" defaultValue="table">
          <SegmentedControlIndicator />
          <SegmentedControlItem value="table">Tabella</SegmentedControlItem>
          <SegmentedControlItem value="grid">Griglia</SegmentedControlItem>
          <SegmentedControlItem value="board">Bacheca</SegmentedControlItem>
        </SegmentedControl>
      </Story>
      <Story title="ChoicePills" file="ui/choice-pills">
        <Columns>
          <ChoicePills
            label="Giudizio"
            options={RATINGS}
            value={rating}
            onChange={setRating}
          />
          <ChoicePills
            label="Giudizio bloccato"
            options={RATINGS}
            value="yes"
            onChange={() => {}}
            disabled
          />
        </Columns>
      </Story>
      <Story title="Listbox" file="ui/listbox">
        <Listbox
          multiple
          aria-label="Domande"
          defaultValue={["q1"]}
          className="flex flex-col gap-2 outline-none max-w-lg"
        >
          {QUESTIONS.map((question) => (
            <ListboxItem
              key={question.value}
              value={question.value}
              disabled={question.disabled}
            >
              {question.label}
              <ListboxItemIndicator className="ml-auto" />
            </ListboxItem>
          ))}
        </Listbox>
      </Story>
      <Story title="Slider" file="ui/slider">
        <Columns>
          <Slider aria-label="Punteggio" defaultValue={40} />
          <Slider aria-label="Intervallo" defaultValue={[20, 70]} />
          <Slider aria-label="Bloccato" defaultValue={60} disabled />
        </Columns>
      </Story>
    </>
  );
}
