"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Search } from "lucide-react";
import {
  Suspense,
  useId,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";

/**
 * The dialogs that pick existing records for a position (candidates,
 * exercises): the shell with its fallback, the filters and the footer.
 */
export function PickerDialog({
  trigger,
  triggerContent,
  title,
  description,
  children,
}: {
  trigger: ReactElement;
  triggerContent: ReactNode;
  title: string;
  description: string;
  /** Reads its options with `use()`; gets the function that closes the dialog */
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger}>{triggerContent}</DialogTrigger>
      <DialogContent className="flex flex-col sm:max-w-2xl max-h-[85vh] overflow-hidden">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <Suspense
          fallback={
            <div className="flex flex-col gap-2 py-2">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          }
        >
          {children(() => setOpen(false))}
        </Suspense>
      </DialogContent>
    </Dialog>
  );
}

/** The grid of the filters, with the search box on its first row */
export function PickerFilters({
  search,
  onSearchChange,
  placeholder,
  children,
}: {
  search: string;
  onSearchChange: (search: string) => void;
  placeholder: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div className="gap-3 grid grid-cols-1 sm:grid-cols-2 py-2">
      <div className="flex flex-col gap-1.5 sm:col-span-2">
        <Label htmlFor={id}>Cerca</Label>
        <div className="relative">
          <Search className="top-1/2 left-3 absolute size-4 text-muted-foreground -translate-y-1/2" />
          <Input
            id={id}
            placeholder={placeholder}
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            className="pl-9"
          />
        </div>
      </div>
      {children}
    </div>
  );
}

/** One labelled filter of the grid */
export function PickerSelect<V extends string>({
  label,
  items,
  value,
  onChange,
}: {
  label: string;
  items: { value: V; label: string }[];
  value: V;
  onChange: (value: V) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <Label id={id}>{label}</Label>
      <Select
        items={items}
        value={value}
        onValueChange={(next) => {
          if (next !== null) onChange(next as V);
        }}
      >
        <SelectTrigger className="w-full" aria-labelledby={id}>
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

export function PickerFooter({
  confirmLabel,
  onConfirm,
  onCancel,
  isPending,
  disabled,
}: {
  confirmLabel: ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
  isPending: boolean;
  /** Nothing is picked yet */
  disabled: boolean;
}) {
  return (
    <DialogFooter>
      <Button type="button" variant="outline" onClick={onCancel}>
        Annulla
      </Button>
      <Button
        type="button"
        onClick={onConfirm}
        loading={isPending}
        disabled={disabled}
      >
        {confirmLabel}
      </Button>
    </DialogFooter>
  );
}
