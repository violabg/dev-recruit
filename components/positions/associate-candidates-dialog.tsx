"use client";

import { fullName } from "@/lib/presentation/person";
import { useAction } from "@/hooks/use-action";
import {
  APPLICATION_STAGE_PRESENTATION,
  getApplicationStagePresentation,
} from "@/lib/presentation/application-stage";
import {
  PickerDialog,
  PickerFilters,
  PickerFooter,
  PickerSelect,
} from "@/components/positions/picker-dialog";
import { Button } from "@/components/ui/button";
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  ComboboxValue,
  useComboboxAnchor,
} from "@/components/ui/combobox";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { addCandidatesToPositionAction } from "@/lib/actions/applications";
import { triageHandoffMessage } from "@/lib/utils/triage-handoff";
import type { CandidatePickerOption } from "@/lib/data/candidates";
import type { ApplicationStage } from "@/lib/db-types";
import {
  DEFAULT_CANDIDATE_PICKER_FILTERS,
  filterCandidatePickerOptions,
  getCandidatePickerEligibility,
  type CandidatePickerFilters,
} from "@/lib/utils/candidate-picker";
import { cn } from "cn";
import { UserPlus } from "lucide-react";
import { use, useId, useMemo, useState } from "react";
import { toast } from "@/components/ui/toast";

const DISABLED_HINT = "Disponibile solo per posizioni aperte";

const STAGES = Object.keys(
  APPLICATION_STAGE_PRESENTATION,
) as ApplicationStage[];

const STAGE_ITEMS: { value: CandidatePickerFilters["stage"]; label: string }[] =
  [
    { value: "all", label: "Tutte le fasi" },
    ...STAGES.map((stage) => ({
      value: stage,
      label: getApplicationStagePresentation(stage).label,
    })),
  ];

const SORT_ITEMS: { value: CandidatePickerFilters["sort"]; label: string }[] = [
  { value: "name", label: "Nome" },
  { value: "newest", label: "Più recenti" },
];

type AssociateCandidatesDialogProps = {
  positionId: string;
  /** Every candidate, read on the server; resolved with `use()` below */
  candidatesPromise: Promise<CandidatePickerOption[]>;
  positionItems: { value: string; label: string }[];
  disabled?: boolean;
};

/**
 * Associates existing candidates with the position: filters, a multi-select
 * dropdown and the confirm button. Usable only on open positions.
 */
export function AssociateCandidatesDialog({
  positionId,
  candidatesPromise,
  positionItems,
  disabled = false,
}: AssociateCandidatesDialogProps) {
  const hintId = useId();

  if (disabled) {
    return (
      <>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled
          title={DISABLED_HINT}
          aria-describedby={hintId}
        >
          <UserPlus className="mr-1 size-4" />
          Associa candidati
        </Button>
        <span id={hintId} className="sr-only">
          {DISABLED_HINT}
        </span>
      </>
    );
  }

  return (
    <PickerDialog
      trigger={<Button type="button" variant="outline" size="sm" />}
      triggerContent={
        <>
          <UserPlus className="mr-1 size-4" />
          Associa candidati
        </>
      }
      title="Associa candidati esistenti"
      description="Scegli i candidati già presenti da aggiungere a questa posizione."
    >
      {(close) => (
        <AssociateCandidatesContent
          positionId={positionId}
          candidatesPromise={candidatesPromise}
          positionItems={positionItems}
          onClose={close}
        />
      )}
    </PickerDialog>
  );
}

type AssociateCandidatesContentProps = {
  positionId: string;
  candidatesPromise: Promise<CandidatePickerOption[]>;
  positionItems: { value: string; label: string }[];
  onClose: () => void;
};

function AssociateCandidatesContent({
  positionId,
  candidatesPromise,
  positionItems,
  onClose,
}: AssociateCandidatesContentProps) {
  const options = use(candidatesPromise);
  const { run, isPending } = useAction();
  const [filters, setFilters] = useState<CandidatePickerFilters>(
    DEFAULT_CANDIDATE_PICKER_FILTERS,
  );
  const [selected, setSelected] = useState<string[]>([]);
  const anchor = useComboboxAnchor();
  const hideDoNotContactId = useId();

  const byId = useMemo(
    () => new Map(options.map((option) => [option.id, option])),
    [options],
  );

  const visible = useMemo(
    () => filterCandidatePickerOptions(options, filters),
    [options, filters],
  );

  const visibleIds = useMemo(
    () => visible.map((option) => option.id),
    [visible],
  );

  const otherPositionItems = useMemo(
    () => [
      { value: "all", label: "Tutte le posizioni" },
      ...positionItems.filter((item) => item.value !== positionId),
    ],
    [positionItems, positionId],
  );

  const isSelectable = (id: string) => {
    const option = byId.get(id);
    if (!option) return false;
    return (
      getCandidatePickerEligibility(option, positionId).status === "eligible"
    );
  };

  const candidateName = (id: string) => {
    const option = byId.get(id);
    return option ? fullName(option) : id;
  };

  const updateFilters = (patch: Partial<CandidatePickerFilters>) =>
    setFilters((current) => ({ ...current, ...patch }));

  const handleSubmit = () => {
    run(
      () =>
        addCandidatesToPositionAction({
          positionId,
          candidateIds: selected,
        }),
      {
        onSuccess: (result) => {
          toast.success(
            result.created > 0
              ? `${result.created} ${
                  result.created === 1
                    ? "candidato associato"
                    : "candidati associati"
                }`
              : "Nessun nuovo candidato: erano già associati",
            { description: triageHandoffMessage(result.responsibles) },
          );
          setSelected([]);
          onClose();
        },
      },
    );
  };

  return (
    <>
      <PickerFilters
        search={filters.search}
        onSearchChange={(search) => updateFilters({ search })}
        placeholder="Cerca per nome o email..."
      >
        <PickerSelect
          label="Altra posizione"
          items={otherPositionItems}
          value={filters.otherPositionId}
          onChange={(otherPositionId) => updateFilters({ otherPositionId })}
        />

        <PickerSelect
          label="Fase"
          items={STAGE_ITEMS}
          value={filters.stage}
          onChange={(stage) => updateFilters({ stage })}
        />

        <PickerSelect
          label="Ordina"
          items={SORT_ITEMS}
          value={filters.sort}
          onChange={(sort) => updateFilters({ sort })}
        />

        <div className="flex items-center gap-2 sm:self-end sm:pb-2">
          <Switch
            id={hideDoNotContactId}
            checked={filters.hideDoNotContact}
            onCheckedChange={(checked) =>
              updateFilters({ hideDoNotContact: checked })
            }
            aria-label="Nascondi non contattabili"
          />
          <Label htmlFor={hideDoNotContactId}>Nascondi non contattabili</Label>
        </div>
      </PickerFilters>

      <div className="flex flex-col gap-1.5">
        <p className="text-muted-foreground text-sm" aria-live="polite">
          {visible.length} candidati
        </p>
        <Combobox<string, true>
          items={visibleIds}
          multiple
          filter={false}
          value={selected}
          onValueChange={(next) => setSelected(next.filter(isSelectable))}
          query={filters.search}
          onQueryChange={(value) => updateFilters({ search: value })}
          itemToLabel={candidateName}
        >
          <ComboboxChips ref={anchor} className="w-full">
            <ComboboxValue>
              {selected.map((id) => (
                <ComboboxChip
                  key={id}
                  value={id}
                  aria-label={candidateName(id)}
                >
                  {candidateName(id)}
                </ComboboxChip>
              ))}
            </ComboboxValue>
            <ComboboxChipsInput
              placeholder="Seleziona candidati..."
              aria-label="Seleziona candidati"
            />
          </ComboboxChips>
          <ComboboxContent anchor={anchor}>
            <ComboboxEmpty>Nessun candidato trovato</ComboboxEmpty>
            <ComboboxList>
              {(id: string) => {
                const option = byId.get(id);
                if (!option) return null;
                return (
                  <CandidateItem
                    key={id}
                    option={option}
                    positionId={positionId}
                  />
                );
              }}
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
      </div>

      <PickerFooter
        confirmLabel={`Associa (${selected.length})`}
        onConfirm={handleSubmit}
        onCancel={onClose}
        isPending={isPending}
        disabled={selected.length === 0}
      />
    </>
  );
}

function CandidateItem({
  option,
  positionId,
}: {
  option: CandidatePickerOption;
  positionId: string;
}) {
  const eligibility = getCandidatePickerEligibility(option, positionId);
  const isDisabled = eligibility.status === "already_in_position";

  return (
    <ComboboxItem value={option.id} disabled={isDisabled}>
      <div className="flex flex-col gap-0.5 min-w-0">
        <span className="truncate">
          {option.firstName} {option.lastName}
        </span>
        <span className="text-muted-foreground text-xs truncate">
          {option.email}
        </span>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {eligibility.status === "already_in_position" && (
            <span
              className={cn(
                "px-2 py-0.5 rounded-full font-medium",
                getApplicationStagePresentation(eligibility.stage).badge,
              )}
            >
              Già in selezione ·{" "}
              {getApplicationStagePresentation(eligibility.stage).label}
            </span>
          )}
          {option.doNotContact && (
            <span className="text-warning">Da non contattare</span>
          )}
        </div>
      </div>
    </ComboboxItem>
  );
}
