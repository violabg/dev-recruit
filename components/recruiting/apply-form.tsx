"use client";

import { useAction } from "@/hooks/use-action";
import { Button } from "@/components/ui/button";
import { FileUpload } from "@/components/ui/file-upload";
import { InputField } from "@/components/ui/rhf-inputs";
import { applyAsCandidateAction } from "@/lib/actions/candidates";
import { candidateFormSchema } from "@/lib/schemas/candidate";
import { CV_AI_HINT, validateResumeFile } from "@/lib/utils/file-validation";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Loader2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";

const applySchema = candidateFormSchema.omit({ positionIds: true });

type ApplyFormProps = {
  /** The positions the visitor applies to; chosen outside the form */
  positionIds: string[];
  /** Top of the panel: the chosen positions. Hidden once sent. */
  header: ReactNode;
};

/**
 * Personal data, CV and submit of a public application. The positions come
 * from the page; the server accepts only open ones.
 */
export function ApplyForm({ positionIds, header }: ApplyFormProps) {
  const { run, isPending } = useAction();
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [isSent, setIsSent] = useState(false);

  const form = useForm({
    resolver: zodResolver(applySchema),
    defaultValues: { firstName: "", lastName: "", email: "" },
  });

  const submit = form.handleSubmit((values) => {
    const formData = new FormData();
    formData.append("firstName", values.firstName);
    formData.append("lastName", values.lastName);
    formData.append("email", values.email);
    formData.append("positionIds", JSON.stringify(positionIds));
    if (resumeFile) {
      formData.append("resumeFile", resumeFile);
    }

    run(() => applyAsCandidateAction(formData), {
      error: "Invio della candidatura non riuscito",
      onSuccess: () => {
        form.reset();
        setResumeFile(null);
        setIsSent(true);
      },
    });
  });

  if (isSent) {
    return (
      <div role="status" className="flex flex-col items-center py-8 text-center">
        <CheckCircle2 aria-hidden className="mb-4 size-12 text-success" />
        <h2 className="font-display font-bold text-heading text-xl">
          Candidatura inviata
        </h2>
        <p className="mt-2 max-w-sm text-muted-foreground">
          Grazie. Il team valuta il tuo profilo e ti scrive all&apos;indirizzo che
          hai indicato se c&apos;è un seguito.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col" noValidate>
      {header}

      <fieldset className="mt-6 pt-6 border-t" disabled={isPending}>
        <legend className="float-left mb-4 w-full font-display font-bold text-heading text-base">
          I tuoi dati
        </legend>
        <div className="clear-both gap-4 grid grid-cols-1 sm:grid-cols-2">
          <InputField
            control={form.control}
            name="firstName"
            label="Nome"
            required
            autoComplete="given-name"
          />
          <InputField
            control={form.control}
            name="lastName"
            label="Cognome"
            required
            autoComplete="family-name"
          />
          <InputField
            control={form.control}
            name="email"
            label="Email"
            type="email"
            required
            autoComplete="email"
          />
        </div>
      </fieldset>

      <div className="mt-6 pt-6 border-t">
        <h3 className="mb-4 font-display font-bold text-heading text-base">
          Curriculum
        </h3>
        <p className="mb-2 text-sm text-muted-foreground">{CV_AI_HINT}</p>
        <p className="mb-3 text-sm text-muted-foreground">
          Demo HR · Usa solo dati di fantasia. Il team può usare servizi AI esterni
          per sintetizzare il CV e preparare domande. La decisione spetta alle persone.
          Se ti sei già candidato, il team valuta il nuovo CV prima di sostituire
          quello che ha.
        </p>
        <FileUpload
          onFileSelect={setResumeFile}
          isUploading={isPending}
          disabled={isPending}
          validateFile={validateResumeFile}
        />
      </div>

      <Button type="submit" size="lg" className="mt-6 w-full" disabled={isPending}>
        {isPending ? (
          <>
            <Loader2 className="animate-spin" />
            Invio in corso
          </>
        ) : (
          "Invia candidatura"
        )}
      </Button>
    </form>
  );
}
