"use client";
import { routes } from "@/lib/routes";
import { type Preset } from "@/lib/data/presets";
import { QuestionType } from "@/lib/schemas";
import { DEFAULT_GENERATION_MODEL } from "@/lib/services/ai/models";
import { getPresetIcon } from "@/lib/utils/preset-icons";
import { ChevronsUpDown, Lightbulb } from "lucide-react";
import { Suspense, use, useState } from "react";
import { Badge } from "../ui/badge";
import Link from "next/link";
import { Button, buttonVariants } from "../ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "../ui/collapsible";

export type Props = {
  onGeneratePreset: (
    type: QuestionType,
    preset: string,
    options: any
  ) => Promise<void>;
  loading: boolean;
  /**
   * Presets fetched on the server (cached, tag "presets") and passed down as
   * an un-awaited promise. Unwrapped with `use()` so the list is part of the
   * server render rather than refetched on every mount.
   */
  presetsPromise: Promise<Preset[]>;
};

export function PresetGenerationButtonsFallback() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Lightbulb className="w-5 h-5" />
          Preset intelligenti di domande
        </CardTitle>
        <CardDescription>
          <Button variant="outline" disabled>
            Genera domande automaticamente utilizzando preset predefiniti
            <ChevronsUpDown />
            <span className="sr-only">Espandi</span>
          </Button>
        </CardDescription>
      </CardHeader>
    </Card>
  );
}

export function PresetGenerationButtons(props: Props) {
  return (
    <Suspense fallback={<PresetGenerationButtonsFallback />}>
      <PresetGenerationButtonsContent {...props} />
    </Suspense>
  );
}

function PresetGenerationButtonsContent({
  onGeneratePreset,
  loading,
  presetsPromise,
}: Props) {
  const presets = use(presetsPromise);
  const [isOpen, setIsOpen] = useState(false);

  const handlePresetClick = async (preset: Preset) => {
    await onGeneratePreset(preset.questionType as QuestionType, preset.id, {
      ...preset,
      llmModel: DEFAULT_GENERATION_MODEL,
    });
  };

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen}>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Lightbulb className="w-5 h-5" />
            Preset intelligenti di domande
          </CardTitle>
          <CardDescription>
            <CollapsibleTrigger
              render={
                <Button variant="outline" className="h-auto whitespace-normal">
                  Genera domande automaticamente utilizzando preset predefiniti
                  <ChevronsUpDown />
                  <span className="sr-only">Espandi</span>
                </Button>
              }
            />
          </CardDescription>
        </CardHeader>
        <CollapsibleContent>
          <CardContent>
            <div className="gap-3 grid grid-cols-1 @3xl/page:grid-cols-2 @7xl/page:grid-cols-3 min-w-0">
              {presets.length === 0 ? (
                <p className="col-span-full text-muted-foreground text-sm">
                  Nessun preset disponibile al momento.
                </p>
              ) : (
                presets.map((preset) => {
                  const IconComponent = getPresetIcon(preset.icon);
                  return (
                    <Button
                      key={preset.id}
                      variant="outline"
                      className="flex flex-col items-start hover:bg-accent p-4 w-full h-auto min-w-0 whitespace-normal text-left"
                      onClick={() => handlePresetClick(preset)}
                      disabled={loading}
                    >
                      <div className="flex items-center gap-2 mb-2 w-full min-w-0">
                        <IconComponent className="size-4 shrink-0 text-primary" />
                        <span className="min-w-0 font-medium text-sm break-words">
                          {preset.label}
                        </span>
                        <Badge
                          variant="secondary"
                          className="ml-auto shrink-0 text-xs whitespace-nowrap"
                        >
                          Livello {preset.difficulty}
                        </Badge>
                      </div>
                      <p className="mb-2 text-muted-foreground text-xs break-words">
                        {preset.description}
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {preset.tags.slice(0, 2).map((tag) => (
                          <Badge
                            key={tag}
                            variant="outline"
                            className="px-1 py-0 text-xs whitespace-nowrap"
                          >
                            {tag}
                          </Badge>
                        ))}
                      </div>
                    </Button>
                  );
                })
              )}
            </div>
            <Link
              href={routes.presets()}
              className={buttonVariants({
                variant: "link",
                size: "sm",
                className: "mt-3 px-0",
              })}
            >
              Gestisci preset
            </Link>
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}
