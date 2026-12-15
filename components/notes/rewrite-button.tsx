"use client";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { rewriteTextAction } from "@/lib/actions/text-rewrite";
import { errorMessage, unwrap } from "@/lib/utils/action-result";
import { Loader2, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const LABEL = "Riscrivi con AI: migliora la forma senza cambiarne il contenuto";

/**
 * Rewrites the whole text in better Italian. The result replaces the text at
 * once; the toast's "Annulla" puts the original back.
 */
export function RewriteButton({
  value,
  onChange,
  disabled,
  onPendingChange,
}: {
  value: string;
  onChange: (text: string) => void;
  disabled?: boolean;
  onPendingChange?: (pending: boolean) => void;
}) {
  const [pending, setPending] = useState(false);

  // Latest value and onChange, read when the answer arrives
  const latest = useRef({ value, onChange });
  useEffect(() => {
    latest.current = { value, onChange };
  }, [value, onChange]);

  const setBusy = (busy: boolean) => {
    setPending(busy);
    onPendingChange?.(busy);
  };

  const rewrite = async () => {
    const original = value;
    setBusy(true);
    try {
      const { text } = unwrap(await rewriteTextAction({ text: original }));
      // The person kept typing: never overwrite what they wrote meanwhile
      if (latest.current.value !== original) {
        toast.warning("Il testo è cambiato: riscrittura non applicata");
        return;
      }
      latest.current.onChange(text);
      toast.success("Testo riscritto", {
        duration: 10000,
        action: {
          label: "Annulla",
          onAction: () => latest.current.onChange(original),
        },
      });
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label={pending ? "Riscrittura in corso…" : LABEL}
            disabled={disabled || pending || !value.trim()}
            onClick={rewrite}
          />
        }
      >
        {pending ? (
          <Loader2 className="size-4 animate-spin" aria-hidden />
        ) : (
          <Sparkles className="size-4" aria-hidden />
        )}
      </TooltipTrigger>
      <TooltipContent>{LABEL}</TooltipContent>
    </Tooltip>
  );
}
