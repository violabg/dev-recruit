/**
 * Scheduling form widget: the session of one application phase, with the
 * dashboard's fields (date and time, duration, meeting link, interviewers),
 * prefilled by the assistant. "Pianifica" schedules it (schedule_session,
 * app-only): a call a person makes with a button, checked again by the
 * server. No email is sent.
 */

import {
  SessionWhenFields,
  toDateTimeLocalValue,
  withLocalScheduledAt,
} from "@/components/sessions/session-when-fields";
import { Button } from "@/components/ui/button";
import type { ScheduleFormWidget } from "@/lib/mcp/widgets/types";
import { PHASE_PREPARATION_LINK } from "@/lib/presentation/phase";
import {
  scheduleSessionSchema,
  type ScheduleSessionInput,
} from "@/lib/schemas/session";
import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarPlus, CircleCheck, ExternalLink, Loader2 } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { DoneLine, ErrorLine, WidgetHeader } from "./chrome";
import type { McpAppActions } from "./use-mcp-app";

type Phase =
  | { step: "editing"; error: string | null }
  | { step: "scheduled"; sessionUrl: string | null };

/** Session page of the result, from the structured content */
function sessionUrl(structured: Record<string, unknown> | undefined): string | null {
  const url = structured?.url;
  return typeof url === "string" ? url : null;
}

export function ScheduleFormWidgetView({
  model,
  actions,
}: {
  model: ScheduleFormWidget;
  actions: McpAppActions;
}) {
  const [phase, setPhase] = useState<Phase>({ step: "editing", error: null });
  const form = useForm<ScheduleSessionInput>({
    resolver: withLocalScheduledAt(zodResolver(scheduleSessionSchema)),
    defaultValues: {
      applicationPhaseId: model.phase.applicationPhaseId,
      scheduledAt: model.prefill.scheduledAt
        ? toDateTimeLocalValue(model.prefill.scheduledAt)
        : "",
      durationMinutes: model.prefill.durationMinutes,
      meetingUrl: model.prefill.meetingUrl,
      interviewerIds: model.prefill.interviewerIds,
    },
  });
  const { control, handleSubmit, formState, setValue } = form;
  const title = `${model.phase.name} · ${model.application.candidateName}`;

  async function schedule(values: ScheduleSessionInput) {
    setPhase({ step: "editing", error: null });
    try {
      const outcome = await actions.call(model.tools.schedule, values);
      if (!outcome.ok) {
        setPhase({ step: "editing", error: outcome.text || "Pianificazione non riuscita." });
        return;
      }
      setPhase({ step: "scheduled", sessionUrl: sessionUrl(outcome.structured) });
      actions.tellModel(
        `La persona ha pianificato dal riquadro la sessione ${model.phase.name} di ${model.application.candidateName} (${model.application.positionTitle}). Nessuna email è stata inviata.`,
      );
    } catch {
      setPhase({ step: "editing", error: "Impossibile raggiungere dev-recruit. Riprova." });
    }
  }

  if (phase.step === "scheduled") {
    return (
      <article className="bg-card border rounded-xl overflow-hidden text-card-foreground">
        <WidgetHeader icon={CalendarPlus} section="candidates" eyebrow="Sessione" title={title} />
        <div className="flex flex-col gap-4 p-5">
          <DoneLine icon={CircleCheck} title="Sessione pianificata">
            L&apos;app non invia email: il riepilogo e il file .ics si condividono a mano dalla
            pagina della sessione.
          </DoneLine>
          {phase.sessionUrl && (
            <div className="flex justify-end">
              <Button variant="outline" onClick={() => actions.open(phase.sessionUrl!)}>
                <ExternalLink aria-hidden />
                Apri la sessione
              </Button>
            </div>
          )}
        </div>
      </article>
    );
  }

  if (model.activeSessionUrl) {
    return (
      <article className="bg-card border rounded-xl overflow-hidden text-card-foreground">
        <WidgetHeader icon={CalendarPlus} section="candidates" eyebrow="Sessione" title={title} />
        <div className="flex flex-col gap-4 p-5">
          <p className="text-sm">La fase ha già una sessione attiva.</p>
          <div className="flex justify-end">
            <Button variant="outline" onClick={() => actions.open(model.activeSessionUrl!)}>
              <ExternalLink aria-hidden />
              Apri la sessione
            </Button>
          </div>
        </div>
      </article>
    );
  }

  const saving = formState.isSubmitting;

  return (
    <form
      onSubmit={handleSubmit(schedule)}
      noValidate
      className="bg-card border rounded-xl overflow-hidden text-card-foreground"
    >
      <WidgetHeader
        icon={CalendarPlus}
        section="candidates"
        eyebrow={`Pianifica sessione · ${model.application.positionTitle}`}
        title={title}
      >
        <p className="text-muted-foreground text-sm">
          Controlla data, durata, link e intervistatori proposti dall&apos;assistente.
        </p>
      </WidgetHeader>

      <div className="flex flex-col gap-5 p-5">
        {model.preparationUrl && (
          <p className="bg-warning/10 px-3 py-2 rounded-md text-warning text-sm">
            La fase non è ancora preparata.{" "}
            <button
              type="button"
              className="font-medium underline"
              onClick={() => actions.open(model.preparationUrl!)}
            >
              {PHASE_PREPARATION_LINK.prepare}
            </button>
          </p>
        )}

        <SessionWhenFields
          control={control}
          setValue={setValue}
          errors={formState.errors}
          users={model.interviewerOptions}
          disabled={saving}
        />

        <p className="text-muted-foreground text-sm">
          L&apos;app non invia email: il riepilogo e il file .ics si condividono a mano.
        </p>

        {phase.error && <ErrorLine>{phase.error}</ErrorLine>}
      </div>

      <footer className="flex flex-wrap justify-end gap-2 bg-muted/40 px-5 py-3 border-t">
        <Button type="button" variant="outline" onClick={() => actions.open(model.url)}>
          <ExternalLink aria-hidden />
          Apri nella dashboard
        </Button>
        <Button type="submit" disabled={saving}>
          {saving && <Loader2 aria-hidden className="animate-spin" />}
          {saving ? "Pianificazione…" : "Pianifica"}
        </Button>
      </footer>
    </form>
  );
}
