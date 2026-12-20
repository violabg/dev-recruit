"use client";

import { useEffect } from "react";
import { useAction } from "@/hooks/use-action";
import { HelpTip } from "@/components/ui/help-tip";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ACTOR_TYPE_LABEL } from "@/lib/presentation/user";
import { selectPocUserAction } from "@/lib/actions/poc";
import type { SelectableUser } from "@/lib/data/users";

/**
 * Header selector of the POC: who the app acts as. A redirecting action, so a
 * failure is only shown as a toast.
 */
export function UserSelector({
  current,
  currentEmail,
  users,
}: {
  current: SelectableUser;
  currentEmail?: string;
  users: SelectableUser[];
}) {
  const { run, isPending } = useAction();

  useEffect(() => {
    if (!currentEmail) return;
    window.dispatchEvent(
      new CustomEvent("dr-demo-persona", { detail: currentEmail }),
    );
  }, [currentEmail]);

  const items = users.map((user) => ({
    value: user.id,
    label: `${user.name} (${ACTOR_TYPE_LABEL[user.actor]})`,
  }));

  const handleChange = (id: string | null) => {
    if (!id || id === current.id) return;

    run(() => selectPocUserAction(id));
  };

  return (
    <div
      data-agent-hidden=""
      data-demo-persona-email={currentEmail}
      className="flex items-center gap-1.5 min-w-0"
    >
      <span className="hidden @md/page:inline-flex shrink-0">
        <HelpTip
          wide
          guideSection="mappa"
          label="Cosa fa ogni ruolo"
          text={
            <div className="flex flex-col gap-1.5">
              <p className="font-semibold">Ruoli nella modalità POC</p>
              <ul className="flex flex-col gap-1">
                <li>
                  <strong>Responsabile:</strong> crea e pubblica posizioni,
                  valuta i CV, pianifica sessioni e decide gli esiti.
                </li>
                <li>
                  <strong>Intervistatore:</strong> prepara le fasi, conduce i
                  colloqui live e invia i riscontri.
                </li>
                <li>
                  <strong>Amministratore:</strong> configura utenti, modelli e
                  motivi e corregge dati fuori flusso.
                </li>
              </ul>
              <p className="opacity-80">
                Cambiando utente torni alla home di quel ruolo.
              </p>
            </div>
          }
        />
      </span>
      <span className="hidden whitespace-nowrap shrink-0 text-muted-foreground text-sm @5xl/page:inline">
        Stai usando l&apos;app come:
      </span>
      <Select
        items={items}
        value={current.id}
        onValueChange={handleChange}
        disabled={isPending}
      >
        <SelectTrigger
          aria-label="Scegli con quale utente usare l'app"
          className="w-[clamp(7.5rem,36cqi,14rem)] @4xl/page:w-60 min-w-0 overflow-hidden"
        >
          <SelectValue className="block min-w-0 truncate" />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
