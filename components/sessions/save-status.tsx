import { Button } from "@/components/ui/button";
import type { AutosaveStatus } from "@/hooks/use-feedback-autosave";

/** What the automatic save is doing, with a retry when it failed. */
export function SaveStatus({
  status,
  saved = "Salvato da solo",
  onRetry,
}: {
  status: AutosaveStatus;
  saved?: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-2 text-muted-foreground"
    >
      {status === "saving" ? (
        "Salvataggio..."
      ) : status === "error" ? (
        <>
          <strong className="text-destructive">Errore di salvataggio</strong>
          <Button type="button" size="sm" variant="outline" onClick={onRetry}>
            Riprova
          </Button>
        </>
      ) : (
        saved
      )}
    </div>
  );
}
