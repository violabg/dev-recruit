"use client";

import { useAction } from "@/hooks/use-action";
import { CorrectionReasonField } from "@/components/admin/correction-confirm";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InputField, SwitchField, TextareaField } from "@/components/ui/rhf-inputs";
import { adminUpdateCandidateAction } from "@/lib/actions/admin/entities";
import {
  adminCandidateFormSchema,
  type AdminCandidateFormData,
} from "@/lib/schemas/admin";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useState } from "react";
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
  const { run, isPending } = useAction();
  const [reason, setReason] = useState("");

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
    run(
      () =>
        adminUpdateCandidateAction(candidate.id, {
          ...values,
          doNotContactNote:
            values.doNotContactNote === "" ? null : values.doNotContactNote,
        }, reason),
      { success: "Candidato aggiornato", onSuccess: () => setReason(""), },
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Dati del candidato</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="flex flex-col gap-4"
          noValidate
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
            description="Il candidato ha chiesto di non essere contattato"
            disabled={isPending}
          />
          <TextareaField
            control={form.control}
            name="doNotContactNote"
            label="Nota sul contatto"
            disabled={isPending}
          />
          <CorrectionReasonField value={reason} onChange={setReason} />
          <div className="flex justify-end">
            <Button type="submit" disabled={isPending || !reason.trim()}>
              {isPending && <Loader2 className="size-4 animate-spin" />}
              Salva
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
