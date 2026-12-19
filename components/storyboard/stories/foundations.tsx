import {
  BrandLockup,
  SpindoxLogo,
  SpindoxSegno,
} from "@/components/brand/spindox";
import { Row, Story } from "@/components/storyboard/story";
import { cn } from "cn";

const SWATCHES = [
  {
    label: "Superfici",
    items: [
      ["background", "bg-background"],
      ["band", "bg-band"],
      ["card", "bg-card"],
      ["popover", "bg-popover"],
      ["muted", "bg-muted"],
      ["skeleton", "bg-skeleton"],
      ["accent", "bg-accent"],
      ["field", "bg-field"],
      ["field-hover", "bg-field-hover"],
      ["sidebar", "bg-sidebar"],
      ["brand-green", "bg-brand-green"],
    ],
  },
  {
    label: "Ruoli",
    items: [
      ["primary", "bg-primary"],
      ["secondary", "bg-secondary"],
      ["success", "bg-success"],
      ["warning", "bg-warning"],
      ["destructive", "bg-destructive"],
      ["border", "bg-border"],
      ["input", "bg-input"],
      ["ring", "bg-ring"],
    ],
  },
  {
    label: "Stati e percorso",
    items: [
      ["stage-pending", "bg-stage-pending"],
      ["stage-progress", "bg-stage-progress"],
      ["stage-done", "bg-stage-done"],
      ["stage-cancelled", "bg-stage-cancelled"],
      ["stage-expired", "bg-stage-expired"],
      ["track-rail", "bg-track-rail"],
      ["track-done", "bg-track-done"],
      ["track-warn", "bg-track-warn"],
    ],
  },
  {
    label: "Sezioni e grafici",
    items: [
      ["section-positions", "bg-section-positions"],
      ["section-candidates", "bg-section-candidates"],
      ["section-exercises", "bg-section-exercises"],
      ["section-presets", "bg-section-presets"],
      ["section-settings", "bg-section-settings"],
      ["chart-1", "bg-chart-1"],
      ["chart-2", "bg-chart-2"],
      ["chart-3", "bg-chart-3"],
      ["chart-4", "bg-chart-4"],
      ["chart-5", "bg-chart-5"],
    ],
  },
] as const;

const TEXTS = [
  ["heading", "text-heading"],
  ["foreground", "text-foreground"],
  ["muted-foreground", "text-muted-foreground"],
  ["primary", "text-primary"],
  ["primary-ink", "text-primary-ink"],
  ["success", "text-success"],
  ["warning", "text-warning"],
  ["destructive", "text-destructive"],
] as const;

const TINTS = [
  ["primary", "bg-primary/10 text-primary-ink"],
  ["success", "bg-success/10 text-success"],
  ["warning", "bg-warning/10 text-warning"],
  ["destructive", "bg-destructive/10 text-destructive"],
] as const;

export function FoundationStories() {
  return (
    <>
      <Story title="Colori" file="app/theme.css">
        {SWATCHES.map(({ label, items }) => (
          <Row key={label} label={label} className="items-start">
            {items.map(([name, className]) => (
              <div key={name} className="flex flex-col gap-1 w-24">
                <span className={cn("border rounded-md h-10", className)} />
                <span className="text-xs wrap-anywhere">{name}</span>
              </div>
            ))}
          </Row>
        ))}
        <Row label="Testo: deve restare leggibile su ogni sfondo">
          {TEXTS.map(([name, className]) => (
            <span key={name} className={cn("text-sm", className)}>
              {name}
            </span>
          ))}
        </Row>
        <Row label="Tinte con testo">
          {TINTS.map(([name, className]) => (
            <span
              key={name}
              className={cn("px-2.5 py-1 rounded-md text-sm", className)}
            >
              {name}
            </span>
          ))}
        </Row>
      </Story>
      <Story title="Testi" file="app/layout.tsx">
        <div className="flex flex-col gap-3">
          <p className="font-title text-[2rem] text-heading leading-tight">
            Titolo di pagina, Libre Caslon
          </p>
          <p className="font-display font-bold text-heading text-xl">
            Titolo di sezione, Red Hat Display
          </p>
          <p className="max-w-prose">
            Testo corrente. La candidatura passa alla fase successiva quando il
            responsabile decide.
          </p>
          <p className="text-muted-foreground text-sm">
            Testo secondario, per spiegazioni e date.
          </p>
          <p className="font-mono text-sm">const codice = 42;</p>
        </div>
      </Story>
      <Story
        title="Marchio"
        file="components/brand/spindox"
        note="Il logo è solo nero o bianco."
      >
        <Row label="Logo, segno, marchio con prodotto" className="gap-8">
          <SpindoxLogo />
          <SpindoxSegno />
          <SpindoxSegno className="text-primary" />
          <BrandLockup />
        </Row>
      </Story>
    </>
  );
}
