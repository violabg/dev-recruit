import {
  Progress,
  ProgressIndicator,
  ProgressTrack,
} from "@/components/ui/progress";
import { Loader2 } from "lucide-react";

/**
 * How far the AI is with the answers: the bar fills one step per answer and
 * the step under way pulses. It stays in view while the page scrolls.
 */
export function ScoringProgress({
  done,
  total,
  question,
}: {
  done: number;
  total: number;
  /** The answer under way, as the page names it */
  question: string;
}) {
  const step = 100 / total;
  return (
    <div className="sticky top-14 z-10 flex flex-col gap-3 rounded-lg border-2 border-primary bg-card p-4 shadow-md">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p
          role="status"
          className="flex items-center gap-2 text-base font-semibold text-heading"
        >
          <Loader2 aria-hidden className="size-5 animate-spin text-primary" />
          L&apos;AI sta valutando la risposta {done + 1} di {total}
        </p>
        <span className="font-medium tabular-nums">
          {done} di {total} pronte
        </span>
      </div>
      <Progress
        aria-label="Avanzamento della valutazione AI"
        aria-valuetext={`${done} di ${total} pronte`}
        value={done * step}
        track={
          <ProgressTrack className="h-3">
            <ProgressIndicator className="duration-700" />
            <span
              aria-hidden
              className="absolute inset-y-0 animate-pulse bg-primary/40 transition-all duration-700"
              style={{ insetInlineStart: `${done * step}%`, width: `${step}%` }}
            />
          </ProgressTrack>
        }
      />
      <p className="text-muted-foreground">
        <span className="line-clamp-1">{question}</span>
        Di solito serve circa mezzo minuto a risposta.
      </p>
    </div>
  );
}
