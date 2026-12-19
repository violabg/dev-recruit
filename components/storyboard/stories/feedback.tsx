"use client";

import { Columns, Story } from "@/components/storyboard/story";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { LiveWaveform } from "@/components/ui/live-waveform";
import {
  Meter,
  MeterIndicator,
  MeterLabel,
  MeterTrack,
  MeterValue,
} from "@/components/ui/meter";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Inbox } from "lucide-react";

export function FeedbackStories() {
  return (
    <>
      <Story title="Progress e Meter" file="ui/progress, ui/meter">
        <Columns>
          {[0, 45, 100].map((value) => (
            <Progress
              key={value}
              aria-label={`Avanzamento ${value}%`}
              value={value}
            />
          ))}
          {[2, 6, 9].map((score) => (
            <Meter
              key={score}
              value={score}
              min={0}
              max={10}
              format={(value) => `${value}/10`}
            >
              <div className="flex justify-between items-baseline">
                <MeterLabel>Affinità CV</MeterLabel>
                <MeterValue />
              </div>
              <MeterTrack>
                <MeterIndicator />
              </MeterTrack>
            </Meter>
          ))}
        </Columns>
      </Story>
      <Story
        title="Skeleton"
        file="ui/skeleton"
        note="Si deve vedere su ogni sfondo."
      >
        <div className="flex items-center gap-3">
          <Skeleton className="rounded-full size-10" />
          <div className="flex flex-col gap-2">
            <Skeleton className="w-48 h-4" />
            <Skeleton className="w-32 h-4" />
          </div>
        </div>
      </Story>
      <Story title="Empty" file="ui/empty">
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Inbox />
            </EmptyMedia>
            <EmptyTitle>Nessuna candidatura</EmptyTitle>
            <EmptyDescription>
              Le candidature arrivano qui dopo il primo invito.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button>Aggiungi candidato</Button>
          </EmptyContent>
        </Empty>
      </Story>
      <Story
        title="LiveWaveform"
        file="ui/live-waveform"
        note="Solo lo stato di elaborazione: l'ascolto chiederebbe il microfono."
      >
        <LiveWaveform processing height={48} className="max-w-md" />
      </Story>
    </>
  );
}
