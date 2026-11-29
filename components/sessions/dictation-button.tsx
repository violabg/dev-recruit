"use client";

import { Button } from "@/components/ui/button";
import { transcribeDictationAction } from "@/lib/actions/session-feedback";
import { errorMessage, unwrap } from "@/lib/utils/action-result";
import { Loader2, Mic, Square } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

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

  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const media = new MediaRecorder(stream);
      chunks.current = [];
      media.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.current.push(event.data);
      };
      media.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        setPending(true);
        try {
          const blob = new Blob(chunks.current, {
            type: media.mimeType || "audio/webm",
          });
          const formData = new FormData();
          formData.append("audio", blob, "dictation.webm");
          const result = unwrap(await transcribeDictationAction(formData));
          onText(result.text);
        } catch (error) {
          toast.error(errorMessage(error));
        } finally {
          setPending(false);
          setRecording(false);
        }
      };
      media.start();
      recorder.current = media;
      setRecording(true);
    } catch {
      toast.error("Microfono non disponibile");
    }
  };

  const stop = () => recorder.current?.stop();

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={disabled || pending}
      onClick={recording ? stop : start}
    >
      {pending ? (
        <Loader2 className="size-4 animate-spin" />
      ) : recording ? (
        <Square className="size-4" />
      ) : (
        <Mic className="size-4" />
      )}
      {recording ? "Ferma" : "Dettatura"}
    </Button>
  );
}
