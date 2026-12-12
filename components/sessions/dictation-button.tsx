"use client";

import { LiveWaveform } from "@/components/ui/live-waveform";
import { Toggle, ToggleIcon } from "@/components/ui/toggle";
import { transcribeDictationAction } from "@/lib/actions/session-feedback";
import { errorMessage, unwrap } from "@/lib/utils/action-result";
import { Loader2, Mic, Square } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "@/components/ui/toast";

/** Records a dictation and appends the transcribed text to the field. */
export function DictationButton({
  onText,
  disabled,
}: {
  onText: (text: string) => void;
  disabled?: boolean;
}) {
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const [recording, setRecording] = useState(false);
  const [pending, setPending] = useState(false);

  // Latest onText without making the stream callback unstable: the waveform
  // reopens the microphone whenever onStreamReady changes identity.
  const onTextRef = useRef(onText);
  useEffect(() => {
    onTextRef.current = onText;
  }, [onText]);

  const start = () => {
    setRecording(true);
  };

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

  const stop = () => recorder.current?.stop();

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Toggle
        variant="outline"
        size="sm"
        pressed={recording}
        disabled={disabled || pending}
        onPressedChange={(next) => {
          if (next) {
            start();
          } else {
            stop();
          }
        }}
        className="data-pressed:border-destructive/40 data-pressed:bg-destructive/10 data-pressed:text-destructive"
      >
        <ToggleIcon>
          {pending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : recording ? (
            <Square className="size-4" />
          ) : (
            <Mic className="size-4" />
          )}
        </ToggleIcon>
        {recording ? "Ferma" : "Dettatura"}
      </Toggle>
      {recording && (
        <div className="h-10 w-40">
          <LiveWaveform
            active={recording}
            processing={false}
            height={40}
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
    </div>
  );
}
