"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, UserRound } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

const ownerOptions = [
  { value: "all", label: "Tutti i responsabili" },
  { value: "mine", label: "Le mie" },
];

/** Responsible filter of the positions list, bound to the URL param `owner`. */
export function PositionOwnerFilter() {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const { replace } = useRouter();
  const [isPending, startTransition] = useTransition();

  const current = searchParams.get("owner") === "mine" ? "mine" : "all";

  const handleOwner = (value: string | null) => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("page");
    // The default needs no param: an absent owner means every responsible
    if (value === "mine") {
      params.set("owner", "mine");
    } else {
      params.delete("owner");
    }
    startTransition(() => {
      const queryString = params.toString();
      const url = queryString ? `${pathname}?${queryString}` : pathname;
      replace(url as "/dashboard/positions");
    });
  };

  return (
    <Select
      name="owner"
      items={ownerOptions}
      value={current}
      onValueChange={handleOwner}
      disabled={isPending}
    >
      <SelectTrigger aria-label="Responsabile della posizione">
        {isPending ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <UserRound className="size-4" />
        )}
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {ownerOptions.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
