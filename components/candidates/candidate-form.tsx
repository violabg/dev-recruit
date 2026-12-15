"use client";

import { NoteActions } from "@/components/notes/note-actions";
import { AssignPositionDialog } from "./assign-position-dialog";
import type { findExistingCandidate } from "@/lib/services/candidates";
import { EMAIL_TAKEN_MESSAGE } from "@/lib/schemas/candidate";
import Link from "next/link";
import { routes } from "@/lib/routes";
import { useAction } from "@/hooks/use-action";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DateField,
  InputField,
  MultiSelectField,
  SwitchField,
  TextareaField,
} from "@/components/ui/rhf-inputs";
import {
  createCandidateAction,
  findExistingCandidateAction,
  updateCandidateAction,
} from "@/lib/actions/candidates";
import { triageHandoffMessage } from "@/lib/utils/triage-handoff";
import { Candidate } from "@/lib/prisma/client";
import {
  candidateFormSchema,
  candidateUpdateSchema,
} from "@/lib/schemas/candidate";
import { CV_AI_HINT, validateResumeFile } from "@/lib/utils/file-validation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Briefcase, FileText, Loader2, User } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "@/components/ui/toast";
import { FileUpload } from "../ui/file-upload";

type CandidateFormProps =
  | {
      mode: "new";
      positions: { id: string; title: string }[];
      defaultPositionId?: string;
      disabled?: boolean;
      onPositionSelect?: (positionIds: string[]) => void;
    }
  | {
      mode: "edit";
      positions: { id: string; title: string }[];
      candidate: Pick<
        Candidate,
        | "id"
        | "firstName"
        | "lastName"
        | "email"
        | "dateOfBirth"
        | "resumeUrl"
        | "doNotContact"
        | "doNotContactNote"
      > & {
        positionIds: string[];
      };
      disabled?: boolean;
      onPositionSelect?: (positionIds: string[]) => void;
    };

export const CandidateForm = (props: CandidateFormProps) => {
  const router = useRouter();
  const { run, isPending } = useAction();
  const [match, setMatch] = useState<{
    candidate: NonNullable<Awaited<ReturnType<typeof findExistingCandidate>>>;
    email: string;
    positions: string[];
  } | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [removeExistingResume, setRemoveExistingResume] = useState(false);
  const isEditMode = props.mode === "edit";

  const formatDateForInput = (value?: Date | string | null) => {
    if (!value) {
      return undefined;
    }
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) {
      return undefined;
    }
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  // Use appropriate schema and type based on mode
  const schema = isEditMode ? candidateUpdateSchema : candidateFormSchema;

  const pathname = usePathname();

  // Reset form when entering the page with current props
  const defaultPositionId =
    !isEditMode && "defaultPositionId" in props
      ? props.defaultPositionId
      : undefined;

  const initialValues = useMemo(
    () =>
      isEditMode
        ? {
            firstName: props.candidate.firstName,
            lastName: props.candidate.lastName,
            email: props.candidate.email,
            dateOfBirth: formatDateForInput(props.candidate.dateOfBirth),
            positionIds: [] as string[],
            doNotContact: props.candidate.doNotContact,
            doNotContactNote: props.candidate.doNotContactNote ?? "",
          }
        : {
            firstName: "",
            lastName: "",
            email: "",
            positionIds: defaultPositionId ? [defaultPositionId] : [],
          },
    [defaultPositionId, isEditMode, props],
  );

  const handleCancel = () => {
    router.back();
  };

  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: initialValues,
  });

  const email = useWatch({ control: form.control, name: "email" });
  // The note field is shown only while "Non ricontattare" is on
  const doNotContact = useWatch({
    control: form.control,
    name: "doNotContact" as never,
  }) as unknown as boolean | undefined;

  // Reset local file state when the form source changes (adjust during render)
  const [resetKey, setResetKey] = useState({ initialValues, pathname });
  if (
    resetKey.initialValues !== initialValues ||
    resetKey.pathname !== pathname
  ) {
    setResetKey({ initialValues, pathname });
    setSelectedFile(null);
    setRemoveExistingResume(false);
  }

  // Sync react-hook-form (external store) with the latest initial values
  useEffect(() => {
    form.reset(initialValues);
  }, [form, initialValues, pathname]);

  const handleFileSelect = (file: File | null) => {
    setSelectedFile(file);
    if (file) {
      setRemoveExistingResume(false);
    }
  };

  const handleRemoveExisting = () => {
    setRemoveExistingResume(true);
    setSelectedFile(null);
  };

  const handleFormSubmission = (values: Record<string, unknown>) => {
    const formData = new FormData();

    if (values.firstName !== undefined) {
      formData.append("firstName", String(values.firstName));
    }

    if (values.lastName !== undefined) {
      formData.append("lastName", String(values.lastName));
    }

    if (values.email !== undefined) {
      formData.append("email", String(values.email));
    }

    if (
      !isEditMode &&
      values.positionIds !== undefined &&
      Array.isArray(values.positionIds)
    ) {
      formData.append("positionIds", JSON.stringify(values.positionIds));
    }

    if (values.dateOfBirth !== undefined && values.dateOfBirth !== null) {
      formData.append(
        "dateOfBirth",
        values.dateOfBirth instanceof Date
          ? values.dateOfBirth.toISOString()
          : String(values.dateOfBirth),
      );
    }

    // Handle file upload
    if (selectedFile) {
      formData.append("resumeFile", selectedFile);
    }

    if (isEditMode) {
      const doNotContact = values.doNotContact === true;
      formData.append("doNotContact", doNotContact ? "true" : "false");
      formData.append(
        "doNotContactNote",
        doNotContact && typeof values.doNotContactNote === "string"
          ? values.doNotContactNote
          : "",
      );

      // Flag to remove existing resume
      if (removeExistingResume) {
        formData.append("removeResume", "true");
      }

      run(() => updateCandidateAction(props.candidate.id, formData), {
        error: "Errore durante l'aggiornamento del candidato",
        onSuccess: () =>
          router.push(routes.candidate(props.candidate.id)),
      });

      return;
    }

    run(() => createCandidateAction(formData), {
      onError: (message) => {
        toast.error(message);
        if (message !== EMAIL_TAKEN_MESSAGE || !values.email) return;
        const submittedEmail = String(values.email);
        const positions = Array.isArray(values.positionIds) ? values.positionIds.map(String) : [];
        void run(() => findExistingCandidateAction(submittedEmail), {
          onSuccess: ({ candidate }) => {
            if (candidate) setMatch({ candidate, email: submittedEmail, positions });
          },
        });
      },
      onSuccess: ({ candidateId, responsibles, uploadFailed }) => {
        if (uploadFailed) toast.error("Candidato creato senza CV. Riprova da Modifica profilo.");
        const handoff = triageHandoffMessage(responsibles);
        if (handoff) {
          toast.success("Candidato creato", { description: handoff });
        }
        router.push(routes.candidate(candidateId));
      },
    });
  };

  return (
    <form
      onSubmit={form.handleSubmit(handleFormSubmission)}
      className="flex flex-col gap-6"
    >
      {match && email?.trim().toLowerCase() === match.email && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-lg border p-4">
          <Link className="underline" href={routes.candidate(match.candidate.id)}>
            {match.candidate.firstName} {match.candidate.lastName}
          </Link>
          <span>Profilo esistente. Verifica la persona prima di associarla. I dati e il CV restano invariati.</span>
          <AssignPositionDialog
            onAssigned={() => router.push(routes.candidate(match.candidate.id))}
            candidateId={match.candidate.id}
            doNotContact={match.candidate.doNotContact}
            doNotContactNote={match.candidate.doNotContactNote}
            positions={props.positions.filter(({ id }) =>
              match.positions.includes(id) && !match.candidate.applications.some((app) => app.positionId === id)
            )}
          />
        </div>
      )}
      <div className="gap-6 grid grid-cols-1 @5xl/page:grid-cols-12">
        {/* Left Column: Personal Info & Resume */}
        <div className="flex flex-col gap-6 @5xl/page:col-span-8">
          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-2 text-lg">
                <User className="size-5 text-primary" />
                Dati Personali
              </CardTitle>
            </CardHeader>
            <CardContent className="gap-6 grid grid-cols-1 @3xl/page:grid-cols-2">
              <InputField
                control={form.control}
                name="firstName"
                label="Nome"
                required
                placeholder="Nome"
              />
              <InputField
                control={form.control}
                name="lastName"
                label="Cognome"
                required
                placeholder="Cognome"
              />
              <InputField
                control={form.control}
                name="email"
                label="Email"
                required
                placeholder="Email candidato"
                type="email"
              />
              <DateField
                control={form.control}
                name="dateOfBirth"
                label="Data di nascita"
                className="w-full"
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-2 text-lg">
                <FileText className="size-5 text-primary" aria-hidden />
                Curriculum Vitae
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="mb-2 text-sm text-muted-foreground">{CV_AI_HINT}</p>
        <FileUpload
                currentFileUrl={
                  isEditMode && !removeExistingResume
                    ? props.candidate.resumeUrl
                    : undefined
                }
                onFileSelect={handleFileSelect}
                onRemoveExisting={isEditMode ? handleRemoveExisting : undefined}
                isUploading={isPending}
                disabled={isPending}
                validateFile={validateResumeFile}
              />
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Position & Status */}
        <div className="flex flex-col gap-6 @5xl/page:col-span-4">
          <Card className="top-6 sticky">
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-2 text-lg">
                <Briefcase className="size-5 text-primary" />
                Candidatura
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-6">
              {!isEditMode && (
                <MultiSelectField
                  control={form.control}
                  name="positionIds"
                  label="Posizioni"
                  required
                  disabled={props.disabled}
                  placeholder="Seleziona posizioni"
                  showClear
                  options={props.positions.map((position) => ({
                    value: position.id,
                    label: position.title,
                  }))}
                  onChange={(values) => {
                    if (props.onPositionSelect) {
                      props.onPositionSelect(values);
                    }
                  }}
                />
              )}

              {isEditMode && (
                <SwitchField
                  control={form.control}
                  name="doNotContact"
                  label="Non ricontattare"
                  disabled={isPending}
                />
              )}

              {isEditMode && doNotContact && (
                <TextareaField
                  control={form.control}
                  name="doNotContactNote"
                  label="Nota"
                  maxLength={500}
                  disabled={isPending}
                  footer={(field) => (
                    <NoteActions {...field} disabled={isPending} />
                  )}
                />
              )}

              <div className="flex flex-col gap-3 pt-4 border-t">
                <Button type="submit" disabled={isPending} className="w-full">
                  {isPending ? (
                    <>
                      <Loader2 className="mr-2 size-4 animate-spin" />
                      {isEditMode ? "Salvataggio..." : "Creazione..."}
                    </>
                  ) : isEditMode ? (
                    "Aggiorna candidato"
                  ) : (
                    "Crea candidato"
                  )}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleCancel}
                  disabled={isPending}
                  className="w-full"
                >
                  Annulla
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

    </form>
  );
};
