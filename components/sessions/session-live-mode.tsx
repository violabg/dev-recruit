"use client";

import { ExerciseEvaluation } from "./exercise-evaluation";
import { ActionBar, WorkSection } from "@/components/work-section";
import { routes } from "@/lib/routes";
import { useAction } from "@/hooks/use-action";
import { CompleteSessionButton } from "@/components/sessions/complete-session-button";
import { NoteActions } from "@/components/notes/note-actions";
import { LegalReminder } from "@/components/sessions/legal-reminder";
import {
  EXERCISE_OUTCOME_LABEL,
  SESSION_ITEM_GROUPS,
  groupSessionItems,
  phaseQuestionsLabel,
  sessionQuestionsLabel,
  type SessionItemKind,
  type SessionItemSource,
} from "@/lib/presentation/session";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import {
  openSessionExerciseAction,
  startSessionAction,
} from "@/lib/actions/sessions";
import { saveSessionFeedbackDraftAction } from "@/lib/actions/session-feedback";
import { addLiveSessionQuestionAction } from "@/lib/actions/sessions";
import type { SessionLiveView } from "@/lib/data/sessions";
import { useFeedbackAutosave } from "@/hooks/use-feedback-autosave";
import { Copy, Loader2, Play, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "@/components/ui/toast";

type DraftItem = {
  id: string;
  text: string;
  checked: boolean;
  note: string | null;
  source: SessionItemSource;
  kind: SessionItemKind;
};

type DraftItemChange = Partial<Pick<DraftItem, "checked" | "note">>;

/** One item of the start snapshot: checkbox, note and dictation. */
function ItemRow({
  item,
  editable,
  onChange,
}: {
  item: DraftItem;
  editable: boolean;
  onChange: (change: DraftItemChange) => void;
}) {
  return (
    <li className="flex flex-col gap-2 rounded-lg border p-3">
      <label className="flex items-start gap-2 text-sm">
        <Checkbox
          aria-label={item.text}
          checked={item.checked}
          disabled={!editable}
          onCheckedChange={(checked) => onChange({ checked: checked === true })}
        />
        <span>{item.text}</span>
      </label>
      <Textarea
        aria-label={`Nota: ${item.text}`}
        className="min-h-16"
        placeholder="Note"
        value={item.note ?? ""}
        disabled={!editable}
        onChange={(event) => onChange({ note: event.target.value })}
      />
      {editable && (
        <NoteActions
          value={item.note ?? ""}
          onChange={(note) => onChange({ note })}
        />
      )}
    </li>
  );
}

/** Live session: own draft, exercise link and the candidate's answers. */
export function SessionLiveMode({
  session,
  isInterviewer,
}: {
  session: SessionLiveView;
  isInterviewer: boolean;
}) {
  const router = useRouter();
  const { run, isPending } = useAction();
  const [items, setItems] = useState<DraftItem[]>(
    session.myFeedback?.items.map((item) => ({
      id: item.id,
      text: item.text,
      checked: item.checked,
      note: item.note,
      source: item.source,
      kind: item.kind,
    })) ?? [],
  );
  // A question a panel member adds arrives with the refresh: append it, keep the local edits
  const serverItems = session.myFeedback?.items ?? [];
  const [knownIds, setKnownIds] = useState(() => serverItems.map((item) => item.id).join());
  const serverIds = serverItems.map((item) => item.id).join();
  if (serverIds !== knownIds) {
    setKnownIds(serverIds);
    setItems((current) => [
      ...current,
      ...serverItems
        .filter((item) => !current.some((row) => row.id === item.id))
        .map((item) => ({
          id: item.id,
          text: item.text,
          checked: item.checked,
          note: item.note,
          source: item.source,
          kind: item.kind,
        })),
    ]);
  }
  const [scoresDirty, setScoresDirty] = useState(false);
  const [notes, setNotes] = useState(session.myFeedback?.notes ?? "");
  const [exerciseUrl, setExerciseUrl] = useState<string | null>(null);
  const activeExercisePath =
    exerciseUrl ??
    (session.exerciseAttempt?.token
      ? `/recruiting/${session.exerciseAttempt.token}`
      : null);

  const editable =
    isInterviewer &&
    session.myFeedback !== null &&
    session.myFeedback.status === "draft";

  const { status, schedule, flush } = useFeedbackAutosave<{
    items: DraftItem[];
    notes: string;
  }>(async (value) => {
    const result = await saveSessionFeedbackDraftAction({
      sessionId: session.id,
      items: value.items.map((item) => ({
        id: item.id,
        checked: item.checked,
        note: item.note ?? undefined,
      })),
      notes: value.notes,
    });
    if (!result.success) throw new Error(result.error);
  });

  const persist = (nextItems: DraftItem[], nextNotes: string) => {
    setItems(nextItems);
    setNotes(nextNotes);
    schedule({ items: nextItems, notes: nextNotes });
  };

  const updateItem = (id: string, change: DraftItemChange) => {
    persist(
      items.map((row) => (row.id === id ? { ...row, ...change } : row)),
      notes,
    );
  };

  const groups = groupSessionItems(items);
  const renderRows = (rows: DraftItem[]) => (
    <ul className="flex flex-col gap-2">
      {rows.map((item) => (
        <ItemRow
          key={item.id}
          item={item}
          editable={editable}
          onChange={(change) => updateItem(item.id, change)}
        />
      ))}
    </ul>
  );

  const start = () => {
    run(() => startSessionAction({ sessionId: session.id }), {
      onSuccess: () => router.refresh(),
    });
  };

  const openExercise = () => {
    run(() => openSessionExerciseAction({ sessionId: session.id }), {
      success: "Link dell'esercizio pronto",
      onSuccess: ({ url }) => setExerciseUrl(url),
    });
  };

  if (isInterviewer && !session.myFeedback) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">
          La sessione non è ancora iniziata.
        </p>
        {session.status === "scheduled" && (
          <Button type="button" onClick={start} disabled={isPending}>
            {isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Play className="size-4" />
            )}
            Inizia la sessione
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <LegalReminder />

      {session.exercise && session.status === "in_progress" && (
        <div className="flex flex-col gap-3 rounded-xl border border-s-4 border-s-section-exercises bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <span className="font-display text-base font-semibold text-heading">
                Esercizio della fase: {session.exercise.title}
              </span>
              <span className="text-muted-foreground text-xs">
                Genera un link temporaneo valido solo per questa sessione, da
                incollare nella chat della call con il candidato.
              </span>
            </div>
            {!activeExercisePath && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={openExercise}
                disabled={isPending}
              >
                Apri esercizio
              </Button>
            )}
          </div>
          {activeExercisePath && (
            <div className="flex flex-wrap items-center gap-2 break-all rounded-md bg-muted px-3 py-2 text-sm">
              <span
                data-agent-hidden=""
                className="min-w-0 flex-1 truncate font-mono text-xs"
              >
                {activeExercisePath}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={async () => {
                  const fullUrl = activeExercisePath.startsWith("http")
                    ? activeExercisePath
                    : `${window.location.origin}${activeExercisePath}`;
                  try {
                    await navigator.clipboard.writeText(fullUrl);
                    toast.success("Link copiato");
                  } catch {
                    toast.error("Impossibile copiare il link negli appunti");
                  }
                }}
              >
                <Copy className="size-4" />
                Copia il link da incollare nella chat
              </Button>
            </div>
          )}
        </div>
      )}

      {groups.checklist.length > 0 && (
        <WorkSection title={SESSION_ITEM_GROUPS.checklist}>
          {renderRows(groups.checklist)}
        </WorkSection>
      )}

      {(groups.phaseQuestions.length > 0 ||
        groups.sessionQuestions.length > 0) && (
        <WorkSection title={SESSION_ITEM_GROUPS.questions}>
          {groups.phaseQuestions.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="font-display text-base font-semibold text-heading">
                {phaseQuestionsLabel(session.phase.name)}
              </h3>
              {renderRows(groups.phaseQuestions)}
            </div>
          )}
          {groups.sessionQuestions.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="font-display text-base font-semibold text-heading">
                {sessionQuestionsLabel(session.candidate.firstName)}
              </h3>
              {renderRows(groups.sessionQuestions)}
            </div>
          )}
        </WorkSection>
      )}

      {editable && session.status === "in_progress" && (
        <LiveQuestionForm
          sessionId={session.id}
          onAdded={async () => {
            await flush();
            router.refresh();
          }}
        />
      )}

      {(isInterviewer || notes.trim().length > 0) && (
        <WorkSection title="Note libere">
          <Textarea
            aria-label="Note libere"
            className="min-h-24"
            value={notes}
            disabled={!editable}
            onChange={(event) => persist(items, event.target.value)}
          />
          {editable && (
            <NoteActions
              value={notes}
              onChange={(text) => persist(items, text)}
            />
          )}
        </WorkSection>
      )}

      {session.myFeedback?.status === "submitted" && (
        <p className="text-sm text-success">Riscontri inviati.</p>
      )}

      {session.exerciseAttempt && (
        <ExerciseEvaluation
          key={session.exerciseAttempt.id}
          sessionId={session.id}
          attempt={session.exerciseAttempt}
          ownScores={session.myFeedback?.exerciseScores ?? null}
          onDirtyChange={setScoresDirty}
          editable={editable}
        />
      )}

      {session.otherFeedbacks.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-display font-semibold text-heading">
            Riscontri degli altri intervistatori
          </h2>
          <ul className="flex flex-col gap-2">
            {session.otherFeedbacks.map((feedback, index) => (
              <li key={index} className="rounded-lg border p-3 text-sm">
                <p className="font-medium">{feedback.interviewerName}</p>
                {feedback.exerciseOutcome && (
                  <p>
                    Esito dell&apos;esercizio:{" "}
                    {EXERCISE_OUTCOME_LABEL[feedback.exerciseOutcome]}
                  </p>
                )}
                {feedback.notes && (
                  <p className="whitespace-pre-wrap">{feedback.notes}</p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {!isInterviewer && (
        <p className="text-sm text-muted-foreground">
          Stai vedendo la sessione in sola lettura.
        </p>
      )}

      <ActionBar
        hint={
          editable && (
            <div className="flex flex-col gap-1">
              <strong className="text-heading">
                Salvataggio automatico delle note
              </strong>
              {scoresDirty && !session.exerciseAttempt?.evaluation && (
                <strong className="text-warning">
                  Punti non salvati · Completa la valutazione prima di uscire
                </strong>
              )}
              <span role="status">
                {status === "saving"
                  ? "Salvataggio..."
                  : status === "error"
                    ? "Errore di salvataggio"
                    : "Salvato"}
                {status === "error" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void flush()}
                  >
                    Riprova
                  </Button>
                )}
              </span>
            </div>
          )
        }
      >
        {isInterviewer && session.status === "in_progress" && (
          <CompleteSessionButton
            sessionId={session.id}
            variant="default"
            beforeComplete={flush}
            onSuccess={() => router.push(routes.sessionFeedback(session.id))}
          />
        )}
        <Button
          type="button"
          variant={
            session.status === "completed" && editable ? "default" : "outline"
          }
          onClick={async () => {
            if (await flush()) router.push(routes.sessionFeedback(session.id));
          }}
        >
          Vai ai riscontri
        </Button>
      </ActionBar>
    </div>
  );
}

/** A question asked during the session: shared with the whole panel, prepared questions untouched */
function LiveQuestionForm({
  sessionId,
  onAdded,
}: {
  sessionId: string;
  onAdded: () => Promise<void>;
}) {
  const { run, isPending } = useAction();
  const [text, setText] = useState("");
  const add = () =>
    run(() => addLiveSessionQuestionAction({ sessionId, text }), {
      success: "Domanda aggiunta per tutto il panel",
      onSuccess: async () => {
        setText("");
        await onAdded();
      },
    });
  return (
    <WorkSection
      title="Domanda in più"
      description="Visibile a tutto il panel e nei riscontri di ognuno. Le domande preparate non cambiano."
    >
      <div className="flex flex-col gap-2 @2xl/page:flex-row @2xl/page:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <Textarea
            value={text}
            maxLength={500}
            aria-label="Nuova domanda"
            placeholder="Scrivi la domanda che stai facendo"
            onChange={(event) => setText(event.target.value)}
          />
          <NoteActions value={text} onChange={setText} disabled={isPending} />
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={isPending || !text.trim()}
          onClick={add}
        >
          <Plus className="size-4" />
          Aggiungi
        </Button>
      </div>
    </WorkSection>
  );
}
