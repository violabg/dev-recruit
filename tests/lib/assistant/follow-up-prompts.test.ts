import {
  buildFollowUpPrompts,
  EMPTY_PAGE_CONTROLS,
  getVerifiedQuickPrompts,
  readPageControls,
  type PageControlsSnapshot,
} from "@/lib/assistant/follow-up-prompts";
import type { AssistantUIMessage } from "@/lib/assistant/message-metadata";
import { describe, expect, it } from "vitest";

function userMessage(text: string, id = "u1"): AssistantUIMessage {
  return {
    id,
    role: "user",
    parts: [{ type: "text", text }],
  };
}

function assistantMessage(
  parts: AssistantUIMessage["parts"],
  id = "a1",
): AssistantUIMessage {
  return {
    id,
    role: "assistant",
    parts,
  };
}

function toolPart(
  name: string,
  output: unknown,
  state = "output-available",
): AssistantUIMessage["parts"][number] {
  return {
    type: `tool-${name}`,
    toolCallId: `call-${name}`,
    state,
    input: {},
    output,
  } as unknown as AssistantUIMessage["parts"][number];
}

describe("getVerifiedQuickPrompts", () => {
  it("hides 'Vai a creare una nuova posizione' on /dashboard when the button is absent (interviewer)", () => {
    const interviewerControls: PageControlsSnapshot = {
      buttons: ["Aggiorna"],
      tabs: [],
      links: [{ label: "Agenda", href: "/dashboard/agenda" }],
      hasFormFields: false,
    };

    const prompts = getVerifiedQuickPrompts("/dashboard", interviewerControls);
    expect(prompts).not.toContain("Vai a creare una nuova posizione");
    expect(prompts).toContain(
      "Quali colloqui ho in programma questa settimana?",
    );
  });

  it("includes 'Vai a creare una nuova posizione' on /dashboard when Nuova posizione exists", () => {
    const ownerControls: PageControlsSnapshot = {
      buttons: [],
      tabs: [],
      links: [{ label: "Nuova posizione", href: "/dashboard/positions/new" }],
      hasFormFields: false,
    };

    const prompts = getVerifiedQuickPrompts("/dashboard", ownerControls);
    expect(prompts).toContain("Vai a creare una nuova posizione");
  });

  it("gates position detail actions strictly on mounted controls and active tab", () => {
    const openPositionOnPercorso: PageControlsSnapshot = {
      buttons: ["Chiudi"],
      tabs: ["Dettaglio", "Percorso", "Candidature"],
      activeTab: "Percorso",
      links: [{ label: "Modifica", href: "/dashboard/positions/p1/edit" }],
      hasFormFields: false,
    };

    const prompts = getVerifiedQuickPrompts(
      "/dashboard/positions/p1",
      openPositionOnPercorso,
    );
    expect(prompts).not.toContain("Pubblica la posizione");
    expect(prompts).not.toContain("Apri il tab Percorso");
    expect(prompts).toContain("Apri il tab Candidature");
    expect(prompts).toContain("Apri la modifica della posizione");

    const draftPositionOnDettaglio: PageControlsSnapshot = {
      buttons: ["Pubblica"],
      tabs: ["Dettaglio", "Percorso", "Candidature"],
      activeTab: "Dettaglio",
      links: [],
      hasFormFields: false,
    };
    const draftPrompts = getVerifiedQuickPrompts(
      "/dashboard/positions/p1",
      draftPositionOnDettaglio,
    );
    expect(draftPrompts).toContain("Apri il tab Percorso");
    expect(draftPrompts).toContain("Pubblica la posizione");
  });

  it("gates session actions strictly on scheduled vs completed controls", () => {
    const scheduledSession: PageControlsSnapshot = {
      buttons: ["Aggiungi domanda", "Copia riepilogo"],
      tabs: [],
      links: [],
      hasFormFields: true,
    };
    const scheduledPrompts = getVerifiedQuickPrompts(
      "/dashboard/sessions/s1",
      scheduledSession,
    );
    expect(scheduledPrompts).toContain(
      "Proponi una domanda personalizzata dal CV del candidato",
    );
    expect(scheduledPrompts).toContain(
      "Copia il riepilogo della sessione negli appunti",
    );
    expect(scheduledPrompts).not.toContain(
      "Apri il modulo di riscontro per questa sessione",
    );

    const completedSession: PageControlsSnapshot = {
      buttons: ["Copia riepilogo"],
      tabs: [],
      links: [{ label: "Riscontri", href: "/dashboard/sessions/s1/feedback" }],
      hasFormFields: false,
    };
    const completedPrompts = getVerifiedQuickPrompts(
      "/dashboard/sessions/s1",
      completedSession,
    );
    expect(completedPrompts).not.toContain(
      "Proponi una domanda personalizzata dal CV del candidato",
    );
    expect(completedPrompts).toContain(
      "Apri il modulo di riscontro per questa sessione",
    );
  });

  it("distinguishes creating vs editing an exercise on phase preparation pages", () => {
    const withoutExercise: PageControlsSnapshot = {
      buttons: ["Crea un esercizio", "Salva la preparazione"],
      tabs: [],
      links: [],
      hasFormFields: true,
      submitLabel: "Salva la preparazione",
    };
    expect(
      getVerifiedQuickPrompts(
        "/dashboard/positions/p1/phases/ph1",
        withoutExercise,
      ),
    ).toContain("Apri la creazione di un nuovo esercizio per questa fase");

    const withExercise: PageControlsSnapshot = {
      buttons: ["Salva la preparazione"],
      tabs: [],
      links: [
        { label: "Modifica l'esercizio", href: "/dashboard/exercises/ex1/edit" },
      ],
      hasFormFields: true,
      submitLabel: "Salva la preparazione",
    };
    expect(
      getVerifiedQuickPrompts(
        "/dashboard/positions/p1/phases/ph1",
        withExercise,
      ),
    ).toContain("Apri la modifica dell'esercizio di questa fase");
  });
});

describe("buildFollowUpPrompts", () => {
  it("returns empty when there are no messages or the last message is from the user", () => {
    expect(
      buildFollowUpPrompts({
        pathname: "/dashboard",
        messages: [],
        staged: false,
        pageControls: EMPTY_PAGE_CONTROLS,
        navigatedSinceLastTurn: false,
      }).prompts,
    ).toEqual([]);

    expect(
      buildFollowUpPrompts({
        pathname: "/dashboard",
        messages: [userMessage("Ciao")],
        staged: false,
        pageControls: EMPTY_PAGE_CONTROLS,
        navigatedSinceLastTurn: false,
      }).prompts,
    ).toEqual([]);
  });

  it("switches to destination page prompts after the assistant navigates to a new page", () => {
    const newPositionControls: PageControlsSnapshot = {
      buttons: ["Genera con AI", "Crea posizione"],
      tabs: [],
      links: [],
      hasFormFields: true,
      submitLabel: "Crea posizione",
    };

    const result = buildFollowUpPrompts({
      pathname: "/dashboard/positions/new",
      messages: [
        userMessage("Vai a creare una nuova posizione"),
        assistantMessage([
          toolPart("navigate", {
            ok: true,
            navigatedTo: "/dashboard/positions/new",
            arrived: true,
          }),
          { type: "text", text: "Ti ho portato alla pagina Nuova posizione." },
        ]),
      ],
      staged: false,
      pageControls: newPositionControls,
      navigatedSinceLastTurn: false,
    });

    expect(result.heading).toBe("Prossimi passi su questa pagina");
    expect(result.prompts).toHaveLength(3);
    expect(result.prompts[0]).toContain("Compila in anteprima");
    expect(result.prompts).toContain(
      "Genera la Job Description con AI dai campi inseriti",
    );
  });

  it("refreshes prompts for the new page when the user manually navigates after a turn", () => {
    const positionControls: PageControlsSnapshot = {
      buttons: ["Pubblica"],
      tabs: ["Dettaglio", "Percorso", "Candidature"],
      activeTab: "Dettaglio",
      links: [],
      hasFormFields: false,
    };

    const result = buildFollowUpPrompts({
      pathname: "/dashboard/positions/pos-42",
      messages: [
        userMessage("Mostrami le posizioni aperte"),
        assistantMessage([
          toolPart("list_positions", {
            data: {
              positions: [
                {
                  id: "pos-42",
                  title: "Senior Frontend",
                  status: "draft",
                  path: "/dashboard/positions/pos-42",
                },
              ],
            },
          }),
          { type: "text", text: "Ecco la posizione." },
        ]),
      ],
      staged: false,
      pageControls: positionControls,
      navigatedSinceLastTurn: true,
    });

    expect(result.heading).toBe("Prossimi passi su questa pagina");
    expect(result.prompts).toEqual([
      "Riassumi lo stato di questa posizione, delle fasi e delle candidature",
      "Apri il tab Percorso",
      "Pubblica la posizione",
    ]);
  });

  it("offers preview refinement and submit confirmation when staged changes are active", () => {
    const formControls: PageControlsSnapshot = {
      buttons: ["Genera con AI", "Crea posizione"],
      tabs: [],
      links: [],
      hasFormFields: true,
      submitLabel: "Crea posizione",
    };

    const result = buildFollowUpPrompts({
      pathname: "/dashboard/positions/new",
      messages: [
        userMessage("Compila una bozza per Senior React"),
        assistantMessage([
          toolPart("stageSuggestions", { ok: true, appliedCount: 3 }),
          { type: "text", text: "Ho compilato i campi in anteprima." },
        ]),
      ],
      staged: true,
      pageControls: formControls,
      navigatedSinceLastTurn: false,
    });

    expect(result.heading).toBe("Prossimi passi sull'anteprima");
    expect(result.prompts[0]).toBe(
      "Rendi i testi compilati più sintetici in anteprima",
    );
    expect(result.prompts[1]).toBe("Conferma i valori e premi «Crea posizione»");
  });

  it("proposes real positions from list_positions, prioritizing the user's own open positions", () => {
    const result = buildFollowUpPrompts({
      pathname: "/dashboard",
      messages: [
        userMessage("Mostrami le posizioni aperte e quanti candidati hanno"),
        assistantMessage([
          toolPart("list_positions", {
            data: {
              positions: [
                {
                  id: "p-other",
                  title: "QA Engineer",
                  status: "open",
                  isMine: false,
                  path: "/dashboard/positions/p-other",
                },
                {
                  id: "p-mine",
                  title: "Backend Node",
                  status: "open",
                  isMine: true,
                  path: "/dashboard/positions/p-mine",
                },
              ],
            },
          }),
          { type: "text", text: "Ecco le posizioni." },
        ]),
      ],
      staged: false,
      pageControls: EMPTY_PAGE_CONTROLS,
      navigatedSinceLastTurn: false,
    });

    expect(result.heading).toBe("Prossimi passi");
    expect(result.prompts).toEqual([
      "Apri la posizione «Backend Node»",
      "Mostrami fasi e candidature di «Backend Node»",
      "Apri la posizione «QA Engineer»",
    ]);
  });

  it("proposes real queue items from action_center and respects interviewer actor", () => {
    const result = buildFollowUpPrompts({
      pathname: "/dashboard",
      messages: [
        userMessage("Cosa devo fare oggi? Riassumi le attività in sospeso"),
        assistantMessage([
          toolPart("action_center", {
            actor: "interviewer",
            queues: [
              {
                title: "Riscontri da scrivere",
                count: 1,
                items: [
                  {
                    title: "Giulia Bianchi",
                    meta: "Colloquio tecnico",
                    path: "/dashboard/sessions/s-9",
                  },
                ],
              },
            ],
          }),
          { type: "text", text: "Hai un riscontro da scrivere." },
        ]),
      ],
      staged: false,
      pageControls: {
        buttons: [],
        tabs: [],
        links: [],
        hasFormFields: false,
      },
      navigatedSinceLastTurn: false,
    });

    expect(result.prompts[0]).toBe(
      "Apri «Giulia Bianchi» (Riscontri da scrivere)",
    );
    expect(result.prompts).toContain(
      "Quali colloqui ho in programma questa settimana?",
    );
    expect(result.prompts).not.toContain("Vai a creare una nuova posizione");
  });

  it("proposes unprepared phases and priority candidates from get_position", () => {
    const result = buildFollowUpPrompts({
      pathname: "/dashboard/positions/p1",
      messages: [
        userMessage("Riassumi lo stato di questa posizione"),
        assistantMessage([
          toolPart("get_position", {
            data: {
              position: { id: "p1", title: "Frontend", status: "open" },
              phases: [
                {
                  positionPhaseId: "ph1",
                  name: "Colloquio tecnico",
                  prepared: false,
                },
              ],
              applications: [
                {
                  applicationId: "a1",
                  candidateName: "Luca Verdi",
                  finalPending: false,
                },
                {
                  applicationId: "a2",
                  candidateName: "Elena Neri",
                  finalPending: true,
                },
              ],
            },
          }),
          { type: "text", text: "Stato della posizione." },
        ]),
      ],
      staged: false,
      pageControls: {
        buttons: [],
        tabs: ["Dettaglio", "Percorso"],
        activeTab: "Dettaglio",
        links: [],
        hasFormFields: false,
      },
      navigatedSinceLastTurn: false,
    });

    expect(result.prompts).toEqual([
      "Apri la fase «Colloquio tecnico» da preparare",
      "Mostrami il dettaglio della candidatura di Elena Neri",
      "Apri il tab Percorso",
    ]);
  });

  it("deduplicates prompts already asked by the user (ignoring manual-edits suffix) and ignores failed tool outputs", () => {
    const result = buildFollowUpPrompts({
      pathname: "/dashboard/agenda",
      messages: [
        userMessage(
          "Quali colloqui ho in programma questa settimana?\n\n[Modifiche manuali recenti dell'utente: foo]",
        ),
        assistantMessage([
          toolPart("list_sessions", { error: "Errore temporaneo" }),
          { type: "text", text: "Non sono riuscito a leggere le sessioni." },
        ]),
      ],
      staged: false,
      pageControls: EMPTY_PAGE_CONTROLS,
      navigatedSinceLastTurn: false,
    });

    expect(result.prompts).not.toContain(
      "Quali colloqui ho in programma questa settimana?",
    );
    expect(result.prompts).toContain(
      "Cosa devo fare oggi? Riassumi le attività in sospeso",
    );
  });
});

describe("readPageControls", () => {
  it("reads enabled buttons, active tabs, dashboard links and ignores agent-hidden or destructive controls", () => {
    document.body.innerHTML = `
      <main>
        <div role="tablist">
          <button role="tab" aria-selected="true">Dettaglio</button>
          <button role="tab" aria-selected="false">Percorso</button>
        </div>
        <a href="/dashboard/positions/p1/edit">Modifica</a>
        <a href="https://example.com">Esterno</a>
        <form>
          <input type="text" name="title" />
          <button type="submit">Elimina</button>
          <button type="submit">Salva posizione</button>
          <button type="button" disabled>Disabilitato</button>
        </form>
      </main>
      <aside data-agent-hidden="">
        <button type="button">Pulsante assistente</button>
      </aside>
    `;

    const snapshot = readPageControls([
      { component: "button", label: "Pubblica", disabled: false },
      { component: "button", label: "Archivia", disabled: true },
    ]);

    expect(snapshot.tabs).toEqual(["Dettaglio", "Percorso"]);
    expect(snapshot.activeTab).toBe("Dettaglio");
    expect(snapshot.links).toEqual([
      { label: "Modifica", href: "/dashboard/positions/p1/edit" },
    ]);
    expect(snapshot.hasFormFields).toBe(true);
    expect(snapshot.submitLabel).toBe("Salva posizione");
    expect(snapshot.buttons).toContain("Salva posizione");
    expect(snapshot.buttons).toContain("Pubblica");
    expect(snapshot.buttons).not.toContain("Disabilitato");
    expect(snapshot.buttons).not.toContain("Archivia");
    expect(snapshot.buttons).not.toContain("Pulsante assistente");
  });
});
