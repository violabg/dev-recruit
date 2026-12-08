"use client";

import { UrlSelectFilter } from "@/components/url-filters";
import { CircleDot, UserRound } from "lucide-react";

/** Status filter of the positions list (`?status=`); no param means "open". */
export function PositionStatusFilter() {
  return (
    <UrlSelectFilter
      param="status"
      defaultValue="open"
      icon={CircleDot}
      ariaLabel="Stato della posizione"
      options={[
        { value: "open", label: "Aperte" },
        { value: "draft", label: "Bozze" },
        { value: "closed", label: "Chiuse" },
        { value: "all", label: "Tutte" },
      ]}
    />
  );
}

/** Responsible filter of the positions list (`?owner=mine`). */
export function PositionOwnerFilter() {
  return (
    <UrlSelectFilter
      param="owner"
      defaultValue="all"
      icon={UserRound}
      ariaLabel="Responsabile della posizione"
      options={[
        { value: "all", label: "Tutti i responsabili" },
        { value: "mine", label: "Le mie" },
      ]}
    />
  );
}
