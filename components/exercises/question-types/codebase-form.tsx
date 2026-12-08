"use client";

import { useAction } from "@/hooks/use-action";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  InputField,
  InputWithTagField,
  TextareaField,
} from "@/components/ui/rhf-inputs";
import { uploadCodebaseArchiveAction } from "@/lib/actions/questions";
import { validateCodebaseArchiveFile } from "@/lib/services/r2-storage";
import { formatArchiveSize } from "@/lib/utils/codebase-url";
import {
  FileArchive,
  GitBranch,
  Loader2,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { useRef, useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { toast } from "sonner";

type CodebaseSource = "git" | "zip";

type CodebaseFormProps = {
  index: number;
  skillSuggestions?: string[];
};

export function CodebaseForm({
  index,
  skillSuggestions = [],
}: CodebaseFormProps) {
  const form = useFormContext();
  const { run, isPending } = useAction();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const repositoryUrl = useWatch({
    control: form.control,
    name: `questions.${index}.repositoryUrl`,
  }) as string | undefined;
  const archiveUrl = useWatch({
    control: form.control,
    name: `questions.${index}.archiveUrl`,
  }) as string | undefined;
  const archiveName = useWatch({
    control: form.control,
    name: `questions.${index}.archiveName`,
  }) as string | undefined;
  const archiveSize = useWatch({
    control: form.control,
    name: `questions.${index}.archiveSize`,
  }) as number | undefined;
  const keywords = (useWatch({
    control: form.control,
    name: `questions.${index}.keywords`,
  }) as string[] | undefined) ?? [];

  const [source, setSource] = useState<CodebaseSource>(() =>
    archiveUrl && !repositoryUrl ? "zip" : "git",
  );

  const questionsErrors = form.formState.errors.questions;
  const questionErrors = Array.isArray(questionsErrors)
    ? questionsErrors[index]
    : undefined;

  const switchSource = (next: CodebaseSource) => {
    setSource(next);
    if (next === "git") {
      form.setValue(`questions.${index}.archiveUrl`, "", {
        shouldDirty: true,
        shouldValidate: true,
      });
      form.setValue(`questions.${index}.archiveName`, "", {
        shouldDirty: true,
      });
      form.setValue(`questions.${index}.archiveSize`, undefined, {
        shouldDirty: true,
      });
    } else {
      form.setValue(`questions.${index}.repositoryUrl`, "", {
        shouldDirty: true,
        shouldValidate: true,
      });
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const check = validateCodebaseArchiveFile(file);
    if (!check.valid) {
      toast.error(check.error ?? "Archivio ZIP non valido");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);

    run(() => uploadCodebaseArchiveAction(formData), {
      success: "Archivio ZIP caricato",
      onSuccess: ({ url, name, size }) => {
        form.setValue(`questions.${index}.repositoryUrl`, "", {
          shouldDirty: true,
        });
        form.setValue(`questions.${index}.archiveUrl`, url, {
          shouldDirty: true,
          shouldValidate: true,
        });
        form.setValue(`questions.${index}.archiveName`, name, {
          shouldDirty: true,
        });
        form.setValue(`questions.${index}.archiveSize`, size, {
          shouldDirty: true,
        });
      },
    });
  };

  const handleClearArchive = () => {
    form.setValue(`questions.${index}.archiveUrl`, "", {
      shouldDirty: true,
      shouldValidate: true,
    });
    form.setValue(`questions.${index}.archiveName`, "", {
      shouldDirty: true,
    });
    form.setValue(`questions.${index}.archiveSize`, undefined, {
      shouldDirty: true,
    });
  };

  const toggleSuggestedTag = (tag: string) => {
    const exists = keywords.some(
      (item) => item.toLowerCase() === tag.toLowerCase(),
    );
    const next = exists
      ? keywords.filter((item) => item.toLowerCase() !== tag.toLowerCase())
      : [...keywords, tag];
    form.setValue(`questions.${index}.keywords`, next, { shouldDirty: true });
  };

  const handleTimeLimitChange = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const raw = event.target.value.trim();
    form.setValue(
      `questions.${index}.timeLimit`,
      raw === "" ? null : Number(raw),
      { shouldDirty: true, shouldValidate: true },
    );
  };

  const sizeLabel = formatArchiveSize(archiveSize);
  const availableSuggestions = skillSuggestions.filter(
    (skill) =>
      !keywords.some((tag) => tag.toLowerCase() === skill.toLowerCase()),
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <span className="font-medium text-sm">
          Sorgente codebase
          <span aria-hidden className="ps-1 text-destructive">
            *
          </span>
        </span>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant={source === "git" ? "default" : "outline"}
            onClick={() => switchSource("git")}
          >
            <GitBranch className="mr-1.5 size-4" />
            Repository Git
          </Button>
          <Button
            type="button"
            size="sm"
            variant={source === "zip" ? "default" : "outline"}
            onClick={() => switchSource("zip")}
          >
            <FileArchive className="mr-1.5 size-4" />
            Archivio ZIP
          </Button>
        </div>
      </div>

      {source === "git" ? (
        <Field data-invalid={Boolean(questionErrors?.repositoryUrl)}>
          <FieldLabel htmlFor={`questions.${index}.repositoryUrl`} className="font-bold">
            URL del repository Git
            <span aria-hidden className="ps-1 text-destructive">
              *
            </span>
          </FieldLabel>
          <FieldContent>
            <Input
              id={`questions.${index}.repositoryUrl`}
              name={`questions.${index}.repositoryUrl`}
              value={repositoryUrl ?? ""}
              onChange={(event) =>
                form.setValue(
                  `questions.${index}.repositoryUrl`,
                  event.target.value,
                  { shouldDirty: true, shouldValidate: true },
                )
              }
              placeholder="https://github.com/org/starter-repo.git"
              aria-invalid={Boolean(questionErrors?.repositoryUrl)}
              aria-required
            />
          </FieldContent>
          <FieldDescription>
            Supporta https://, http:// oppure SSH (git@github.com:org/repo.git)
          </FieldDescription>
          <FieldError
            errors={
              questionErrors?.repositoryUrl
                ? [questionErrors.repositoryUrl]
                : undefined
            }
          />
        </Field>
      ) : (
        <Field>
          <FieldLabel>
            Archivio ZIP della codebase
            <span aria-hidden className="ps-1 text-destructive">
              *
            </span>
          </FieldLabel>
          <FieldContent>
            <input
              ref={fileInputRef}
              type="file"
              accept=".zip,application/zip,application/x-zip-compressed"
              className="hidden"
              onChange={handleFileChange}
            />
            {archiveUrl ? (
              <div className="flex flex-wrap justify-between items-center gap-3 bg-muted/40 p-3 border rounded-md">
                <div className="flex items-center gap-2 min-w-0">
                  <FileArchive className="size-4 shrink-0 text-primary" />
                  <div className="flex flex-col min-w-0">
                    <span className="font-medium text-sm truncate">
                      {archiveName || "Archivio ZIP caricato"}
                    </span>
                    {sizeLabel && (
                      <span className="text-muted-foreground text-xs">
                        {sizeLabel}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isPending}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {isPending ? (
                      <Loader2 className="mr-1.5 size-4 animate-spin" />
                    ) : (
                      <Upload className="mr-1.5 size-4" />
                    )}
                    Sostituisci
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isPending}
                    onClick={handleClearArchive}
                  >
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-fit"
                disabled={isPending}
                onClick={() => fileInputRef.current?.click()}
              >
                {isPending ? (
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                ) : (
                  <Upload className="mr-1.5 size-4" />
                )}
                {isPending ? "Caricamento..." : "Carica archivio ZIP"}
              </Button>
            )}
          </FieldContent>
          <FieldDescription>
            Formato .zip, dimensione massima 25 MB. Validato lato server prima
            del salvataggio.
          </FieldDescription>
          <FieldError
            errors={
              questionErrors?.archiveUrl
                ? [questionErrors.archiveUrl]
                : questionErrors?.repositoryUrl
                  ? [questionErrors.repositoryUrl]
                  : undefined
            }
          />
        </Field>
      )}

      <TextareaField
        control={form.control}
        name={`questions.${index}.explanation`}
        label="Istruzioni dettagliate per il candidato"
        placeholder="Descrivi come avviare il progetto, gli obiettivi dell'esercizio e cosa verificare insieme durante la sessione..."
        rows={5}
        maxLength={4000}
      />

      <InputField
        control={form.control}
        name={`questions.${index}.timeLimit`}
        label="Tempo limite fase Codebase (minuti)"
        placeholder="Lascia vuoto per nessun limite"
        description="Timer indipendente dal limite delle altre domande (10–240 minuti)."
        type="number"
        min={10}
        max={240}
        onChange={handleTimeLimitChange}
      />

      <div className="flex flex-col gap-2">
        <InputWithTagField
          control={form.control}
          name={`questions.${index}.keywords`}
          label="Tag (linguaggi, framework, strumenti)"
          placeholder="Premi invio dopo ogni tag (es. React, TypeScript)"
          description="Utili per filtrare e riutilizzare la codebase dalle domande preferite."
          showClear
        />
        {availableSuggestions.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-muted-foreground text-xs">Suggeriti:</span>
            {availableSuggestions.slice(0, 12).map((skill) => (
              <Badge
                key={skill}
                variant="outline"
                className="hover:bg-accent cursor-pointer gap-1 font-normal text-xs"
                onClick={() => toggleSuggestedTag(skill)}
              >
                <Plus className="size-3" />
                {skill}
              </Badge>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
