/** Why a dialog is closing, as `onOpenChange` tells it */
type CloseDetails = { reason?: string; cancel: () => void };

/**
 * Stops a dialog from closing while it saves, or when a press outside would
 * lose unsaved edits. True when it stays open.
 */
export function keepOpen(
  details: CloseDetails,
  { isPending = false, isDirty }: { isPending?: boolean; isDirty: boolean },
): boolean {
  const stays = isPending || (details.reason === "outside-press" && isDirty);
  if (stays) details.cancel();
  return stays;
}
