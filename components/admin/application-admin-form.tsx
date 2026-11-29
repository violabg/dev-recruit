"use client";

import { APPLICATION_STAGE_PRESENTATION } from "@/components/applications/application-stage";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InputField, SelectField, TextareaField } from "@/components/ui/rhf-inputs";
import {
  adminDeleteApplicationPhaseAction,
  adminUpdateApplicationAction,
  adminUpdateApplicationPhaseAction,
} from "@/lib/actions/admin/entities";
import { DeleteWithConfirm } from "@/components/ui/delete-with-confirm";
import type { EngagementType } from "@/lib/prisma/client";
import {
  adminApplicationFormSchema,
  type AdminApplicationFormData,
} from "@/lib/schemas/admin";
import { errorMessage } from "@/lib/utils/action-result";
import {
  adminApplicationPhaseFormSchema,
  type AdminApplicationPhaseFormData,
} from "@/lib/schemas/admin";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";

const STAGE_OPTIONS = Object.keys(APPLICATION_STAGE_PRESENTATION).map(
  (value) => ({
    value,
    label:
      APPLICATION_STAGE_PRESENTATION[
        value as keyof typeof APPLICATION_STAGE_PRESENTATION
      ].label,
  }),
);

/** Admin edit of an application: stage, triage and practical information. */
export function ApplicationAdminForm({
  application,
  reasons,
  engagementType,
}: {
  application: {
    id: string;
    stage: AdminApplicationFormData["stage"];
    triageReasonId: string | null;
    triageNote: string | null;
    practicalInfo: AdminApplicationFormData["practicalInfo"];
  };
  reasons: { id: string; label: string }[];
  engagementType: EngagementType;
}) {
  const [isPending, startTransition] = useTransition();
  const form = useForm<
    z.input<typeof adminApplicationFormSchema>,
    unknown,
    AdminApplicationFormData
  >({
    resolver: zodResolver(adminApplicationFormSchema),
    values: {
      stage: application.stage,
      triageReasonId: application.triageReasonId,
      triageNote: application.triageNote,
      practicalInfo: application.practicalInfo,
    },
  });

  const onSubmit = form.handleSubmit((values) => {
    startTransition(async () => {
      const result = await adminUpdateApplicationAction(application.id, values);
      if (!result.success) {
        toast.error(errorMessage(result.error));
        return;
      }
      toast.success("Candidatura aggiornata");
    });
  });

  const setNumber = (
    name: "practicalInfo.expectedCompensation",
    raw: string,
  ) => {
    form.setValue(name, raw === "" ? undefined : Number(raw), {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Candidatura</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          <SelectField
            control={form.control}
            name="stage"
            label="Stato"
            options={STAGE_OPTIONS}
            required
          />
          <SelectField
            control={form.control}
            name="triageReasonId"
            label="Motivo del triage"
            options={[
              { value: "", label: "Nessuno" },
              ...reasons.map((reason) => ({
                value: reason.id,
                label: reason.label,
              })),
            ]}
            onValueChange={(value) =>
              form.setValue("triageReasonId", value || null, {
                shouldDirty: true,
              })
            }
          />
          <TextareaField
            control={form.control}
            name="triageNote"
            label="Nota del triage"
            maxLength={2000}
          />

          <fieldset className="flex flex-col gap-3">
            <legend className="text-sm font-medium">
              Informazioni pratiche
            </legend>
            <InputField
              control={form.control}
              name="practicalInfo.expectedCompensation"
              label={
                engagementType === "external"
                  ? "Tariffa giornaliera"
                  : "RAL attesa"
              }
              type="number"
              min={0}
              onChange={(event) =>
                setNumber(
                  "practicalInfo.expectedCompensation",
                  event.target.value,
                )
              }
            />
            <InputField
              control={form.control}
              name="practicalInfo.noticePeriod"
              label="Preavviso"
            />
            <InputField
              control={form.control}
              name="practicalInfo.availableFrom"
              label="Disponibile dal"
              type="date"
            />
            <SelectField
              control={form.control}
              name="practicalInfo.workMode"
              label="Modalità"
              placeholder="Scegli la modalità"
              options={[
                { value: "onsite", label: "Sede" },
                { value: "hybrid", label: "Ibrido" },
                { value: "remote", label: "Remoto" },
              ]}
            />
            <InputField
              control={form.control}
              name="practicalInfo.location"
              label="Luogo"
            />
          </fieldset>

          <div className="flex justify-end">
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="size-4 animate-spin" />}
              Salva
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

const PHASE_STATUS_OPTIONS = [
  "pending",
  "session_planned",
  "awaiting_decision",
  "advanced",
  "stopped",
].map((value) => ({
  value,
  label:
    value === "pending"
      ? "Da pianificare"
      : value === "session_planned"
        ? "Sessione pianificata"
        : value === "awaiting_decision"
          ? "In attesa"
          : value === "advanced"
            ? "Avanti"
            : "Stop",
}));

/** Admin edit of one application phase, with its delete. */
export function ApplicationPhaseAdminForm({
  phase,
  reasons,
}: {
  phase: {
    id: string;
    status: AdminApplicationPhaseFormData["status"];
    outcome: AdminApplicationPhaseFormData["outcome"];
    reasonId: string | null;
    note: string | null;
  };
  reasons: { id: string; label: string }[];
}) {
  const [isPending, startTransition] = useTransition();
  const form = useForm<
    z.input<typeof adminApplicationPhaseFormSchema>,
    unknown,
    AdminApplicationPhaseFormData
  >({
    resolver: zodResolver(adminApplicationPhaseFormSchema),
    values: {
      status: phase.status,
      outcome: phase.outcome,
      reasonId: phase.reasonId,
      note: phase.note,
    },
  });

  const onSubmit = form.handleSubmit((values) => {
    startTransition(async () => {
      const result = await adminUpdateApplicationPhaseAction(phase.id, values);
      if (!result.success) {
        toast.error(errorMessage(result.error));
        return;
      }
      toast.success("Fase aggiornata");
    });
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Fase della candidatura</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
          <SelectField
            control={form.control}
            name="status"
            label="Stato"
            options={PHASE_STATUS_OPTIONS}
            required
          />
          <SelectField
            control={form.control}
            name="outcome"
            label="Esito"
            options={[
              { value: "", label: "Nessuno" },
              { value: "advance", label: "Avanti" },
              { value: "stop", label: "Stop" },
            ]}
            onValueChange={(value) =>
              form.setValue("outcome", (value || null) as never, {
                shouldDirty: true,
              })
            }
          />
          <SelectField
            control={form.control}
            name="reasonId"
            label="Motivo"
            options={[
              { value: "", label: "Nessuno" },
              ...reasons.map((reason) => ({
                value: reason.id,
                label: reason.label,
              })),
            ]}
            onValueChange={(value) =>
              form.setValue("reasonId", value || null, {
                shouldDirty: true,
              })
            }
          />
          <TextareaField
            control={form.control}
            name="note"
            label="Nota"
            maxLength={2000}
          />
          <div className="flex justify-end">
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="size-4 animate-spin" />}
              Salva fase
            </Button>
          </div>
        </form>
        <DeleteWithConfirm
          deleteAction={() => adminDeleteApplicationPhaseAction(phase.id)}
          title="Eliminare la fase?"
          description="La fase esce dalla storia della candidatura."
          label="Elimina fase"
          variant="outline"
          successMessage="Fase eliminata"
        />
      </CardContent>
    </Card>
  );
}
