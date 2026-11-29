/**
 * Exercise form widget: the dashboard's generation parameters, without the
 * model choice. "Genera con l'assistente" sends them to the assistant,
 * which writes the questions and shows the preview (save_exercise_draft); the
 * exercise is saved from the preview, by a person.
 */

import { ExerciseGenerationFields } from "@/components/exercises/exercise-generation-fields";
import { Button } from "@/components/ui/button";
import { chosenQuestionTypes, exerciseRequest } from "@/lib/mcp/widgets/exercise-request";
import type { ExerciseFormWidget } from "@/lib/mcp/widgets/types";
import { exerciseGenerationFormSchema, type ExerciseGenerationFormData } from "@/lib/schemas/exercise";
import { zodResolver } from "@hookform/resolvers/zod";
import { ExternalLink, ListChecks, MessageSquareText, Sparkles } from "lucide-react";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { DoneLine, ErrorLine, WidgetHeader } from "./chrome";
import type { McpAppActions } from "./use-mcp-app";

export function ExerciseFormWidgetView({
  model,
  actions,
}: {
  model: ExerciseFormWidget;
  actions: McpAppActions;
}) {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const form = useForm<ExerciseGenerationFormData>({
    resolver: zodResolver(exerciseGenerationFormSchema),
    defaultValues: model.prefill,
  });
  const { control, handleSubmit } = form;
  const exerciseTitle = useWatch({ control, name: "exerciseTitle" });

  function generate(values: ExerciseGenerationFormData) {
    const request = { ...model.prefill, ...values, instructions: values.instructions ?? "" };
    if (chosenQuestionTypes(request).length === 0) {
      setError("Scegli almeno un tipo di domanda.");
      return;
    }
    setError(null);
    actions.ask(exerciseRequest(model.position, model.phase, request, model.previewTool));
    setSent(true);
  }

  const header = (
    <WidgetHeader
      icon={ListChecks}
      section="exercises"
      eyebrow={`Nuovo esercizio · ${model.position.title} · ${model.phase.name}`}
      title={exerciseTitle?.trim() || "Nuovo esercizio"}
    >
      {!sent && (
        <p className="text-muted-foreground text-sm">
          Scegli i parametri: le domande le scrive l&apos;assistente e le vedi in anteprima
          prima di salvare.
        </p>
      )}
    </WidgetHeader>
  );

  if (sent) {
    return (
      <article className="bg-card border rounded-xl overflow-hidden text-card-foreground">
        {header}
        <div className="flex flex-col gap-4 p-5">
          <DoneLine icon={MessageSquareText} title="Richiesta inviata all'assistente">
            L&apos;assistente scrive le domande e mostra l&apos;anteprima dell&apos;esercizio qui sotto: lo
            salvi dal riquadro dell&apos;anteprima. Nessun candidato viene invitato.
          </DoneLine>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => setSent(false)}>
              Modifica i parametri
            </Button>
            <Button variant="outline" onClick={() => actions.open(model.url)}>
              <ExternalLink aria-hidden />
              Apri in dev-recruit
            </Button>
          </div>
        </div>
      </article>
    );
  }

  return (
    <form
      onSubmit={handleSubmit(generate)}
      noValidate
      className="bg-card border rounded-xl overflow-hidden text-card-foreground"
    >
      {header}

      <div className="flex flex-col gap-6 p-5">
        <ExerciseGenerationFields control={control} />
        {error && <ErrorLine>{error}</ErrorLine>}
      </div>

      <footer className="flex flex-wrap justify-end gap-2 bg-muted/40 px-5 py-3 border-t">
        <Button type="button" variant="outline" onClick={() => actions.open(model.url)}>
          <ExternalLink aria-hidden />
          Apri nella dashboard
        </Button>
        <Button type="submit">
          <Sparkles aria-hidden />
          Genera con l&apos;assistente
        </Button>
      </footer>
    </form>
  );
}
