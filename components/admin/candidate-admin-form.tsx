"use client";

import {
  AdminFormCard,
  useCorrection,
} from "@/components/admin/admin-form-card";
import {
  InputField,
  SwitchField,
  TextareaField,
} from "@/components/ui/rhf-inputs";
import { adminUpdateCandidateAction } from "@/lib/actions/admin/entities";
import {
  adminCandidateFormSchema,
  type AdminCandidateFormData,
} from "@/lib/schemas/admin";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

/** Plain edit of a candidate's own fields. */
export function CandidateAdminForm({
  candidate,
}: {
  candidate: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    doNotContact: boolean;
    doNotContactNote: string | null;
  };
}) {
  const { correct, formProps, isPending } = useCorrection();

  const form = useForm<AdminCandidateFormData>({
    resolver: zodResolver(adminCandidateFormSchema),
    values: {
      firstName: candidate.firstName,
      lastName: candidate.lastName,
      email: candidate.email,
      doNotContact: candidate.doNotContact,
      doNotContactNote: candidate.doNotContactNote ?? "",
    },
  });

  const onSubmit = (values: AdminCandidateFormData) => {
    correct(
      (reason) =>
        adminUpdateCandidateAction(
          candidate.id,
          {
            ...values,
            doNotContactNote:
              values.doNotContactNote === "" ? null : values.doNotContactNote,
          },
          reason,
        ),
      "Candidato aggiornato",
    );
  };

  return (
    <AdminFormCard
      title="Dati del candidato"
      onSubmit={form.handleSubmit(onSubmit)}
      {...formProps}
    >
      <div className="gap-4 grid grid-cols-1 @3xl/page:grid-cols-2">
        <InputField
          control={form.control}
          name="firstName"
          label="Nome"
          disabled={isPending}
          required
        />
        <InputField
          control={form.control}
          name="lastName"
          label="Cognome"
          disabled={isPending}
          required
        />
      </div>
      <InputField
        control={form.control}
        name="email"
        type="email"
        label="Email"
        disabled={isPending}
        required
      />
      <SwitchField
        control={form.control}
        name="doNotContact"
        label="Non contattare"
        description="Ha chiesto di non ricevere contatti"
        disabled={isPending}
      />
      <TextareaField
        control={form.control}
        name="doNotContactNote"
        label="Nota sul contatto"
        disabled={isPending}
      />
    </AdminFormCard>
  );
}
