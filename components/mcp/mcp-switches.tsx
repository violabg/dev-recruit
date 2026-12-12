"use client";

import { useAction } from "@/hooks/use-action";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
} from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import {
  setMcpEnabledAction,
  setUserMcpDisabledAction,
} from "@/lib/actions/mcp";
import { useState } from "react";

type McpAccessState = {
  enabled: boolean;
  users: { id: string; name: string; email: string; mcpDisabled: boolean }[];
};

/** Global MCP switch and the per-user MCP switches. */
export function McpSwitches({ state }: { state: McpAccessState }) {
  const { run, isPending } = useAction();
  const [globalEnabled, setGlobalEnabled] = useState(state.enabled);
  const [lastGlobalEnabled, setLastGlobalEnabled] = useState(state.enabled);
  if (state.enabled !== lastGlobalEnabled) {
    setLastGlobalEnabled(state.enabled);
    setGlobalEnabled(state.enabled);
  }

  const [userOverrides, setUserOverrides] = useState<Record<string, boolean>>(
    {},
  );
  const [lastUsers, setLastUsers] = useState(state.users);
  if (state.users !== lastUsers) {
    setLastUsers(state.users);
    setUserOverrides({});
  }

  const toggleGlobal = (enabled: boolean) => {
    setGlobalEnabled(enabled);
    run(() => setMcpEnabledAction(enabled), {
      success: enabled ? "MCP attivato per tutti" : "MCP disattivato per tutti",
      onError: () => setGlobalEnabled(!enabled),
    });
  };

  const toggleUser = (userId: string, disabled: boolean) => {
    setUserOverrides((prev) => ({ ...prev, [userId]: disabled }));
    run(() => setUserMcpDisabledAction(userId, disabled), {
      success: disabled
        ? "MCP disattivato per l'utente"
        : "MCP riattivato per l'utente",
      onError: () =>
        setUserOverrides((prev) => {
          const next = { ...prev };
          delete next[userId];
          return next;
        }),
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <Field
        orientation="horizontal"
        className="items-center gap-3 p-4 border rounded-lg"
      >
        <Switch
          checked={globalEnabled}
          disabled={isPending}
          onCheckedChange={toggleGlobal}
        />
        <FieldContent>
          <FieldLabel className="font-medium">MCP attivo per tutti</FieldLabel>
          <FieldDescription>
            Spento, ogni chiamata da Claude e VS Code viene rifiutata.
          </FieldDescription>
        </FieldContent>
      </Field>

      <div className="flex flex-col gap-2">
        <h2 className="font-medium">Utenti</h2>
        {state.users.length === 0 ? (
          <p className="text-muted-foreground text-sm">Nessun utente attivo</p>
        ) : (
          <ul className="flex flex-col border rounded-lg divide-y">
            {state.users.map((user) => {
              const checked = userOverrides[user.id] ?? user.mcpDisabled;
              return (
                <li
                  key={user.id}
                  className="flex justify-between items-center gap-4 px-4 py-3"
                >
                  <div className="flex flex-col">
                    <span className="font-medium">{user.name}</span>
                    <span className="text-muted-foreground text-xs">
                      {user.email}
                    </span>
                  </div>
                  <Field orientation="horizontal" className="w-auto gap-2">
                    <Switch
                      checked={checked}
                      disabled={isPending}
                      aria-label={`MCP disattivato per ${user.name}`}
                      onCheckedChange={(next) => toggleUser(user.id, next)}
                    />
                    <FieldLabel className="font-normal">
                      MCP disattivato
                    </FieldLabel>
                  </Field>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
