"use client";
import { useAction } from "@/hooks/use-action";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { BaseController } from "@/components/ui/rhf-inputs/base-controller";
import { InputWithTagField } from "@/components/ui/rhf-inputs/input-with-tag-field";
import { SelectField } from "@/components/ui/rhf-inputs/select-field";
import { SelectItem } from "@/components/ui/select";
import { createPositionAction, updatePositionAction } from "@/lib/actions/positions";
import type { PathTemplateRow } from "@/lib/data/path-templates";
import type { UserOption } from "@/lib/data/users";
import { Position } from "@/lib/prisma/client";
import {
  positionCreateSchema,
  positionEditSchema,
  type PositionDescriptionInput,
} from "@/lib/schemas";
import { errorMessage } from "@/lib/utils/action-result";
import { zodResolver } from "@hookform/resolvers/zod";
import { Brain, Briefcase, ChevronDown, Loader2, Sparkles } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import {
  useForm,
  useWatch,
  type Resolver,
} from "react-hook-form";
import { toast } from "@/components/ui/toast";
import { ENGAGEMENT_TYPE_OPTIONS } from "@/lib/presentation/position-status";
import {
  PositionContractField,
  PositionDescriptionField,
  PositionTitleField,
  type PositionFormValues,
} from "./position-fields";
import type { PositionFieldOptions } from "@/lib/data/reference-data";

/** Pick-list values (skills, levels, contracts) are edited in the library */
function ReferenceDataLink() {
  return (
    <Link
      href="/dashboard/settings/reference-data"
      className={buttonVariants({
        variant: "link",
        size: "sm",
        className: "self-start px-0",
      })}
    >
      Gestisci dati di riferimento
    </Link>
  );
}


/** Sentinel value when the user chooses to build phases from scratch */
const NO_PATH_TEMPLATE = "__none__";

type PositionFormProps = {
  position?: Position;
  onCancel?: () => void;
  pathTemplates?: PathTemplateRow[];
  users?: UserOption[];
  currentUserId?: string;
  hasApplications?: boolean;
} & Partial<PositionFieldOptions>;

/** The model proposed for an engagement type (D3), or the first one */
function proposedTemplateId(
  pathTemplates: PathTemplateRow[],
  engagementType: PositionFormValues["engagementType"],
): string {
  const name =
    engagementType === "external" ? "Consulente esterno" : "Standard dev";
  return (
    pathTemplates.find((template) => template.name === name)?.id ??
    pathTemplates[0]?.id ??
    ""
  );
}

/** Italian message the route sent for a failed request, when it sent one. */
async function generationError(response: Response): Promise<string> {
  try {
    const data = await response.json();
    if (typeof data?.error === "string" && data.error) return data.error;
  } catch {
    // Body is not JSON: fall through to the status
  }
  return `La generazione non è riuscita (errore ${response.status}).`;
}

export function PositionForm({
  position,
  onCancel,
  pathTemplates = [],
  users = [],
  currentUserId = "",
  hasApplications = false,
  experienceLevels = [],
  contractTypes = [],
}: PositionFormProps) {
  const router = useRouter();
  const { run, isPending } = useAction();
  const [isGeneratingDescription, startDescriptionGeneration] = useTransition();
  const [pendingTransfer, setPendingTransfer] =
    useState<PositionFormValues | null>(null);
  const [extrasOpen, setExtrasOpen] = useState(false);

  const isEditing = !!position;

  const pathname = usePathname();

  const defaultValues = useMemo<PositionFormValues>(
    () =>
      isEditing
        ? {
            title: position.title,
            description: position.description || "",
            ownerId: position.ownerId,
            engagementType: position.engagementType,
            experienceLevel: position.experienceLevel,
            skills: position.skills || [],
            softSkills: position.softSkills || [],
            contractType: position.contractType || "",
          }
        : {
            title: "",
            description: "",
            engagementType: "internal",
            pathTemplateId: proposedTemplateId(pathTemplates, "internal"),
            // The viewer only when eligible: interviewers are not in users
            ownerId: users.some((user) => user.id === currentUserId)
              ? currentUserId
              : (users[0]?.id ?? ""),
            experienceLevel: "",
            skills: [],
            softSkills: [],
            contractType: "",
          },
    [isEditing, position, pathTemplates, currentUserId, users],
  );

  const form = useForm<PositionFormValues>({
    resolver: (isEditing
      ? zodResolver(positionEditSchema)
      : zodResolver(positionCreateSchema)) as unknown as Resolver<PositionFormValues>,
    defaultValues,
  });

  const { control, handleSubmit, getValues, setValue } = form;

  useEffect(() => {
    form.reset(defaultValues);
  }, [defaultValues, form, pathname]);

  const engagementType = useWatch({ control, name: "engagementType" });
  const selectedTemplateId = useWatch({ control, name: "pathTemplateId" });
  const watchedExperienceLevel = useWatch({ control, name: "experienceLevel" });
  const watchedContractType = useWatch({ control, name: "contractType" });
  const watchedSkills = useWatch({ control, name: "skills" });
  const watchedSoftSkills = useWatch({ control, name: "softSkills" });
  const filledExtrasCount =
    (watchedExperienceLevel?.trim() ? 1 : 0) +
    (watchedContractType?.trim() ? 1 : 0) +
    ((watchedSkills?.length ?? 0) > 0 ? 1 : 0) +
    ((watchedSoftSkills?.length ?? 0) > 0 ? 1 : 0);
  const selectedTemplate = pathTemplates.find(
    (template) => template.id === selectedTemplateId,
  );

  // The creation form proposes the model of the chosen engagement type, unless
  // the person explicitly opted out to build a custom path from scratch.
  useEffect(() => {
    if (isEditing) return;
    if (getValues("pathTemplateId") === NO_PATH_TEMPLATE) return;
    setValue(
      "pathTemplateId",
      proposedTemplateId(pathTemplates, engagementType ?? "internal") ||
        NO_PATH_TEMPLATE,
    );
  }, [engagementType, getValues, isEditing, pathTemplates, setValue]);

  function submitPosition(values: PositionFormValues) {
    const chosenTemplateId =
      values.pathTemplateId && values.pathTemplateId !== NO_PATH_TEMPLATE
        ? values.pathTemplateId
        : undefined;
    // On success the action redirects and returns nothing
    run(
      () =>
        isEditing
          ? updatePositionAction(position.id, values)
          : createPositionAction({
              title: values.title,
              description: values.description,
              engagementType: values.engagementType ?? "internal",
              pathTemplateId: chosenTemplateId,
              ownerId: values.ownerId,
              experienceLevel: values.experienceLevel,
              contractType: values.contractType,
              skills: values.skills,
              softSkills: values.softSkills,
            }),
      { errorTitle: "Impossibile salvare la posizione" },
    );
  }

  function onSubmit(values: PositionFormValues) {
    if (isEditing && values.ownerId && values.ownerId !== position.ownerId) {
      setPendingTransfer(values);
      return;
    }
    submitPosition(values);
  }

  const currentOwnerName =
    users.find((user) => user.id === position?.ownerId)?.name ??
    "il responsabile attuale";
  const nextOwnerName =
    users.find((user) => user.id === pendingTransfer?.ownerId)?.name ??
    "il nuovo responsabile";

  const handleCancel = () => {
    if (onCancel) {
      onCancel();
    } else {
      router.back();
    }
  };

  async function handleGenerateDescription() {
    // No field is required: the description can be written (or improved)
    // before the position is complete, from whatever detail is on the form.
    const title = getValues("title").trim();
    const experienceLevel = getValues("experienceLevel");
    const skills = getValues("skills");
    const description = getValues("description")?.trim() ?? "";

    startDescriptionGeneration(async () => {
      try {
        const descriptionPayload: PositionDescriptionInput = {
          title,
          experienceLevel,
          skills,
          softSkills: getValues("softSkills"),
          contractType: getValues("contractType"),
          currentDescription: description,
        };

        const response = await fetch("/api/positions/generate-description", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(descriptionPayload),
        });

        if (!response.ok) {
          throw new Error(await generationError(response));
        }

        if (!response.body) {
          throw new Error("La risposta del servizio AI è vuota.");
        }

        // The current text is replaced only once the stream is available: a
        // failed request keeps what the user had written.
        setValue("description", "");

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let accumulatedText = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value, { stream: true });
          accumulatedText += chunk;
          setValue("description", accumulatedText);
        }

        toast.success("Descrizione generata con successo");
      } catch (error) {
        toast.error("Impossibile generare la descrizione", {
          description: errorMessage(error),
        });
      }
    });
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="flex flex-col gap-6"
      noValidate
    >
      <div className="gap-6 grid grid-cols-1 @5xl/page:grid-cols-12">
        {/* Left Column: Core Info & Description */}
        <div className="flex flex-col gap-6 @5xl/page:col-span-8">
          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-2 text-lg">
                <Briefcase className="size-5 text-primary" />
                Dettagli posizione
              </CardTitle>
            </CardHeader>
            <CardContent className="gap-6 grid grid-cols-1 @3xl/page:grid-cols-2">
              <div className="@3xl/page:col-span-2">
                <PositionTitleField control={control} />
              </div>

              {!isEditing && (
                <div className="@3xl/page:col-span-2">
                  <BaseController<PositionFormValues>
                    control={control}
                    name="engagementType"
                    label="Tipo di ingaggio"
                    required
                  >
                    {({ field }) => (
                      <RadioGroup
                        value={(field.value as string | undefined) ?? ""}
                        onValueChange={field.onChange}
                        className="flex flex-col gap-3 @3xl/page:flex-row"
                      >
                        {ENGAGEMENT_TYPE_OPTIONS.map((option) => (
                          <div
                            key={option.value}
                            className="flex items-center gap-2 p-3 border rounded-md"
                          >
                            <RadioGroupItem
                              value={option.value}
                              id={`engagement-${option.value}`}
                            />
                            <Label htmlFor={`engagement-${option.value}`}>
                              {option.label}
                            </Label>
                          </div>
                        ))}
                      </RadioGroup>
                    )}
                  </BaseController>
                </div>
              )}

              {isEditing ? (
                <>
                  {!hasApplications && (
                    <div className="@3xl/page:col-span-2">
                      <BaseController<PositionFormValues>
                        control={control}
                        name="engagementType"
                        label="Tipo di ingaggio"
                      >
                        {({ field }) => (
                          <RadioGroup
                            value={(field.value as string | undefined) ?? ""}
                            onValueChange={field.onChange}
                            className="flex flex-col gap-3 @3xl/page:flex-row"
                          >
                            {ENGAGEMENT_TYPE_OPTIONS.map((option) => (
                              <div
                                key={option.value}
                                className="flex items-center gap-2 p-3 border rounded-md"
                              >
                                <RadioGroupItem
                                  value={option.value}
                                  id={`edit-engagement-${option.value}`}
                                />
                                <Label
                                  htmlFor={`edit-engagement-${option.value}`}
                                >
                                  {option.label}
                                </Label>
                              </div>
                            ))}
                          </RadioGroup>
                        )}
                      </BaseController>
                    </div>
                  )}

                  <SelectField<PositionFormValues>
                    control={control}
                    name="ownerId"
                    label="Responsabile"
                    required
                    placeholder="Scegli un responsabile"
                    triggerProps={{ className: "w-full" }}
                  >
                    {users.map((user) => (
                      <SelectItem key={user.id} value={user.id}>
                        {user.name}
                      </SelectItem>
                    ))}
                  </SelectField>

                  <SelectField<PositionFormValues>
                    control={control}
                    name="experienceLevel"
                    label="Livello di esperienza"
                    description="Indica il livello di esperienza richiesto"
                    placeholder="Seleziona un livello"
                    triggerProps={{ className: "w-full" }}
                  >
                    {experienceLevels.map((level) => (
                      <SelectItem key={level} value={level}>
                        {level}
                      </SelectItem>
                    ))}
                  </SelectField>

                  <PositionContractField
                    control={control}
                    contractTypes={contractTypes}
                  />
                  <ReferenceDataLink />
                </>
              ) : (
                <>
                  <div className="flex flex-col gap-1.5">
                    <SelectField<PositionFormValues>
                      control={control}
                      name="pathTemplateId"
                      label="Modello di percorso"
                      placeholder="Scegli un modello o crea da zero"
                      triggerProps={{ className: "w-full" }}
                    >
                      <SelectItem value={NO_PATH_TEMPLATE}>
                        Nessun modello (definisci le fasi da zero)
                      </SelectItem>
                      {pathTemplates.map((template) => (
                        <SelectItem key={template.id} value={template.id}>
                          {template.name}
                        </SelectItem>
                      ))}
                    </SelectField>
                    <p className="text-muted-foreground text-xs leading-snug">
                      {selectedTemplate && selectedTemplate.phases.length > 0 ? (
                        <>
                          Fasi proposte:{" "}
                          {selectedTemplate.phases
                            .map((phase) => phase.name)
                            .join(" → ")}{" "}
                          (modificabili dopo nel Percorso).
                        </>
                      ) : (
                        "Nessuna fase preimpostata: le aggiungerai tu nel tab Percorso prima di pubblicare."
                      )}
                    </p>
                  </div>

                  <SelectField<PositionFormValues>
                    control={control}
                    name="ownerId"
                    label="Responsabile"
                    required
                    placeholder="Scegli un responsabile"
                    triggerProps={{ className: "w-full" }}
                  >
                    {users.map((user) => (
                      <SelectItem key={user.id} value={user.id}>
                        {user.name}
                      </SelectItem>
                    ))}
                  </SelectField>
                </>
              )}
            </CardContent>
          </Card>

          {!isEditing && (
            <Collapsible open={extrasOpen} onOpenChange={setExtrasOpen}>
              <Card>
                <CardHeader className="py-3.5">
                  <CollapsibleTrigger
                    type="button"
                    data-demo-target="position-extras-trigger"
                    className="flex w-full items-center justify-between gap-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md"
                  >
                    <div className="min-w-0">
                      <CardTitle className="flex items-center gap-2 text-base">
                        <Brain className="size-4 text-primary shrink-0" />
                        <span>Dettagli aggiuntivi (facoltativi)</span>
                        {filledExtrasCount > 0 && (
                          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary-ink">
                            {filledExtrasCount} compilati
                          </span>
                        )}
                      </CardTitle>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Livello di esperienza, contratto, tech stack e soft
                        skills — usati anche per la generazione AI della
                        descrizione.
                      </p>
                    </div>
                    <ChevronDown
                      className={`size-4 shrink-0 text-muted-foreground transition-transform ${
                        extrasOpen ? "rotate-180" : ""
                      }`}
                    />
                  </CollapsibleTrigger>
                </CardHeader>
                <CollapsibleContent>
                  <CardContent className="grid grid-cols-1 gap-6 border-t pt-5 @3xl/page:grid-cols-2">
                    <SelectField<PositionFormValues>
                      control={control}
                      name="experienceLevel"
                      label="Livello di esperienza"
                      description="Indica il livello di esperienza richiesto"
                      placeholder="Seleziona un livello"
                      triggerProps={{ className: "w-full" }}
                    >
                      {experienceLevels.map((level) => (
                        <SelectItem key={level} value={level}>
                          {level}
                        </SelectItem>
                      ))}
                    </SelectField>

                    <PositionContractField
                      control={control}
                      contractTypes={contractTypes}
                    />

                    <InputWithTagField<PositionFormValues>
                      control={control}
                      name="skills"
                      label="Tech Stack"
                      description="Competenze tecniche richieste"
                      placeholder="Aggiungi una competenza..."
                      showClear
                    />

                    <InputWithTagField<PositionFormValues>
                      control={control}
                      name="softSkills"
                      label="Soft Skills"
                      description="Competenze trasversali"
                      placeholder="Aggiungi una soft skill..."
                      showClear
                    />

                    <div className="@3xl/page:col-span-2">
                      <ReferenceDataLink />
                    </div>
                  </CardContent>
                </CollapsibleContent>
              </Card>
            </Collapsible>
          )}

          <Card className="relative overflow-hidden">
            <div className="top-0 right-0 absolute opacity-10 p-4">
              <Sparkles className="size-24 text-primary" />
            </div>
            <CardHeader className="z-10 relative pb-0">
              <CardTitle className="flex items-center gap-2 text-primary text-lg">
                <Sparkles className="size-5" />
                Descrizione AI
              </CardTitle>
            </CardHeader>
            <CardContent className="z-10 relative flex flex-col gap-4 pt-4">
              <PositionDescriptionField
                control={control}
                className="min-h-48"
                disabled={isGeneratingDescription || isPending}
              />
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleGenerateDescription}
                  disabled={isGeneratingDescription || isPending}
                >
                  {isGeneratingDescription ? (
                    <>
                      <Loader2 className="mr-2 size-4 animate-spin" />
                      Generazione in corso...
                    </>
                  ) : (
                    <>
                      <Sparkles className="mr-2 size-4" />
                      Genera con AI
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Skills & Actions */}
        <div className="flex flex-col gap-6 @5xl/page:col-span-4">
          {isEditing && (
            <Card className="top-6 sticky">
              <CardHeader className="pb-4">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Brain className="size-5 text-primary" />
                  Competenze
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-6">
                <InputWithTagField<PositionFormValues>
                  control={control}
                  name="skills"
                  label="Tech Stack"
                  description="Competenze tecniche richieste"
                  placeholder="Aggiungi una competenza..."
                  showClear
                />
                <InputWithTagField<PositionFormValues>
                  control={control}
                  name="softSkills"
                  label="Soft Skills"
                  description="Competenze trasversali"
                  placeholder="Aggiungi una soft skill..."
                  showClear
                />
                <ReferenceDataLink />
              </CardContent>
            </Card>
          )}

          <Card className="top-6 sticky">
            <CardContent className="flex flex-col gap-3 pt-6">
              {!isEditing && (
                <p className="text-muted-foreground text-sm leading-snug">
                  La posizione nasce in <strong>Bozza</strong>: subito dopo
                  potrai personalizzare e preparare le fasi nel Percorso, poi
                  pubblicarla per aprire le candidature.
                </p>
              )}
              <Button type="submit" disabled={isPending} className="w-full">
                {isPending ? (
                  <>
                    <Loader2 className="mr-2 size-4 animate-spin" />
                    {isEditing ? "Salvataggio..." : "Creazione..."}
                  </>
                ) : isEditing ? (
                  "Aggiorna posizione"
                ) : (
                  "Crea posizione"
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
            </CardContent>
          </Card>
        </div>
      </div>
      <Dialog
        open={pendingTransfer !== null}
        onOpenChange={(open) => {
          if (!open) setPendingTransfer(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Trasferire la posizione?</DialogTitle>
            <DialogDescription>
              Il responsabile passerà da {currentOwnerName} a {nextOwnerName}.
              Il trasferimento viene registrato nello storico della posizione.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setPendingTransfer(null)}
              disabled={isPending}
            >
              Annulla
            </Button>
            <Button
              type="button"
              disabled={isPending}
              onClick={() => {
                if (!pendingTransfer) return;
                const values = pendingTransfer;
                setPendingTransfer(null);
                submitPosition(values);
              }}
            >
              {isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
              Conferma trasferimento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </form>
  );
}
