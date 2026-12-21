"use client";

import { useAsyncOptions } from "@ui-sdk/react/async-options";
import { Button } from "@/components/ui/button";
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxClear,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxFieldLabel,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxStatus,
  ComboboxValue,
  useComboboxAnchor,
} from "@/components/ui/combobox";
import type { UserOption } from "@/lib/data/users";
import { ACTOR_TYPE_LABEL } from "@/lib/presentation/user";
import {
  ENTRA_ID_PREFIX,
  type DirectorySearchResult,
} from "@/lib/utils/entra";
import { cn } from "cn";
import { useCallback, useMemo, useState } from "react";
import type { FieldValues } from "react-hook-form";
import {
  BaseController,
  type BaseControllerProps,
} from "@/components/ui/rhf-inputs/base-controller";

const MIN_SEARCH_LENGTH = 2;

type PickerItem = {
  value: string;
  label: string;
  email: string;
  jobTitle: string | null;
  department: string | null;
  disabled: boolean;
  banned: boolean;
  actorLabel: string | null;
};

async function fetchDirectoryUsers(
  query: string,
  { signal }: { signal: AbortSignal },
): Promise<DirectorySearchResult[]> {
  const response = await fetch(
    `/api/directory/users?q=${encodeURIComponent(query)}`,
    { signal },
  );
  if (response.status === 403 || response.status === 503) {
    return [];
  }
  if (!response.ok) {
    throw new Error("Directory search failed");
  }
  const data = (await response.json()) as { users?: DirectorySearchResult[] };
  return data.users ?? [];
}

function toPickerItem(entry: DirectorySearchResult): PickerItem {
  return {
    value: entry.localUserId ?? `${ENTRA_ID_PREFIX}${entry.oid}`,
    label: entry.displayName,
    email: entry.email,
    jobTitle: entry.jobTitle,
    department: entry.department,
    disabled: entry.banned,
    banned: entry.banned,
    actorLabel: entry.actor ? ACTOR_TYPE_LABEL[entry.actor] : null,
  };
}

function toLocalPickerItem(user: UserOption): PickerItem {
  return {
    value: user.id,
    label: user.name || user.email,
    email: user.email,
    jobTitle: null,
    department: null,
    disabled: false,
    banned: false,
    actorLabel: null,
  };
}

function useDirectorySearch() {
  return useAsyncOptions<DirectorySearchResult>(fetchDirectoryUsers, {
    debounce: 300,
    minLength: MIN_SEARCH_LENGTH,
  });
}

function EmployeeOptionContent({ item }: { item: PickerItem }) {
  const meta = [item.email, item.jobTitle, item.department]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="truncate font-medium">{item.label}</span>
        {item.banned && (
          <span className="rounded-full bg-destructive/10 px-1.5 py-0.5 text-[11px] font-medium text-destructive">
            Bloccato
          </span>
        )}
        {!item.banned && item.actorLabel && (
          <span className="rounded-full bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
            {item.actorLabel}
          </span>
        )}
      </div>
      {meta && (
        <span className="truncate text-xs text-muted-foreground">{meta}</span>
      )}
    </div>
  );
}

function DirectorySearchRetryAlert({ onRetry }: { onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="flex items-center justify-between gap-2 text-xs text-destructive"
    >
      <span>Errore durante la ricerca in Spindox</span>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-6 px-2 text-xs"
        onClick={onRetry}
      >
        Riprova
      </Button>
    </div>
  );
}

type DirectoryUsersMultiPickerProps = {
  id?: string;
  selected: string[];
  onChange: (selected: string[]) => void;
  initialUsers: UserOption[];
  canSearchDirectory?: boolean;
  placeholder?: string;
  className?: string;
  invalid?: boolean;
  disabled?: boolean;
  showClear?: boolean;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  "aria-describedby"?: string;
};

export function DirectoryUsersMultiPicker({
  id,
  selected,
  onChange,
  initialUsers,
  canSearchDirectory = true,
  placeholder = "Cerca tra i dipendenti Spindox...",
  className,
  invalid = false,
  disabled = false,
  showClear = false,
  ariaLabel,
  ariaLabelledBy,
  "aria-describedby": ariaDescribedBy,
}: DirectoryUsersMultiPickerProps) {
  const anchor = useComboboxAnchor();
  const [query, setQuery] = useState("");
  const search = useDirectorySearch();
  const [pickedLabels, setPickedLabels] = useState<Record<string, string>>({});

  const trimmedQuery = query.trim();
  const isRemote =
    canSearchDirectory && trimmedQuery.length >= MIN_SEARCH_LENGTH;

  const localItems = useMemo(() => {
    const base = initialUsers.map(toLocalPickerItem);
    if (!trimmedQuery) return base;
    const needle = trimmedQuery.toLowerCase();
    return base.filter(
      (item) =>
        item.label.toLowerCase().includes(needle) ||
        item.email.toLowerCase().includes(needle),
    );
  }, [initialUsers, trimmedQuery]);

  const items = useMemo(() => {
    if (!isRemote) return localItems;
    const merged = new Map<string, PickerItem>();
    for (const item of localItems) {
      merged.set(item.value, item);
    }
    for (const entry of search.items) {
      const item = toPickerItem(entry);
      merged.set(item.value, item);
    }
    return [...merged.values()];
  }, [isRemote, localItems, search.items]);

  const labelByValue = useMemo(() => {
    const map: Record<string, string> = { ...pickedLabels };
    for (const user of initialUsers) {
      map[user.id] = user.name || user.email;
    }
    for (const entry of search.items) {
      map[entry.localUserId ?? `${ENTRA_ID_PREFIX}${entry.oid}`] =
        entry.displayName;
    }
    return map;
  }, [initialUsers, pickedLabels, search.items]);

  const itemToLabel = useCallback(
    (value: string) => labelByValue[value] ?? value,
    [labelByValue],
  );

  const handleValueChange = useCallback(
    (next: string[]) => {
      setPickedLabels((prev) => {
        let updated = false;
        const copy = { ...prev };
        for (const id of next) {
          const item = items.find((entry) => entry.value === id);
          if (item && copy[id] !== item.label) {
            copy[id] = item.label;
            updated = true;
          }
        }
        return updated ? copy : prev;
      });
      onChange(next);
    },
    [items, onChange],
  );

  const handleQueryChange = useCallback(
    (next: string, details?: { composing?: boolean; reason?: string }) => {
      setQuery(next);
      if (canSearchDirectory) {
        search.setQuery(next, details);
      }
    },
    [canSearchDirectory, search],
  );

  return (
    <div className="flex flex-col gap-1.5">
      <Combobox
        items={items}
        multiple
        value={selected}
        onValueChange={handleValueChange}
        onQueryChange={handleQueryChange}
        filter={false}
        status={isRemote ? search.status : "idle"}
        itemToLabel={itemToLabel}
        disabled={disabled}
      >
        <ComboboxChips
          ref={anchor}
          aria-invalid={invalid}
          className={cn("w-full", className)}
        >
          <ComboboxValue>
            {selected.map((value) => (
              <ComboboxChip key={value} value={value}>
                {itemToLabel(value)}
              </ComboboxChip>
            ))}
          </ComboboxValue>
          <ComboboxChipsInput
            id={id}
            placeholder={placeholder}
            aria-label={ariaLabelledBy ? undefined : (ariaLabel ?? placeholder)}
            aria-labelledby={ariaLabelledBy}
            aria-describedby={ariaDescribedBy}
          />
          {showClear && selected.length > 0 && (
            <ComboboxClear
              aria-label="Svuota selezione"
              disabled={disabled}
              className="ms-auto"
            />
          )}
        </ComboboxChips>
        <ComboboxContent anchor={anchor}>
          <ComboboxStatus>
            {(state) => {
              if (!isRemote) return null;
              if (state.status === "error") {
                return "Errore durante la ricerca in Spindox";
              }
              if (state.loading) return "Ricerca in Spindox…";
              return `${state.count} ${state.count === 1 ? "risultato" : "risultati"} in Spindox`;
            }}
          </ComboboxStatus>
          <ComboboxEmpty>
            {(state) => {
              if (state.loading || search.status === "error") return null;
              if (!isRemote) {
                return canSearchDirectory
                  ? "Digita almeno 2 caratteri per cercare tra i dipendenti Spindox"
                  : "Nessun utente trovato.";
              }
              return "Nessun dipendente trovato.";
            }}
          </ComboboxEmpty>
          <ComboboxList>
            {items.map((item) => (
              <ComboboxItem
                key={item.value}
                value={item.value}
                label={item.label}
                disabled={item.disabled}
              >
                <EmployeeOptionContent item={item} />
              </ComboboxItem>
            ))}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      {isRemote && search.status === "error" && (
        <DirectorySearchRetryAlert onRetry={() => search.reload()} />
      )}
    </div>
  );
}

type DirectoryUsersFieldProps<T extends FieldValues> = {
  initialUsers: UserOption[];
  canSearchDirectory?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  showClear?: boolean;
  onChange?: (values: string[]) => void;
} & Omit<BaseControllerProps<T>, "children">;

export function DirectoryUsersField<T extends FieldValues>({
  control,
  name,
  label,
  ariaLabel,
  description,
  disableFieldError = false,
  required,
  initialUsers,
  canSearchDirectory = true,
  placeholder,
  disabled,
  showClear,
  onChange,
}: DirectoryUsersFieldProps<T>) {
  return (
    <BaseController
      control={control}
      name={name}
      label={label}
      description={description}
      disableFieldError={disableFieldError}
      required={required}
    >
      {({ field, fieldState, ariaDescribedBy }) => (
        <DirectoryUsersMultiPicker
          id={field.name}
          initialUsers={initialUsers}
          canSearchDirectory={canSearchDirectory}
          selected={field.value || []}
          onChange={(values) => {
            field.onChange(values);
            onChange?.(values);
          }}
          placeholder={placeholder}
          ariaLabel={ariaLabel}
          ariaLabelledBy={label ? `${field.name}-label` : undefined}
          invalid={!!fieldState.error}
          disabled={disabled}
          showClear={showClear}
          aria-describedby={ariaDescribedBy}
        />
      )}
    </BaseController>
  );
}

type DirectoryUserSinglePickerProps = {
  id?: string;
  label?: string;
  value: DirectorySearchResult | null;
  onSelect: (employee: DirectorySearchResult | null) => void;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  ariaLabel?: string;
};

export function DirectoryUserSinglePicker({
  id,
  label = "Dipendente Spindox",
  value,
  onSelect,
  placeholder = "Cerca per nome o email aziendale...",
  disabled = false,
  invalid = false,
  ariaLabel,
}: DirectoryUserSinglePickerProps) {
  const [query, setQuery] = useState("");
  const search = useDirectorySearch();

  const isRemote = search.query.trim().length >= MIN_SEARCH_LENGTH;
  const items = useMemo(
    () =>
      isRemote
        ? search.items.map((entry) => ({
            ...toPickerItem(entry),
            value: entry.oid,
          }))
        : [],
    [isRemote, search.items],
  );

  const itemToLabel = useCallback(
    (oid: string) =>
      search.items.find((entry) => entry.oid === oid)?.displayName ??
      (value?.oid === oid ? value.displayName : oid),
    [search.items, value],
  );

  const handleQueryChange = useCallback(
    (next: string, details?: { composing?: boolean; reason?: string }) => {
      setQuery(next);
      search.setQuery(next, details);
    },
    [search],
  );

  const handleValueChange = useCallback(
    (next: string | null) => {
      if (!next) {
        setQuery("");
        search.setQuery("");
        onSelect(null);
        return;
      }
      const match =
        search.items.find((entry) => entry.oid === next) ??
        (value?.oid === next ? value : null);
      search.setQuery("");
      onSelect(match);
    },
    [onSelect, search, value],
  );

  return (
    <div className="flex flex-col gap-1.5">
      <Combobox
        items={items}
        value={value?.oid ?? null}
        onValueChange={handleValueChange}
        onQueryChange={handleQueryChange}
        filter={false}
        autoHighlight
        status={isRemote ? search.status : "idle"}
        itemToLabel={itemToLabel}
        disabled={disabled}
      >
        <div className="flex flex-col gap-2">
          {label && (
            <ComboboxFieldLabel htmlFor={id}>{label}</ComboboxFieldLabel>
          )}
          <ComboboxInput
            id={id}
            className="w-full"
            placeholder={placeholder}
            aria-label={label ? undefined : (ariaLabel ?? placeholder)}
            aria-invalid={invalid}
            showClear={!!value || query.length > 0}
          />
        </div>
        <ComboboxContent>
          <ComboboxStatus>
            {(state) => {
              if (!isRemote) return null;
              if (state.status === "error") {
                return "Errore durante la ricerca in Spindox";
              }
              if (state.loading) return "Ricerca in Spindox…";
              return `${state.count} ${state.count === 1 ? "risultato" : "risultati"} in Spindox`;
            }}
          </ComboboxStatus>
          <ComboboxEmpty>
            {(state) => {
              if (state.loading || search.status === "error") return null;
              if (!isRemote) {
                return "Digita almeno 2 caratteri per cercare tra i dipendenti Spindox";
              }
              return "Nessun dipendente trovato.";
            }}
          </ComboboxEmpty>
          <ComboboxList>
            {items.map((item) => (
              <ComboboxItem
                key={item.value}
                value={item.value}
                label={item.label}
                disabled={item.disabled}
              >
                <EmployeeOptionContent item={item} />
              </ComboboxItem>
            ))}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      {isRemote && search.status === "error" && (
        <DirectorySearchRetryAlert onRetry={() => search.reload()} />
      )}
    </div>
  );
}
