"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  InputField,
  InputWithTagField,
  SelectField,
  TextareaField,
} from "@/components/ui/rhf-inputs";
import { adminUpdatePositionAction } from "@/lib/actions/admin/entities";
import {
  ENGAGEMENT_TYPE_OPTIONS,
  POSITION_STATUS_PRESENTATION,
} from "@/components/positions/position-status";
import {
  adminPositionFormSchema,
  type AdminPositionFormData,
} from "@/lib/schemas/admin";
import { errorMessage, GENERIC_ERROR } from "@/lib/utils/action-result";
import type { PositionStatus } from "@/lib/prisma/client";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

const STATUS_OPTIONS = (
  Object.keys(POSITION_STATUS_PRESENTATION) as PositionStatus[]
).map((value) => ({
  value,
  label: POSITION_STATUS_PRESENTATION[value].label,
}));

/** Admin edit of a position: every field, any state allowed. */
export function PositionAdminForm({
  position,
  users,
}: {
  position: {
    id: string;
    title: string;
    description: string | null;
    status: PositionStatus;
    engagementType: "internal" | "external";
    ownerId: string;
    experienceLevel: string;
    skills: string[];
    softSkills: string[];
    contractType: string | null;
    pathTemplateName: string | null;
  };
  users: { id: string; name: string }[];
}) {
  const [isPending, startTransition] = useTransition();

  const form = useForm<AdminPositionFormData>({
    resolver: zodResolver(adminPositionFormSchema),
    values: {
      title: position.title,
      description: position.description ?? "",
      ownerId: position.ownerId,
      engagementType: position.engagementType,
      status: position.status,
      experienceLevel: position.experienceLevel,
      skills: position.skills,
      softSkills: position.softSkills,
      contractType: position.contractType ?? "",
    },
  });

  const onSubmit = (values: AdminPositionFormData) => {
    startTransition(async () => {
      try {
        const result = await adminUpdatePositionAction(position.id, values);

        if (!result.success) {
          toast.error(errorMessage(result.error));
          return;
        }

        toast.success("Posizione aggiornata");
      } catch {
        toast.error(GENERIC_ERROR);
      }
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Dati della posizione</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="flex flex-col gap-4"
          noValidate
        >
          <InputField
            control={form.control}
            name="title"
            label="Titolo"
            disabled={isPending}
            required
          />
          <TextareaField
            control={form.control}
            name="description"
            label="Descrizione"
            disabled={isPending}
          />
          <SelectField
            control={form.control}
            name="ownerId"
            label="Responsabile"
            options={users.map((user) => ({
              value: user.id,
              label: user.name,
            }))}
            triggerProps={{ disabled: isPending }}
            required
          />
          <SelectField
            control={form.control}
            name="engagementType"
            label="Tipo di ingaggio"
            options={ENGAGEMENT_TYPE_OPTIONS}
            triggerProps={{ disabled: isPending }}
            required
          />
          <SelectField
            control={form.control}
            name="status"
            label="Stato"
            options={STATUS_OPTIONS}
            triggerProps={{ disabled: isPending }}
            required
          />
          <InputField
            control={form.control}
            name="experienceLevel"
            label="Livello di esperienza"
            disabled={isPending}
          />
          <InputWithTagField
            control={form.control}
            name="skills"
            label="Tech Stack"
            placeholder="Aggiungi una competenza..."
            showClear
          />
          <InputWithTagField
            control={form.control}
            name="softSkills"
            label="Soft Skills"
            placeholder="Aggiungi una soft skill..."
            showClear
          />
          <InputField
            control={form.control}
            name="contractType"
            label="Tipo di contratto"
            disabled={isPending}
          />
          <div className="flex flex-col gap-1">
            <span className="font-bold text-sm">Modello di percorso</span>
            <span className="text-muted-foreground text-sm">
              {position.pathTemplateName ?? "Nessun modello"}
            </span>
            <span className="text-muted-foreground text-xs">
              Il modello non si cambia da qui: le fasi della posizione restano
              quelle copiate alla creazione.
            </span>
          </div>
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
