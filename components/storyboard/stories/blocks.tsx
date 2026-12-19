import {
  Fact,
  FactStrip,
  FactStripSkeleton,
} from "@/components/detail-blocks";
import {
  QueueList,
  QueueRow,
  QueueSummary,
  StationLine,
  StationStop,
  StationTrack,
  type Station,
} from "@/components/flow";
import PageHeader from "@/components/page-header";
import { Story } from "@/components/storyboard/story";
import { Button } from "@/components/ui/button";
import { ActionBar, WorkSection } from "@/components/work-section";
import { CalendarDays, MapPin, User } from "lucide-react";
import type { Route } from "next";

const HREF = "#blocks" as Route;

const STATIONS: Station[] = [
  { key: "triage", label: "Triage", state: "done" },
  { key: "intro", label: "Conoscitivo", state: "done" },
  {
    key: "test",
    label: "Prova tecnica",
    state: "current",
    hint: "da 2 giorni",
  },
  { key: "final", label: "Decisione", state: "todo" },
];

export function BlockStories() {
  return (
    <>
      <Story
        title="PageHeader e percorso"
        file="page-header, flow"
        note="La linea in basso prende il colore della sezione."
      >
        <div className="border rounded-xl overflow-hidden">
          <div className="[&>header]:m-0 [&>header]:p-6">
            <PageHeader
              title="Sviluppatore frontend"
              description="Posizione aperta, quattro candidati in corso."
              breadcrumbs={[
                { label: "Posizioni", href: HREF },
                { label: "Sviluppatore frontend" },
              ]}
              actionBtns={
                <>
                  <Button>Aggiungi candidato</Button>
                  <Button variant="outline">Modifica</Button>
                </>
              }
            >
              <StationTrack label="Percorso" stations={STATIONS} />
            </PageHeader>
          </div>
        </div>
      </Story>
      <Story title="Code di lavoro" file="flow">
        <QueueSummary
          items={[
            { key: "a", label: "Da valutare", count: 3, href: HREF },
            { key: "b", label: "Da decidere", count: 0, href: HREF },
            {
              key: "c",
              label: "Da preparare",
              count: 2,
              href: HREF,
              tone: "warn",
            },
          ]}
        />
        <StationLine>
          <StationStop title="Da valutare" count={1} tone="active">
            <QueueList>
              <QueueRow
                href={HREF}
                title="Candidato di prova"
                context="Sviluppatore frontend"
                detail="da ieri"
                verb="Valuta"
                primary
              />
              <QueueRow
                href={HREF}
                title="Secondo candidato"
                context="Data engineer"
                verb="Apri"
              />
            </QueueList>
          </StationStop>
          <StationStop title="Da preparare" count={2} tone="warn" />
          <StationStop title="Da decidere" count={0} tone="clear" />
        </StationLine>
      </Story>
      <Story title="Blocchi di dettaglio" file="detail-blocks">
        <FactStrip>
          <Fact icon={User} label="Responsabile">
            tu
          </Fact>
          <Fact icon={MapPin} label="Sede">
            Milano
          </Fact>
          <Fact icon={CalendarDays} label="Apertura">
            12 dicembre 2026
          </Fact>
        </FactStrip>
        <FactStripSkeleton labels={["Responsabile", "Sede", "Apertura"]} />
      </Story>
      <Story title="WorkSection e ActionBar" file="work-section">
        <div className="gap-4 grid @2xl/page:grid-cols-2">
          {(["plain", "active", "exercise", "shared"] as const).map((tone) => (
            <WorkSection
              key={tone}
              title={tone}
              tone={tone}
              description="Descrizione della sezione."
            >
              Contenuto
            </WorkSection>
          ))}
        </div>
        <ActionBar hint="Modifiche non salvate">
          <Button variant="outline">Annulla</Button>
          <Button>Salva</Button>
        </ActionBar>
      </Story>
    </>
  );
}
