"use client";

import { LiveWaveform } from "@/components/ui/live-waveform";
import { toast } from "@/components/ui/toast";
import { Toggle } from "@/components/ui/toggle";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { transcribeDictationAction } from "@/lib/actions/session-feedback";
import { errorMessage, unwrap } from "@/lib/utils/action-result";
import { Loader2, Mic, Square } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useLiveTranscript } from "./use-live-transcript";

/** Characters of the live preview kept on screen (its most recent part) */
const PREVIEW_CHARS = 140;

/**
 * Records a dictation and hands the transcribed text to `onText`. While
 * recording it shows the waveform and, where the browser supports it, a rough
 * live preview of what is being said.
 *
 * `children` renders right after the microphone (other field actions) and
 * receives whether a dictation is in progress.
 */
export function DictationButton({
  onText,
  disabled,
  children,
}: {
  onText: (text: string) => void;
  disabled?: boolean;
  children?: (dictating: boolean) => ReactNode;
}) {
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const [recording, setRecording] = useState(false);
  const [pending, setPending] = useState(false);
  const preview = useLiveTranscript(recording && !pending);

  // Latest onText without making the stream callback unstable: the waveform
  // reopens the microphone whenever onStreamReady changes identity.
  const onTextRef = useRef(onText);
  useEffect(() => {
    onTextRef.current = onText;
  }, [onText]);

  const handleStreamReady = useCallback((stream: MediaStream) => {
    if (recorder.current) return;

    const media = new MediaRecorder(stream);
    chunks.current = [];
    media.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.current.push(event.data);
    };
    media.onstop = async () => {
      recorder.current = null;
      setPending(true);
      try {
        const blob = new Blob(chunks.current, {
          type: media.mimeType || "audio/webm",
        });
        const formData = new FormData();
        formData.append("audio", blob, "dictation.webm");
        const result = unwrap(await transcribeDictationAction(formData));
        onTextRef.current(result.text);
      } catch (error) {
        toast.error(errorMessage(error));
      } finally {
        setPending(false);
        setRecording(false);
      }
    };
    media.start();
    recorder.current = media;
  }, []);

  const handleStreamError = useCallback(() => {
    setRecording(false);
    toast.error("Microfono non disponibile");
  }, []);

  const label = pending
    ? "Trascrizione in corso…"
    : recording
      ? "Ferma dettatura"
      : "Avvia dettatura";

  const shownPreview =
    preview.length > PREVIEW_CHARS
      ? `…${preview.slice(-PREVIEW_CHARS)}`
      : preview;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Tooltip>
        <TooltipTrigger
          render={
            <Toggle
              variant="outline"
              size="icon-sm"
              aria-label={label}
              pressed={recording}
              disabled={disabled || pending}
              onPressedChange={(next) => {
                if (next) setRecording(true);
                else recorder.current?.stop();
              }}
              className="data-pressed:border-destructive/40 data-pressed:bg-destructive/10 data-pressed:text-destructive"
            />
          }
        >
          {pending ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : recording ? (
            <Square className="size-4" aria-hidden />
          ) : (
            <Mic className="size-4" aria-hidden />
          )}
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
      {children?.(recording || pending)}
      {recording && (
        <div className="h-8 w-32">
          <LiveWaveform
            active={recording}
            processing={false}
            height={32}
            barWidth={3}
            barGap={2}
            mode="static"
            fadeEdges
            barColor="gray"
            historySize={120}
            onStreamReady={handleStreamReady}
            onError={handleStreamError}
          />
        </div>
      )}
      {recording && shownPreview && (
        <p
          aria-hidden
          className="min-w-0 flex-1 basis-48 text-xs italic text-muted-foreground"
        >
          {shownPreview}
        </p>
      )}
    </div>
  );
}
