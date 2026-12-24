"use client";

import {
  AdminFormCard,
  useCorrection,
} from "@/components/admin/admin-form-card";
import { APPLICATION_STAGE_PRESENTATION } from "@/lib/presentation/application-stage";
import { SelectField, TextareaField } from "@/components/ui/rhf-inputs";
import {
  adminDeleteApplicationPhaseAction,
  adminUpdateApplicationAction,
  adminUpdateApplicationPhaseAction,
} from "@/lib/actions/admin/entities";
import { PracticalInfoFields } from "@/components/applications/practical-info-fields";
import { CorrectionConfirm } from "@/components/admin/correction-confirm";
import type { EngagementType } from "@/lib/db-types";
import {
  adminApplicationFormSchema,
  type AdminApplicationFormData,
} from "@/lib/schemas/admin";
import {
  adminApplicationPhaseFormSchema,
  type AdminApplicationPhaseFormData,
} from "@/lib/schemas/admin";
import { zodResolver } from "@hookform/resolvers/zod";
import { type ReactNode } from "react";
import { useForm } from "react-hook-form";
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
  const { correct, formProps } = useCorrection();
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
    correct(
      (reason) => adminUpdateApplicationAction(application.id, values, reason),
      "Candidatura aggiornata",
    );
  });

  return (
    <AdminFormCard title="Candidatura" onSubmit={onSubmit} {...formProps}>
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
        <legend className="text-sm font-medium">Informazioni pratiche</legend>
        <PracticalInfoFields
          control={form.control}
          engagementType={engagementType}
          under="practicalInfo"
        />
      </fieldset>
    </AdminFormCard>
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
  guidedActions,
}: {
  phase: {
    id: string;
    name?: string;
    status: AdminApplicationPhaseFormData["status"];
    outcome: AdminApplicationPhaseFormData["outcome"];
    reasonId: string | null;
    note: string | null;
  };
  reasons: { id: string; label: string }[];
  guidedActions?: ReactNode;
}) {
  const { correct, formProps } = useCorrection();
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
    correct(
      (reason) => adminUpdateApplicationPhaseAction(phase.id, values, reason),
      "Fase aggiornata",
    );
  });

  return (
    <AdminFormCard
      title={phase.name ? `Fase: ${phase.name}` : "Fase della candidatura"}
      onSubmit={onSubmit}
      {...formProps}
      submitLabel="Salva fase"
      actions={guidedActions}
      footer={
        <CorrectionConfirm
          action={(reason) =>
            adminDeleteApplicationPhaseAction(phase.id, reason)
          }
          title="Eliminare la fase?"
          description="La fase esce dalla storia della candidatura."
          label="Elimina fase"
          variant="destructive"
          destructive
          successMessage="Fase eliminata"
        />
      }
    >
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
    </AdminFormCard>
  );
}
