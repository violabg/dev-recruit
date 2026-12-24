"use client";
import { useAction } from "@/hooks/use-action";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { transcribeAudioAction } from "@/lib/actions/transcription";
import { recordSpeech } from "@/lib/utils/audio";
import { Loader2, Speech, Square, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { LiveWaveform } from "../ui/live-waveform";

interface VoiceTextareaProps {
  value: string | null;
  onChange: (value: string | null) => void;
  /** Token of the exercise attempt being taken; transcription is refused without it */
  exerciseAttemptToken: string;
  placeholder?: string;
  disabled?: boolean;
}

export function VoiceTextarea({
  value,
  onChange,
  exerciseAttemptToken,
  placeholder = "Scrivi la tua risposta qui...",
  disabled = false,
}: VoiceTextareaProps) {
  /** The recording in progress, if any */
  const [recorder, setRecorder] = useState<MediaRecorder | null>(null);
  const isRecording = recorder !== null;
  const { run, isPending } = useAction();
  const [error, setError] = useState<string | null>(null);

  // The answer when the transcription arrives: it may be typed while recording
  const latestValue = useRef(value);
  useEffect(() => {
    latestValue.current = value;
  }, [value]);

  // Leaving the question ends its recording: the text is of no other answer
  const isLeft = useRef(false);
  useEffect(() => {
    isLeft.current = false;
    return () => {
      isLeft.current = true;
      if (recorder?.state === "recording") recorder.stop();
    };
  }, [recorder]);

  const transcribe = (recording: Blob) => {
    // Use FormData to send audio without JSON serialization
    const formData = new FormData();
    formData.append("audio", recording, "audio.webm");
    formData.append("token", exerciseAttemptToken);

    setError(null);
    run(() => transcribeAudioAction(formData), {
      onError: setError,
      onSuccess: ({ text }) => {
        if (!text || isLeft.current) return;
        // Added after the answer, never in place of it
        const answer = latestValue.current?.trim();
        onChange(answer ? `${answer} ${text}` : text);
      },
    });
  };

  const handleStartRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setRecorder(
        recordSpeech(stream, (recording) => {
          setRecorder(null);
          // Release the microphone
          stream.getTracks().forEach((track) => track.stop());
          if (!isLeft.current) transcribe(recording);
        }),
      );
    } catch {
      setError(
        "Impossibile accedere al microfono. Controlla i permessi del browser.",
      );
    }
  };

  const handleClearMessage = () => {
    onChange(null);
  };

  return (
    <div className="flex flex-col gap-2">
      <Textarea
        placeholder={placeholder}
        className="min-h-32"
        value={value || ""}
        onChange={(e) => onChange(e.target.value)}
        disabled={isPending || disabled}
      />
      <div className="flex flex-wrap items-center gap-2">
        {!isRecording && !isPending && (
          <Button
            type="button"
            variant="outline"
            onClick={handleStartRecording}
            disabled={disabled}
          >
            <Speech className="mr-2 size-4" />
            Registra risposta
          </Button>
        )}
        {isRecording && (
          <>
            <Button
              type="button"
              variant="destructive"
              onClick={() => recorder.stop()}
            >
              <Square className="mr-2 size-4" />
              Ferma
            </Button>
            <div className="flex flex-1 items-center gap-2 px-3 py-2 min-w-[200px]">
              <LiveWaveform
                active={isRecording}
                processing={false}
                height={40}
                barWidth={3}
                barGap={2}
                mode={"static"}
                fadeEdges={true}
                barColor="gray"
                historySize={120}
              />
            </div>
          </>
        )}
        {isPending && (
          <span className="text-muted-foreground text-sm">
            <Loader2 className="inline-block mr-2 size-4 animate-spin" />
            Trascrizione in corso...
          </span>
        )}
        {value && !isRecording && !isPending && (
          <Button
            type="button"
            variant="ghost"
            onClick={handleClearMessage}
            className="hover:bg-destructive/10 text-destructive hover:text-destructive"
            disabled={disabled}
          >
            <Trash2 className="mr-2 size-4" />
            Cancella
          </Button>
        )}
        {error && (
          <div className="bg-destructive/10 p-2 rounded text-destructive text-sm">
            {error}
          </div>
        )}
      </div>
    </div>
  );
}
