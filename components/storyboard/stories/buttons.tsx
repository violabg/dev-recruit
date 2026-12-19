"use client";

import { Row, Story } from "@/components/storyboard/story";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Toggle, ToggleGroup } from "@/components/ui/toggle";
import {
  Toolbar,
  ToolbarButton,
  ToolbarSeparator,
} from "@/components/ui/toolbar";
import {
  ArrowRight,
  Bold,
  Copy,
  Italic,
  Loader2,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";

const VARIANTS = [
  "default",
  "outline",
  "secondary",
  "ghost",
  "success",
  "destructive",
  "ghostDestructive",
  "link",
] as const;

const SIZES = [
  { size: "xs", icon: "icon-xs" },
  { size: "sm", icon: "icon-sm" },
  { size: "default", icon: "icon" },
  { size: "lg", icon: "icon-lg" },
] as const;

export function ButtonStories() {
  return (
    <>
      <Story title="Button" file="ui/button">
        <Row label="Varianti">
          {VARIANTS.map((variant) => (
            <Button key={variant} variant={variant}>
              {variant}
            </Button>
          ))}
        </Row>
        <Row label="Disabilitati">
          {VARIANTS.map((variant) => (
            <Button key={variant} variant={variant} disabled>
              {variant}
            </Button>
          ))}
        </Row>
        <Row label="Con icona e in corso">
          <Button>
            <Plus /> Nuova posizione
          </Button>
          <Button variant="outline">
            Continua <ArrowRight />
          </Button>
          <Button disabled>
            <Loader2 className="animate-spin" /> Salvataggio…
          </Button>
        </Row>
        {SIZES.map(({ size, icon }) => (
          <Row key={size} label={`${size} con ${icon}: stessa altezza`}>
            <Button size={size}>Salva</Button>
            <Button size={size} variant="outline">
              Annulla
            </Button>
            <Button size={icon} variant="outline" aria-label="Modifica">
              <Pencil />
            </Button>
            <Button size={icon} variant="ghost" aria-label="Copia">
              <Copy />
            </Button>
            <Button size={icon} variant="destructive" aria-label="Elimina">
              <Trash2 />
            </Button>
          </Row>
        ))}
        <Row label="Accanto a un campo: lg e icon-lg">
          <Input
            aria-label="Nome"
            placeholder="Nome del candidato"
            className="w-56"
          />
          <Button size="lg">Aggiungi</Button>
          <Button size="icon-lg" variant="outline" aria-label="Modifica">
            <Pencil />
          </Button>
        </Row>
      </Story>
      <Story title="Toggle" file="ui/toggle">
        {(["default", "outline", "ghost"] as const).map((variant) => (
          <Row key={variant} label={variant}>
            <Toggle variant={variant}>Spento</Toggle>
            <Toggle variant={variant} defaultPressed>
              Acceso
            </Toggle>
            <Toggle variant={variant} disabled>
              Disabilitato
            </Toggle>
          </Row>
        ))}
        <Row label="Gruppo">
          <ToggleGroup aria-label="Formato" defaultValue={["bold"]}>
            <Toggle value="bold" aria-label="Grassetto">
              <Bold />
            </Toggle>
            <Toggle value="italic" aria-label="Corsivo">
              <Italic />
            </Toggle>
          </ToggleGroup>
        </Row>
      </Story>
      <Story title="Toolbar" file="ui/toolbar">
        <Toolbar aria-label="Azioni domanda">
          <ToolbarButton
            render={
              <Button size="icon-sm" variant="ghost" aria-label="Modifica" />
            }
          >
            <Pencil />
          </ToolbarButton>
          <ToolbarButton
            render={<Button size="icon-sm" variant="ghost" aria-label="Copia" />}
          >
            <Copy />
          </ToolbarButton>
          <ToolbarSeparator />
          <ToolbarButton
            render={
              <Button
                size="icon-sm"
                variant="ghostDestructive"
                aria-label="Elimina"
              />
            }
          >
            <Trash2 />
          </ToolbarButton>
        </Toolbar>
      </Story>
    </>
  );
}
