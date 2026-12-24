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
    const texts = prompts.map((p) => p.prompt);
    expect(texts).not.toContain("Vai a creare una nuova posizione");
    expect(texts).toContain("Quali sessioni ho in programma questa settimana?");
    expect(prompts.every((p) => p.mode === "send")).toBe(true);
  });

  it("includes 'Vai a creare una nuova posizione' on /dashboard when Nuova posizione exists", () => {
    const ownerControls: PageControlsSnapshot = {
      buttons: [],
      tabs: [],
      links: [{ label: "Nuova posizione", href: "/dashboard/positions/new" }],
      hasFormFields: false,
    };

    const prompts = getVerifiedQuickPrompts("/dashboard", ownerControls);
    expect(prompts).toContainEqual({
      prompt: "Vai a creare una nuova posizione",
      mode: "send",
    });
  });

  it("uses editable draft templates on empty /positions/new and upgrades to real send prompts once formTitle is entered", () => {
    const emptyFormControls: PageControlsSnapshot = {
      buttons: ["Genera con AI", "Crea posizione"],
      tabs: [],
      links: [],
      hasFormFields: true,
      submitLabel: "Crea posizione",
    };

    const emptyPrompts = getVerifiedQuickPrompts(
      "/dashboard/positions/new",
      emptyFormControls,
    );
    expect(emptyPrompts[0].mode).toBe("draft");
    expect(emptyPrompts[0].prompt).toContain("[ruolo e stack]");
    expect(emptyPrompts[0].prompt).not.toContain("Senior Frontend");
    expect(emptyPrompts[1]).toEqual({
      prompt: "Genera la Job Description con AI dai campi inseriti",
      mode: "send",
    });

    const filledFormControls: PageControlsSnapshot = {
      ...emptyFormControls,
      formTitle: "Data Engineer",
    };
    const filledPrompts = getVerifiedQuickPrompts(
      "/dashboard/positions/new",
      filledFormControls,
    );
    expect(filledPrompts[0]).toEqual({
      prompt: "Completa la descrizione in anteprima per «Data Engineer»",
      mode: "send",
    });
    expect(filledPrompts[1]).toEqual({
      prompt: "Genera la Job Description con AI per «Data Engineer»",
      mode: "send",
    });
    expect(filledPrompts[2].mode).toBe("draft");
    expect(filledPrompts[2].prompt).toContain("«Data Engineer»");
  });

  it("uses draft mode for parametric feedback and exercise AI prompts so no dummy data is auto-sent", () => {
    const feedbackPrompts = getVerifiedQuickPrompts(
      "/dashboard/sessions/s1/feedback",
      {
        buttons: ["Invia"],
        tabs: [],
        links: [],
        hasFormFields: true,
      },
    );
    expect(feedbackPrompts[0].mode).toBe("draft");
    expect(feedbackPrompts[0].prompt).toContain("[note principali");
    expect(feedbackPrompts[0].prompt).not.toContain("React");
    expect(feedbackPrompts[0].prompt).not.toContain("valutazione");
    expect(feedbackPrompts[1].mode).toBe("send");
    expect(feedbackPrompts[2]).toEqual({
      prompt: "Cosa manca per inviare il riscontro?",
      mode: "send",
    });

    const exercisePrompts = getVerifiedQuickPrompts(
      "/dashboard/exercises/ex1/edit",
      {
        buttons: ["Genera domanda con AI"],
        tabs: [],
        links: [],
        hasFormFields: true,
      },
    );
    expect(exercisePrompts[0].mode).toBe("draft");
    expect(exercisePrompts[0].prompt).toContain("[argomento]");
    expect(exercisePrompts[0].prompt).not.toContain("TypeScript");
  });

  it("gates position detail actions strictly on mounted controls and active tab", () => {
    const openPositionOnPercorso: PageControlsSnapshot = {
      buttons: ["Chiudi"],
      tabs: ["Dettagli", "Percorso", "Candidati"],
      activeTab: "Percorso",
      links: [{ label: "Modifica", href: "/dashboard/positions/p1/edit" }],
      hasFormFields: false,
    };

    const texts = getVerifiedQuickPrompts(
      "/dashboard/positions/p1",
      openPositionOnPercorso,
    ).map((p) => p.prompt);
    expect(texts).not.toContain("Pubblica la posizione");
    expect(texts).not.toContain("Apri il tab Percorso");
    expect(texts).toContain("Apri il tab Candidati");
    expect(texts).toContain("Apri la modifica della posizione");

    const draftPositionOnDettagli: PageControlsSnapshot = {
      buttons: ["Pubblica"],
      tabs: ["Dettagli", "Percorso", "Candidati"],
      activeTab: "Dettagli",
      links: [],
      hasFormFields: false,
    };
    const draftTexts = getVerifiedQuickPrompts(
      "/dashboard/positions/p1",
      draftPositionOnDettagli,
    ).map((p) => p.prompt);
    expect(draftTexts).toContain("Apri il tab Percorso");
    expect(draftTexts).toContain("Pubblica la posizione");
  });

  it("gates session actions strictly on scheduled, in_progress and completed controls", () => {
    const scheduledWithCv: PageControlsSnapshot = {
      buttons: ["Genera dal CV", "Aggiungi domanda", "Copia riepilogo"],
      tabs: [],
      links: [],
      hasFormFields: true,
    };
    const scheduledTexts = getVerifiedQuickPrompts(
      "/dashboard/sessions/s1",
      scheduledWithCv,
    ).map((p) => p.prompt);
    expect(scheduledTexts).toContain(
      "Proponi una domanda personalizzata dal CV del candidato",
    );
    expect(scheduledTexts).toContain(
      "Copia il riepilogo della sessione negli appunti",
    );
    expect(scheduledTexts).not.toContain(
      "Apri il modulo di riscontro per questa sessione",
    );

    const scheduledNoCv: PageControlsSnapshot = {
      buttons: ["Aggiungi domanda", "Copia riepilogo"],
      tabs: [],
      links: [],
      hasFormFields: true,
    };
    const noCvTexts = getVerifiedQuickPrompts(
      "/dashboard/sessions/s1",
      scheduledNoCv,
    ).map((p) => p.prompt);
    expect(noCvTexts).not.toContain(
      "Proponi una domanda personalizzata dal CV del candidato",
    );
    expect(noCvTexts).toContain(
      "Aggiungi una domanda personalizzata per questa sessione: [tema da approfondire]",
    );

    const liveSession: PageControlsSnapshot = {
      buttons: ["Termina la sessione"],
      tabs: [],
      links: [
        { label: "Durante la call", href: "/dashboard/sessions/s1/live" },
        { label: "Riscontri", href: "/dashboard/sessions/s1/feedback" },
      ],
      hasFormFields: false,
    };
    expect(
      getVerifiedQuickPrompts("/dashboard/sessions/s1", liveSession).map(
        (p) => p.prompt,
      ),
    ).toContain("Apri la modalità live della sessione");

    const completedSession: PageControlsSnapshot = {
      buttons: ["Copia riepilogo"],
      tabs: [],
      links: [
        { label: "Durante la call", href: "/dashboard/sessions/s1/live" },
        { label: "Riscontri", href: "/dashboard/sessions/s1/feedback" },
      ],
      hasFormFields: false,
    };
    const completedTexts = getVerifiedQuickPrompts(
      "/dashboard/sessions/s1",
      completedSession,
    ).map((p) => p.prompt);
    expect(completedTexts).not.toContain(
      "Proponi una domanda personalizzata dal CV del candidato",
    );
    expect(completedTexts).toContain(
      "Apri il modulo di riscontro per questa sessione",
    );
  });

  it("returns no quick prompts outside /dashboard (e.g. /admin routes)", () => {
    expect(
      getVerifiedQuickPrompts("/admin/positions", EMPTY_PAGE_CONTROLS),
    ).toEqual([]);
  });

  it("never mentions non-existent fields on exercise edit and candidate new", () => {
    const exPrompts = getVerifiedQuickPrompts("/dashboard/exercises/ex1/edit", {
      buttons: ["Genera domanda con AI"],
      tabs: [],
      links: [],
      hasFormFields: true,
      formTitle: "Quiz TypeScript",
    }).map((p) => p.prompt);
    expect(exPrompts).toContain(
      "Migliora il titolo di «Quiz TypeScript» in anteprima",
    );
    expect(exPrompts.join(" ")).not.toContain("descrizione");

    const candPrompts = getVerifiedQuickPrompts("/dashboard/candidates/new", {
      buttons: ["Crea candidato"],
      tabs: [],
      links: [],
      hasFormFields: true,
      formTitle: "Mario Rossi",
    }).map((p) => p.prompt);
    expect(candPrompts.join(" ")).not.toContain("ruolo");
    expect(candPrompts.join(" ")).not.toContain("note");
  });

  it("follows the pages that open to read, the closed applications and the new CVs", () => {
    const prompts = (pathname: string, buttons: string[]) =>
      getVerifiedQuickPrompts(pathname, {
        buttons,
        tabs: [],
        links: [],
        hasFormFields: false,
      }).map((p) => p.prompt);

    expect(
      prompts("/dashboard/positions/p1/phases/ph1", ["Modifica"]),
    ).toContain("Modifica la preparazione di questa fase: [cosa cambiare]");
    expect(
      prompts("/dashboard/applications/a1", ["Segna come avvisato"]),
    ).toContain("Ho avvisato il candidato: segnalo come avvisato");
    for (const path of ["/dashboard/applications/a1", "/dashboard/candidates/c1"]) {
      expect(prompts(path, ["Scarta", "Usa questo"])).toContain(
        "È arrivato un nuovo CV: cosa devo fare?",
      );
    }
  });

  it("speaks of a draft, not of a preview, where the page saves by itself", () => {
    const result = buildFollowUpPrompts({
      pathname: "/dashboard/sessions/s1/feedback",
      messages: [
        userMessage("Compila"),
        assistantMessage([toolPart("stageSuggestions", { ok: true })]),
      ],
      staged: true,
      pageControls: { buttons: [], tabs: [], links: [], hasFormFields: true },
      navigatedSinceLastTurn: false,
    });
    expect(result.heading).toBe("Prossimi passi sulla bozza");
    expect(JSON.stringify(result.prompts)).not.toContain("anteprima");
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
      ).map((p) => p.prompt),
    ).toContain("Apri «Crea un esercizio» per questa fase");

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
      ).map((p) => p.prompt),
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
    expect(result.prompts[0].mode).toBe("draft");
    expect(result.prompts[0].prompt).toContain("[ruolo e stack]");
    expect(result.prompts).toContainEqual({
      prompt: "Genera la Job Description con AI dai campi inseriti",
      mode: "send",
    });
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
      {
        prompt:
          "Riassumi lo stato di questa posizione, delle fasi e delle candidature",
        mode: "send",
      },
      { prompt: "Apri il tab Percorso", mode: "send" },
      { prompt: "Pubblica la posizione", mode: "send" },
    ]);
  });

  it("offers preview refinement, custom edit draft, and submit confirmation when staged changes are active", () => {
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
        userMessage("Compila una bozza per Data Engineer"),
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
    expect(result.prompts).toEqual([
      {
        prompt: "Rendi i testi compilati più sintetici in anteprima",
        mode: "send",
      },
      { prompt: "Modifica l'anteprima: [cosa cambiare]", mode: "draft" },
      { prompt: "Conferma i valori e premi «Crea posizione»", mode: "send" },
    ]);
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
      { prompt: "Apri la posizione «Backend Node»", mode: "send" },
      { prompt: "Mostrami fasi e candidature di «Backend Node»", mode: "send" },
      { prompt: "Apri la posizione «QA Engineer»", mode: "send" },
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
      pageControls: EMPTY_PAGE_CONTROLS,
      navigatedSinceLastTurn: false,
    });

    expect(result.prompts[0]).toEqual({
      prompt: "Apri «Giulia Bianchi» (Riscontri da scrivere)",
      mode: "send",
    });
    expect(result.prompts.map((p) => p.prompt)).toContain(
      "Quali sessioni ho in programma questa settimana?",
    );
    expect(result.prompts.map((p) => p.prompt)).not.toContain(
      "Vai a creare una nuova posizione",
    );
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
      { prompt: "Apri la fase «Colloquio tecnico» da preparare", mode: "send" },
      {
        prompt: "Mostrami il dettaglio della candidatura di Elena Neri",
        mode: "send",
      },
      { prompt: "Apri il tab Percorso", mode: "send" },
    ]);
  });

  it("deduplicates prompts already asked by the user (ignoring manual-edits suffix) and ignores failed tool outputs", () => {
    const result = buildFollowUpPrompts({
      pathname: "/dashboard/agenda",
      messages: [
        userMessage(
          "Quali sessioni ho in programma questa settimana?\n\n[Modifiche manuali recenti dell'utente: foo]",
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

    const texts = result.prompts.map((p) => p.prompt);
    expect(texts).not.toContain(
      "Quali sessioni ho in programma questa settimana?",
    );
    expect(texts).toContain(
      "Cosa devo fare oggi? Riassumi le attività in sospeso",
    );
  });
});

describe("readPageControls", () => {
  it("reads enabled buttons, active tabs, dashboard links, formTitle, and ignores agent-hidden or destructive controls", () => {
    document.body.innerHTML = `
      <main>
        <div role="tablist">
          <button role="tab" aria-selected="true">Dettaglio</button>
          <button role="tab" aria-selected="false">Percorso</button>
        </div>
        <a href="/dashboard/positions/p1/edit">Modifica</a>
        <a href="https://example.com">Esterno</a>
        <form>
          <input type="text" name="title" value="Platform Engineer" />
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
    expect(snapshot.formTitle).toBe("Platform Engineer");
    expect(snapshot.submitLabel).toBe("Salva posizione");
    expect(snapshot.buttons).toContain("Salva posizione");
    expect(snapshot.buttons).toContain("Pubblica");
    expect(snapshot.buttons).not.toContain("Disabilitato");
    expect(snapshot.buttons).not.toContain("Archivia");
    expect(snapshot.buttons).not.toContain("Pulsante assistente");
  });

  it("combines firstName and lastName into formTitle on candidate forms", () => {
    document.body.innerHTML = `
      <main>
        <form>
          <input type="text" name="firstName" value="Sara" />
          <input type="text" name="lastName" value="Conti" />
        </form>
      </main>
    `;

    const snapshot = readPageControls();
    expect(snapshot.formTitle).toBe("Sara Conti");
  });

  it("prioritizes dialog and action links ahead of breadcrumb and table-row links", () => {
    document.body.innerHTML = `
      <main>
        <nav aria-label="Percorso">
          <a href="/dashboard/positions">Posizioni</a>
        </nav>
        <table>
          <tbody>
            <tr><td><a href="/dashboard/positions/row-1">Posizione 1</a></td></tr>
            <tr><td><a href="/dashboard/positions/row-2">Posizione 2</a></td></tr>
          </tbody>
        </table>
        <a href="/dashboard/positions/new">Nuova posizione</a>
      </main>
      <div role="dialog">
        <a href="/dashboard/exercises/ex-1/edit">Modifica l'esercizio</a>
      </div>
    `;

    const snapshot = readPageControls();
    expect(snapshot.links.map((l) => l.label)).toEqual([
      "Modifica l'esercizio",
      "Nuova posizione",
      "Posizioni",
      "Posizione 1",
      "Posizione 2",
    ]);
  });
});
