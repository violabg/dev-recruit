"use client";

import { Columns, Row, Story } from "@/components/storyboard/story";
import {
  Accordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Avatar,
  AvatarBadge,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
} from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
} from "@/components/ui/code-block";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Resizable,
  ResizableHandle,
  ResizablePanel,
} from "@/components/ui/resizable";
import { Separator } from "@/components/ui/separator";
import {
  SortableHandle,
  SortableItem,
  SortableList,
} from "@/components/ui/sortable-list-parts";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TableRowLink } from "@/components/ui/table-row-link";
import { Timeline, TimelineItem } from "@/components/ui/timeline";
import type { Route } from "next";
import { GripVertical } from "lucide-react";
import { useState } from "react";

const ROWS = [
  { title: "Sviluppatore frontend", area: "Frontend", count: 12 },
  { title: "Data engineer", area: "Data", count: 4 },
  { title: "Sviluppatore backend", area: "Backend", count: 0 },
];

const CODE = ["function somma(a, b) {", "  return a + b;", "}"];

const PHASES: Record<string, string> = {
  screening: "Colloquio conoscitivo",
  test: "Prova tecnica",
  final: "Colloquio finale",
};

export function DataStories() {
  const [order, setOrder] = useState(Object.keys(PHASES));

  return (
    <>
      <Story title="Card" file="ui/card">
        <Columns>
          {(["default", "sm"] as const).map((size) => (
            <Card key={size} size={size}>
              <CardHeader>
                <CardTitle>Prova tecnica</CardTitle>
                <CardDescription>Dimensione {size}</CardDescription>
                <CardAction>
                  <Button size="sm" variant="outline">
                    Apri
                  </Button>
                </CardAction>
              </CardHeader>
              <CardContent>Tre domande, quarantacinque minuti.</CardContent>
              <CardFooter>Aggiornata ieri</CardFooter>
            </Card>
          ))}
        </Columns>
      </Story>
      <Story title="Table" file="ui/table, ui/table-row-link">
        <div className="border rounded-xl overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Posizione</TableHead>
                <TableHead>Area</TableHead>
                <TableHead className="text-right">Candidature</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ROWS.map((row) => (
                <TableRow key={row.title} className="group">
                  <TableCell className="relative">
                    <TableRowLink href={"#table" as Route}>
                      {row.title}
                    </TableRowLink>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{row.area}</Badge>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.count}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Story>
      <Story title="Badge" file="ui/badge">
        <Row label="Varianti">
          {(
            [
              "default",
              "secondary",
              "outline",
              "ghost",
              "destructive",
              "link",
            ] as const
          ).map((variant) => (
            <Badge key={variant} variant={variant}>
              {variant}
            </Badge>
          ))}
        </Row>
      </Story>
      <Story title="Avatar" file="ui/avatar">
        <Row label="Dimensioni, segnale e gruppo">
          {(["sm", "default", "lg"] as const).map((size) => (
            <Avatar key={size} size={size}>
              <AvatarFallback>AB</AvatarFallback>
              <AvatarBadge />
            </Avatar>
          ))}
          <AvatarGroup>
            {["AB", "CD", "EF"].map((initials) => (
              <Avatar key={initials}>
                <AvatarFallback>{initials}</AvatarFallback>
              </Avatar>
            ))}
            <AvatarGroupCount>+3</AvatarGroupCount>
          </AvatarGroup>
        </Row>
      </Story>
      <Story
        title="Accordion e Collapsible"
        file="ui/accordion, ui/collapsible"
        note="Senza stile proprio: lo dà la pagina che li usa."
      >
        <Columns>
          <Accordion defaultValue={["one"]}>
            {["one", "two"].map((value) => (
              <AccordionItem key={value} value={value} className="border-b">
                <AccordionHeader>
                  <AccordionTrigger className="py-3 w-full font-medium text-left">
                    {value === "one" ? "Prima domanda" : "Seconda domanda"}
                  </AccordionTrigger>
                </AccordionHeader>
                <AccordionPanel className="pb-3 text-sm">
                  Testo della risposta.
                </AccordionPanel>
              </AccordionItem>
            ))}
          </Accordion>
          <Collapsible defaultOpen>
            <CollapsibleTrigger className="font-medium">
              Mostra o nascondi
            </CollapsibleTrigger>
            <CollapsibleContent className="pt-2 text-sm">
              Contenuto richiudibile.
            </CollapsibleContent>
          </Collapsible>
        </Columns>
      </Story>
      <Story title="CodeBlock" file="ui/code-block">
        <CodeBlock>
          <CodeBlockHeader>
            <CodeBlockTitle>javascript</CodeBlockTitle>
            <CodeBlockActions>
              <CodeBlockCopyButton value={CODE.join("\n")} />
            </CodeBlockActions>
          </CodeBlockHeader>
          <CodeBlockContent lineNumbers>
            {CODE.map((line) => (
              <CodeBlockLine key={line}>{line}</CodeBlockLine>
            ))}
          </CodeBlockContent>
        </CodeBlock>
      </Story>
      <Story title="Lista riordinabile" file="ui/sortable-list-parts">
        <SortableList
          aria-label="Fasi"
          value={order}
          onValueChange={setOrder}
          className="flex flex-col gap-2 max-w-md"
        >
          {({ order: keys }) =>
            keys.map((key) => (
              <SortableItem
                key={key}
                value={key}
                className="flex items-center gap-2 bg-card data-dragging:shadow-md p-2 border rounded-lg data-dragging:[translate:var(--drag-x,0)_var(--drag-y,0)]"
              >
                <SortableHandle
                  value={key}
                  aria-label={`Riordina ${PHASES[key]}`}
                  className="inline-flex justify-center items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring size-8 text-muted-foreground cursor-grab"
                >
                  <GripVertical className="size-4" aria-hidden />
                </SortableHandle>
                {PHASES[key]}
              </SortableItem>
            ))
          }
        </SortableList>
      </Story>
      <Story title="Timeline" file="ui/timeline">
        <Timeline aria-label="Storia">
          {Object.values(PHASES).map((phase) => (
            <TimelineItem key={phase} className="ps-4 border-s-2">
              {phase}
            </TimelineItem>
          ))}
        </Timeline>
      </Story>
      <Story title="Resizable" file="ui/resizable">
        <Resizable className="border rounded-md h-40">
          <ResizablePanel defaultSize={40} minSize={20} className="p-3">
            Codice
          </ResizablePanel>
          <ResizableHandle aria-label="Ridimensiona" />
          <ResizablePanel defaultSize={60} minSize={20} className="p-3">
            Soluzione
          </ResizablePanel>
        </Resizable>
      </Story>
      <Story title="Separator" file="ui/separator">
        <Separator />
        <div className="flex items-center gap-3 h-5 text-sm">
          Uno <Separator orientation="vertical" /> Due
        </div>
      </Story>
    </>
  );
}
