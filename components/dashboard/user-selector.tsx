"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ACTOR_TYPE_LABEL } from "@/components/users/user-presentation";
import { selectPocUserAction } from "@/lib/actions/poc";
import type { SelectableUser } from "@/lib/data/users";
import { errorMessage } from "@/lib/utils/action-result";
import { useTransition } from "react";
import { toast } from "sonner";

/**
 * Header selector of the POC: who the app acts as. A redirecting action, so a
 * failure is only shown as a toast.
 */
export function UserSelector({
  current,
  users,
}: {
  current: SelectableUser;
  users: SelectableUser[];
}) {
  const [isPending, startTransition] = useTransition();

  const items = users.map((user) => ({
    value: user.id,
    label: `${user.name} (${ACTOR_TYPE_LABEL[user.actor]})`,
  }));

  const handleChange = (id: string | null) => {
    if (!id || id === current.id) return;

    startTransition(async () => {
      const result = await selectPocUserAction(id);
      if (result && !result.success) {
        toast.error(errorMessage(result.error));
      }
    });
  };

  return (
    <div className="flex items-center gap-2">
      <span className="hidden text-muted-foreground text-sm sm:inline">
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
          className="w-56"
        >
          <SelectValue />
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
