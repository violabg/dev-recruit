"use client";

import { ApplyForm } from "@/components/recruiting/apply-form";
import {
  PositionDetails,
  positionMeta,
} from "@/components/recruiting/position-details";
import {
  Accordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import {
  Stepper,
  StepperIndicator,
  StepperItem,
  StepperList,
  StepperPanel,
  StepperSeparator,
  StepperTitle,
  StepperTrigger,
} from "@/components/ui/stepper";
import type { PublicPosition } from "@/lib/data/positions";
import { cn } from "cn";
import { ArrowRight, Check, ChevronDown, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/** Same limit as the candidate schema */
const MAX_POSITIONS = 10;

/**
 * The public apply flow in two steps: pick one or more open positions from
 * the list, then fill in personal data and CV.
 */
export function ApplyFlow({ positions }: { positions: PublicPosition[] }) {
  const [chosenIds, setChosenIds] = useState<string[]>([]);
  const [step, setStep] = useState<"choose" | "details">("choose");
  const topRef = useRef<HTMLDivElement>(null);

  const chosen = chosenIds
    .map((id) => positions.find((position) => position.id === id))
    .filter((position): position is PublicPosition => !!position);

  const focusStep = useRef(false);
  useEffect(() => {
    if (!focusStep.current) return;
    focusStep.current = false;
    topRef.current?.querySelector<HTMLElement>("section:not([hidden]) h2")?.focus({ preventScroll: true });
    topRef.current?.scrollIntoView?.({ block: "start" });
  }, [step]);

  const goTo = (next: "choose" | "details") => {
    focusStep.current = true;
    setStep(next);
  };

  const toggle = (id: string) =>
    setChosenIds((ids) =>
      ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id],
    );

  const remove = (id: string) => {
    const rest = chosenIds.filter((other) => other !== id);
    setChosenIds(rest);
    if (rest.length === 0) goTo("choose");
  };

  return (
    <div ref={topRef} className="flex flex-col gap-8 mx-auto max-w-3xl scroll-mt-6">
      <Stepper
        aria-label="Passi della candidatura"
        value={step}
        onValueChange={(next, details) => {
          if (next === "details" && chosenIds.length === 0) {
            details.cancel();
            return;
          }
          if (next === "choose" || next === "details") {
            goTo(next);
          }
        }}
        className="gap-8"
      >
        <StepperList className="mx-auto w-full max-w-sm">
          <StepperItem
            value="choose"
            completed={chosenIds.length > 0}
            className="flex-1"
          >
            <StepperTrigger>
              <StepperIndicator>
                {step === "details" ? <Check className="size-3.5" aria-hidden /> : 1}
              </StepperIndicator>
              <StepperTitle>Scegli le posizioni</StepperTitle>
            </StepperTrigger>
            <StepperSeparator />
          </StepperItem>
          <StepperItem value="details" disabled={chosenIds.length === 0}>
            <StepperTrigger>
              <StepperIndicator>2</StepperIndicator>
              <StepperTitle>I tuoi dati</StepperTitle>
            </StepperTrigger>
          </StepperItem>
        </StepperList>

        <StepperPanel value="choose">
          <section aria-labelledby="open-positions" className="pb-24">
            <h2
              tabIndex={-1}
              id="open-positions"
              className="mb-4 font-display font-bold text-heading text-xl"
            >
              Posizioni aperte
            </h2>
            <Accordion
              multiple
              defaultValue={positions[0] ? [positions[0].id] : []}
              className="gap-3"
            >
              {positions.map((position) => (
                <PositionRow
                  key={position.id}
                  position={position}
                  isChosen={chosenIds.includes(position.id)}
                  canAdd={chosenIds.length < MAX_POSITIONS}
                  onToggle={() => toggle(position.id)}
                />
              ))}
            </Accordion>

            {chosen.length > 0 && (
              <div className="bottom-4 sticky flex sm:flex-row flex-col sm:justify-between sm:items-center gap-3 bg-[color-mix(in_oklch,var(--warning)_10%,var(--card))] shadow-lg shadow-warning/15 mt-6 p-4 border-2 border-warning rounded-xl">
                <div className="flex flex-col gap-0.5">
                  <p className="font-semibold text-heading" aria-live="polite">
                    {chosen.length === 1
                      ? "1 posizione scelta"
                      : `${chosen.length} posizioni scelte`}
                  </p>
                  <p className="text-muted-foreground text-sm">
                    Puoi sceglierne altre, poi continua con i tuoi dati e il CV.
                  </p>
                </div>
                <Button size="lg" onClick={() => goTo("details")}>
                  Continua
                  <ArrowRight />
                </Button>
              </div>
            )}
          </section>
        </StepperPanel>

        <StepperPanel value="details" keepMounted>
          <section className="bg-card p-5 sm:p-6 border rounded-xl">
            <ApplyForm
              positionIds={chosenIds}
              header={
                <div>
                  <h2 tabIndex={-1} className="mb-3 font-display font-bold text-heading text-xl">
                    Ti candidi per
                  </h2>
                  <ul className="flex flex-col gap-2">
                    {chosen.map((position) => (
                      <li
                        key={position.id}
                        className="flex items-center gap-3 bg-primary/5 px-4 py-3 border border-primary/25 rounded-lg"
                      >
                        <div className="min-w-0">
                          <p className="font-display font-semibold text-heading">
                            {position.title}
                          </p>
                          <p className="text-muted-foreground text-xs">
                            {positionMeta(position)}
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="ml-auto"
                          aria-label={`Togli ${position.title}`}
                          onClick={() => remove(position.id)}
                        >
                          <X />
                        </Button>
                      </li>
                    ))}
                  </ul>
                  <Button
                    type="button"
                    variant="link"
                    className="mt-2 px-0"
                    onClick={() => goTo("choose")}
                  >
                    <Plus />
                    Aggiungi altre posizioni
                  </Button>
                </div>
              }
            />
          </section>
        </StepperPanel>
      </Stepper>
    </div>
  );
}

function PositionRow({
  position,
  isChosen,
  canAdd,
  onToggle,
}: {
  position: PublicPosition;
  isChosen: boolean;
  canAdd: boolean;
  onToggle: () => void;
}) {
  return (
    <AccordionItem
      value={position.id}
      className={cn(
        "bg-card border rounded-xl overflow-hidden",
        isChosen && "border-primary shadow-[inset_4px_0_0_var(--primary)]",
      )}
    >
      <AccordionHeader>
        <AccordionTrigger
          data-demo-position-trigger={position.id}
          className="group/trigger flex items-center gap-4 hover:bg-muted/40 px-5 py-4 w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        >
          <div className="min-w-0">
            <p className="font-title text-heading text-lg">
              {position.title}
            </p>
            <p className="text-muted-foreground text-sm">
              {positionMeta(position)}
            </p>
          </div>
          {isChosen && (
            <span className="flex items-center gap-1 ml-auto font-medium text-primary-ink text-xs">
              <Check className="size-3.5" />
              Scelta
            </span>
          )}
          <ChevronDown
            aria-hidden
            className={cn(
              "size-5 text-muted-foreground transition-transform group-data-open/trigger:rotate-180 shrink-0",
              !isChosen && "ml-auto",
            )}
          />
        </AccordionTrigger>
      </AccordionHeader>
      <AccordionPanel className="px-5 pt-4 pb-5 border-t">
        <PositionDetails position={position} />
        <div className="flex justify-end mt-5">
          {isChosen ? (
            <Button variant="outline" onClick={onToggle}>
              <X />
              Togli dalla candidatura
            </Button>
          ) : (
            <Button data-apply-position={position.id} onClick={onToggle} disabled={!canAdd}>
              <Plus />
              Candidati per questa posizione
            </Button>
          )}
        </div>
      </AccordionPanel>
    </AccordionItem>
  );
}
