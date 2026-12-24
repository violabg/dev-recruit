import type { AssistantUIMessage } from "@/lib/assistant/message-metadata";
import { savesByItself } from "@/lib/assistant/autosaved-pages";

export type PromptSuggestionMode = "send" | "draft";

export interface PromptSuggestion {
  /** Text sent directly (mode="send") or prefilled into the input (mode="draft"). */
  prompt: string;
  /** "send" executes immediately on click; "draft" prefills the composer for editing. */
  mode: PromptSuggestionMode;
}

export interface PageLinkInfo {
  label: string;
  href: string;
}

export interface PageControlsSnapshot {
  /** Visible, enabled button labels inside main (plus UI SDK agent buttons). */
  buttons: string[];
  /** Visible, enabled tab labels inside main. */
  tabs: string[];
  /** Label of the currently selected tab, if any. */
  activeTab?: string;
  /** Visible, enabled internal /dashboard links inside main. */
  links: PageLinkInfo[];
  /** True when main contains at least one editable form control. */
  hasFormFields: boolean;
  /** Label of the primary enabled non-destructive submit button, if any. */
  submitLabel?: string;
  /** Non-empty title/name currently entered in a form on the page, if any. */
  formTitle?: string;
}

export const EMPTY_PAGE_CONTROLS: PageControlsSnapshot = {
  buttons: [],
  tabs: [],
  links: [],
  hasFormFields: false,
};

export interface FollowUpResult {
  heading: string;
  prompts: PromptSuggestion[];
}

export interface BuildFollowUpParams {
  pathname: string;
  messages: readonly AssistantUIMessage[];
  staged: boolean;
  pageControls: PageControlsSnapshot;
  /** True when the user navigated to a different pathname after the last turn. */
  navigatedSinceLastTurn: boolean;
}

const MAX_PROMPTS = 3;
const MAX_FORM_TITLE_LENGTH = 80;
/** On a candidate who sent another CV: accepts it in place of the current one */
const NEW_RESUME_BUTTON = /^usa questo$/i;
const newResumePrompt: PromptSuggestion = {
  prompt: "È arrivato un nuovo CV: cosa devo fare?",
  mode: "send",
};
const DESTRUCTIVE_LABEL_RE = /\b(elimina|rimuovi|cancella|scarta|annulla)\b/i;

function sendPrompt(prompt: string): PromptSuggestion {
  return { prompt, mode: "send" };
}

function draftPrompt(prompt: string): PromptSuggestion {
  return { prompt, mode: "draft" };
}

function normalizeText(value: string | null | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

function normalizeKey(value: string): string {
  return normalizeText(value).toLowerCase();
}

function isHiddenOrAgentExcluded(el: Element): boolean {
  if (el.closest('[data-agent-hidden], [aria-hidden="true"], [hidden]')) {
    return true;
  }
  if (el instanceof HTMLElement && el.hidden) {
    return true;
  }
  return false;
}

function isDisabledControl(el: Element): boolean {
  if (
    el instanceof HTMLButtonElement ||
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement
  ) {
    if (el.disabled) return true;
  }
  if (el.getAttribute("aria-disabled") === "true") return true;
  if (el.hasAttribute("data-disabled")) return true;
  return false;
}

function labelOfElement(el: Element): string {
  const aria = normalizeText(el.getAttribute("aria-label"));
  if (aria) return aria;
  return normalizeText(el.textContent);
}

function cleanFormTitle(value: string | null | undefined): string | undefined {
  const clean = normalizeText(value);
  if (clean.length < 2) return undefined;
  return clean.length > MAX_FORM_TITLE_LENGTH
    ? `${clean.slice(0, MAX_FORM_TITLE_LENGTH - 1)}…`
    : clean;
}

function readFormTitle(
  root: Element,
  agentSnapshot?: ReadonlyArray<{
    component?: string;
    label?: string;
    value?: unknown;
    disabled?: boolean;
    offPage?: boolean;
  }>,
): string | undefined {
  const directTitle =
    root.querySelector<HTMLInputElement>('form input[name="title"]') ??
    root.querySelector<HTMLInputElement>('form input[name="label"]') ??
    root.querySelector<HTMLInputElement>('form input[name="name"]');
  if (directTitle && !isHiddenOrAgentExcluded(directTitle)) {
    const found = cleanFormTitle(directTitle.value);
    if (found) return found;
  }

  const firstName = root.querySelector<HTMLInputElement>(
    'form input[name="firstName"]',
  );
  const lastName = root.querySelector<HTMLInputElement>(
    'form input[name="lastName"]',
  );
  if (firstName && !isHiddenOrAgentExcluded(firstName)) {
    const combined = cleanFormTitle(
      `${firstName.value} ${lastName && !isHiddenOrAgentExcluded(lastName) ? lastName.value : ""}`,
    );
    if (combined) return combined;
  }

  if (agentSnapshot) {
    for (const item of agentSnapshot) {
      if (item.disabled || item.offPage || !item.label) continue;
      if (
        (item.component === "input" || item.component === "text-field") &&
        /^(titolo|nome)\b/i.test(normalizeText(item.label)) &&
        typeof item.value === "string"
      ) {
        const found = cleanFormTitle(item.value);
        if (found) return found;
      }
    }
  }

  return undefined;
}

/**
 * Reads the currently mounted, enabled interactive controls on the active
 * dashboard page so follow-up suggestions only reference actions that are
 * genuinely available for the current user and entity state.
 */
export function readPageControls(
  agentSnapshot?: ReadonlyArray<{
    component?: string;
    label?: string;
    value?: unknown;
    disabled?: boolean;
    offPage?: boolean;
  }>,
): PageControlsSnapshot {
  if (typeof document === "undefined") {
    return EMPTY_PAGE_CONTROLS;
  }

  const root = document.querySelector("main") ?? document.body;
  if (!root) return EMPTY_PAGE_CONTROLS;

  const buttonSet = new Map<string, string>();
  const tabSet = new Map<string, string>();
  let activeTab: string | undefined;
  let submitLabel: string | undefined;

  for (const btn of root.querySelectorAll('button, [role="button"]')) {
    if (isHiddenOrAgentExcluded(btn) || isDisabledControl(btn)) continue;
    if (btn.getAttribute("role") === "tab") continue;
    const label = labelOfElement(btn);
    if (!label) continue;
    const key = normalizeKey(label);
    if (!buttonSet.has(key)) {
      buttonSet.set(key, label);
    }
    if (
      !submitLabel &&
      btn instanceof HTMLButtonElement &&
      !DESTRUCTIVE_LABEL_RE.test(label) &&
      btn.type === "submit"
    ) {
      submitLabel = label;
    }
  }

  if (agentSnapshot) {
    for (const item of agentSnapshot) {
      if (item.disabled || item.offPage || !item.label) continue;
      const label = normalizeText(item.label);
      if (!label) continue;
      if (item.component === "button") {
        const key = normalizeKey(label);
        if (!buttonSet.has(key)) buttonSet.set(key, label);
      }
    }
  }

  for (const tab of root.querySelectorAll('[role="tab"]')) {
    if (isHiddenOrAgentExcluded(tab) || isDisabledControl(tab)) continue;
    const label = labelOfElement(tab);
    if (!label) continue;
    const key = normalizeKey(label);
    if (!tabSet.has(key)) tabSet.set(key, label);
    const isSelected =
      tab.getAttribute("aria-selected") === "true" ||
      tab.getAttribute("data-state") === "active" ||
      tab.hasAttribute("data-selected");
    if (isSelected) {
      activeTab = label;
    }
  }

  const priorityLinks: PageLinkInfo[] = [];
  const secondaryLinks: PageLinkInfo[] = [];
  const seenLinks = new Set<string>();
  const collectLinksFrom = (container: Element, forcePriority = false) => {
    for (const anchor of container.querySelectorAll("a[href]")) {
      if (isHiddenOrAgentExcluded(anchor) || isDisabledControl(anchor)) continue;
      const rawHref = anchor.getAttribute("href") ?? "";
      if (!rawHref.startsWith("/dashboard")) continue;
      const label = labelOfElement(anchor);
      const linkKey = `${rawHref}|${normalizeKey(label)}`;
      if (seenLinks.has(linkKey)) continue;
      seenLinks.add(linkKey);

      const isSecondary =
        !forcePriority &&
        Boolean(
          anchor.closest(
            'td, nav[aria-label="Percorso"], nav[aria-label="breadcrumb"], nav[aria-label="Paginazione"]',
          ),
        );
      if (isSecondary) {
        secondaryLinks.push({ label, href: rawHref });
      } else {
        priorityLinks.push({ label, href: rawHref });
      }
    }
  };

  for (const dialog of document.querySelectorAll('[role="dialog"]')) {
    if (isHiddenOrAgentExcluded(dialog)) continue;
    collectLinksFrom(dialog, true);
  }
  collectLinksFrom(root, false);
  const links = [...priorityLinks, ...secondaryLinks];

  let hasFormFields = false;
  for (const field of root.querySelectorAll(
    'form input:not([type="hidden"]):not([type="search"]), form textarea, form select, form [role="combobox"], textarea:not([readonly]), [role="checkbox"]',
  )) {
    if (isHiddenOrAgentExcluded(field) || isDisabledControl(field)) continue;
    if (
      (field instanceof HTMLInputElement ||
        field instanceof HTMLTextAreaElement) &&
      field.readOnly
    ) {
      continue;
    }
    hasFormFields = true;
    break;
  }

  const formTitle = hasFormFields
    ? readFormTitle(root, agentSnapshot)
    : undefined;

  return {
    buttons: Array.from(buttonSet.values()),
    tabs: Array.from(tabSet.values()),
    activeTab,
    links,
    hasFormFields,
    submitLabel,
    formTitle,
  };
}

function hasButton(controls: PageControlsSnapshot, pattern: RegExp): boolean {
  return controls.buttons.some((label) => pattern.test(label));
}

function hasInactiveTab(controls: PageControlsSnapshot, name: string): boolean {
  const target = normalizeKey(name);
  const exists = controls.tabs.some((tab) => normalizeKey(tab) === target);
  if (!exists) return false;
  if (controls.activeTab && normalizeKey(controls.activeTab) === target) {
    return false;
  }
  return true;
}

function hasLink(
  controls: PageControlsSnapshot,
  matcher: { label?: RegExp; href?: RegExp },
): boolean {
  return controls.links.some((link) => {
    if (matcher.label && !matcher.label.test(link.label)) return false;
    if (matcher.href && !matcher.href.test(link.href)) return false;
    return true;
  });
}

function hasButtonOrLink(
  controls: PageControlsSnapshot,
  pattern: RegExp,
): boolean {
  return hasButton(controls, pattern) || hasLink(controls, { label: pattern });
}

function hasAnyControls(controls: PageControlsSnapshot): boolean {
  return (
    controls.buttons.length > 0 ||
    controls.tabs.length > 0 ||
    controls.links.length > 0 ||
    controls.hasFormFields
  );
}

/**
 * Returns contextual prompts for the given route, strictly gated against the
 * live controls mounted on the page. Self-contained actions use mode="send",
 * while parametric prompts use mode="draft" with editable [placeholders] so no
 * hardcoded dummy content is ever sent automatically.
 */
export function getVerifiedQuickPrompts(
  pathname: string,
  controls: PageControlsSnapshot,
): PromptSuggestion[] {
  const prompts: PromptSuggestion[] = [];
  const controlsLoaded = hasAnyControls(controls);
  const inDashboard =
    pathname === "/dashboard" || pathname.startsWith("/dashboard/");

  if (!inDashboard) {
    return [];
  }

  if (pathname.includes("/sessions/") && pathname.endsWith("/feedback")) {
    if (controls.hasFormFields || !controlsLoaded) {
      prompts.push(
        draftPrompt(
          "Compila la bozza del riscontro: [note principali, punti di forza e aspetti da approfondire]",
        ),
      );
    }
    prompts.push(
      sendPrompt(
        "Riassumi la preparazione della sessione prima di scrivere il riscontro",
      ),
    );
    if (hasButton(controls, /valuta con ai/i)) {
      prompts.push(
        sendPrompt("Valuta le risposte dell'esercizio con AI"),
      );
    } else {
      prompts.push(sendPrompt("Cosa manca per inviare il riscontro?"));
    }
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.includes("/sessions/") && pathname.endsWith("/live")) {
    prompts.push(
      sendPrompt("Riassumi checklist, domande e dettagli di questa sessione"),
    );
    if (hasButton(controls, /apri esercizio/i)) {
      prompts.push(sendPrompt("Apri l'esercizio per il candidato"));
    } else if (hasButton(controls, /valuta con ai/i)) {
      prompts.push(sendPrompt("Valuta le risposte dell'esercizio con AI"));
    }
    if (hasLink(controls, { href: /\/feedback$/ })) {
      prompts.push(
        sendPrompt("Apri il modulo di riscontro per questa sessione"),
      );
    }
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.includes("/sessions/")) {
    prompts.push(
      sendPrompt("Riassumi checklist, domande e dettagli di questa sessione"),
    );
    if (hasButton(controls, /genera dal cv/i)) {
      prompts.push(
        sendPrompt("Proponi una domanda personalizzata dal CV del candidato"),
      );
    } else if (hasButton(controls, /aggiungi domanda/i)) {
      prompts.push(
        draftPrompt(
          "Aggiungi una domanda personalizzata per questa sessione: [tema da approfondire]",
        ),
      );
    }
    if (hasButton(controls, /copia riepilogo/i)) {
      prompts.push(
        sendPrompt("Copia il riepilogo della sessione negli appunti"),
      );
    }
    const isLiveNow =
      hasLink(controls, { label: /apri la sessione live/i }) ||
      hasButton(controls, /termina la sessione/i);
    if (isLiveNow && hasLink(controls, { href: /\/live$/ })) {
      prompts.push(sendPrompt("Apri la modalità live della sessione"));
    } else if (hasLink(controls, { href: /\/feedback$/ })) {
      prompts.push(
        sendPrompt("Apri il modulo di riscontro per questa sessione"),
      );
    } else if (hasLink(controls, { href: /\/live$/ })) {
      prompts.push(sendPrompt("Apri la modalità live della sessione"));
    }
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.includes("/applications/") && pathname.endsWith("/decision")) {
    prompts.push(
      sendPrompt("Riassumi i riscontri della candidatura prima della decisione"),
    );
    if (controls.hasFormFields || !controlsLoaded) {
      prompts.push(
        draftPrompt(
          "Compila la decisione finale in anteprima: esito [assunto / ingaggiato / scartato] e [dettagli o motivo]",
        ),
      );
    }
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (
    pathname.includes("/applications/") &&
    pathname.endsWith("/sessions/new")
  ) {
    if (controls.hasFormFields || !controlsLoaded) {
      prompts.push(
        draftPrompt(
          "Imposta la sessione in anteprima: [giorno e ora], [durata], [intervistatori]",
        ),
      );
    }
    prompts.push(
      sendPrompt("Verifica i dettagli della candidatura prima di pianificare"),
    );
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.includes("/applications/")) {
    prompts.push(
      sendPrompt("Riassumi il percorso e i riscontri di questa candidatura"),
    );
    if (hasButton(controls, /genera sintesi ai del cv/i)) {
      prompts.push(sendPrompt("Genera la sintesi AI del CV"));
    } else {
      prompts.push(
        sendPrompt("Qual è il prossimo passo per questa candidatura?"),
      );
    }
    if (hasButton(controls, NEW_RESUME_BUTTON)) prompts.push(newResumePrompt);
    if (hasButtonOrLink(controls, /pianifica sessione/i)) {
      prompts.push(sendPrompt("Apri la pianificazione della sessione"));
    } else if (hasLink(controls, { href: /\/decision$/ })) {
      prompts.push(sendPrompt("Apri la sezione Decisione"));
    } else if (hasButton(controls, /^segna come avvisato$/i)) {
      prompts.push(sendPrompt("Ho avvisato il candidato: segnalo come avvisato"));
    } else if (hasButton(controls, /^in selezione$/i)) {
      prompts.push(sendPrompt("Passa il candidato in selezione"));
    }
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.endsWith("/positions/new")) {
    if (controls.formTitle) {
      prompts.push(
        sendPrompt(
          `Completa la descrizione in anteprima per «${controls.formTitle}»`,
        ),
      );
      if (hasButton(controls, /genera con ai/i)) {
        prompts.push(
          sendPrompt(
            `Genera la Job Description con AI per «${controls.formTitle}»`,
          ),
        );
      }
      prompts.push(
        draftPrompt(
          `Aggiungi dettagli in anteprima per «${controls.formTitle}»: [tipo di ingaggio o modello di percorso]`,
        ),
      );
    } else {
      if (controls.hasFormFields || !controlsLoaded) {
        prompts.push(
          draftPrompt(
            "Compila in anteprima la posizione: [ruolo e stack], [assunzione interna / consulenza], con una breve Job Description",
          ),
        );
      }
      if (hasButton(controls, /genera con ai/i)) {
        prompts.push(
          sendPrompt("Genera la Job Description con AI dai campi inseriti"),
        );
      }
      prompts.push(
        sendPrompt("Mostrami le posizioni aperte per evitare duplicati"),
      );
    }
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.includes("/positions/") && pathname.endsWith("/edit")) {
    if (controls.formTitle) {
      prompts.push(
        sendPrompt(
          `Migliora la Job Description di «${controls.formTitle}» rendendola più chiara e sintetica`,
        ),
      );
      if (hasButton(controls, /genera con ai/i)) {
        prompts.push(
          sendPrompt(
            `Rigenera la Job Description con AI per «${controls.formTitle}»`,
          ),
        );
      }
      prompts.push(
        draftPrompt(
          `Aggiorna in anteprima i campi di «${controls.formTitle}»: [cosa modificare]`,
        ),
      );
    } else {
      if (controls.hasFormFields || !controlsLoaded) {
        prompts.push(
          sendPrompt(
            "Migliora la Job Description rendendola più chiara e sintetica",
          ),
        );
        prompts.push(
          draftPrompt("Aggiorna in anteprima i campi: [cosa modificare]"),
        );
      }
      if (hasButton(controls, /genera con ai/i)) {
        prompts.push(sendPrompt("Rigenera la Job Description con AI"));
      }
    }
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.includes("/positions/") && pathname.includes("/phases/")) {
    // The page opens to read: its fields appear after "Modifica"
    if (hasButton(controls, /^modifica$/i)) {
      prompts.push(
        draftPrompt("Modifica la preparazione di questa fase: [cosa cambiare]"),
      );
    }
    if (hasButton(controls, /proponi checklist e domande con ai/i)) {
      prompts.push(
        sendPrompt("Proponi checklist e domande con AI per questa fase"),
      );
    } else if (controls.hasFormFields || !controlsLoaded) {
      prompts.push(
        sendPrompt(
          "Suggerisci checklist e domande per questa fase in anteprima",
        ),
      );
    }
    prompts.push(
      sendPrompt(
        "Verifica cosa manca per completare la preparazione della fase",
      ),
    );
    if (hasButton(controls, /crea un esercizio/i)) {
      prompts.push(
        sendPrompt("Apri «Crea un esercizio» per questa fase"),
      );
    } else if (hasLink(controls, { label: /modifica l['’]esercizio/i })) {
      prompts.push(
        sendPrompt("Apri la modifica dell'esercizio di questa fase"),
      );
    }
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.includes("/positions/")) {
    prompts.push(
      sendPrompt(
        "Riassumi lo stato di questa posizione, delle fasi e delle candidature",
      ),
    );
    if (hasButton(controls, /associa candidati/i)) {
      prompts.push(sendPrompt("Associa candidati a questa posizione"));
    } else if (hasInactiveTab(controls, "Percorso")) {
      prompts.push(sendPrompt("Apri il tab Percorso"));
    } else if (hasInactiveTab(controls, "Candidati")) {
      prompts.push(sendPrompt("Apri il tab Candidati"));
    }
    if (hasButton(controls, /^pubblica$/i)) {
      prompts.push(sendPrompt("Pubblica la posizione"));
    } else if (hasLink(controls, { href: /\/edit$/ })) {
      prompts.push(sendPrompt("Apri la modifica della posizione"));
    }
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.endsWith("/positions")) {
    prompts.push(
      sendPrompt("Mostrami le posizioni aperte e quanti candidati hanno"),
    );
    if (hasButtonOrLink(controls, /nuova posizione/i)) {
      prompts.push(sendPrompt("Vai a creare una nuova posizione"));
    }
    prompts.push(
      sendPrompt("Cosa devo fare oggi? Riassumi le attività in sospeso"),
    );
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.includes("/exercises/") && pathname.endsWith("/edit")) {
    if (hasButton(controls, /genera.*ai/i)) {
      prompts.push(
        draftPrompt(
          "Genera con AI una domanda [Codice / Aperta / Scelta multipla / Scenario] su [argomento]",
        ),
      );
    }
    if (controls.formTitle) {
      prompts.push(
        sendPrompt(
          `Migliora il titolo di «${controls.formTitle}» in anteprima`,
        ),
      );
    } else if (controls.hasFormFields || !controlsLoaded) {
      prompts.push(
        draftPrompt(
          "Migliora questo esercizio in anteprima: [cosa modificare]",
        ),
      );
    }
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.includes("/exercises/")) {
    if (
      hasLink(controls, { href: /\/edit$/ }) ||
      hasButton(controls, /^modifica$/i)
    ) {
      prompts.push(sendPrompt("Vai a modificare questo esercizio"));
    }
    prompts.push(
      sendPrompt("Riassumi le domande e la struttura di questo esercizio"),
    );
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.endsWith("/exercises")) {
    if (hasButton(controls, /crea esercizio per una fase/i)) {
      prompts.push(
        sendPrompt("Apri «Crea esercizio per una fase»"),
      );
    } else {
      prompts.push(
        sendPrompt(
          "Quali fasi devo ancora preparare? Aprine una per creare l'esercizio",
        ),
      );
    }
    prompts.push(
      draftPrompt("Cerca un esercizio su [argomento o posizione]"),
    );
    prompts.push(
      sendPrompt("Cosa devo fare oggi? Riassumi le attività in sospeso"),
    );
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.endsWith("/candidates/new")) {
    if (controls.formTitle) {
      prompts.push(
        draftPrompt(
          `Completa in anteprima i campi per ${controls.formTitle}: [email, data di nascita o posizione]`,
        ),
      );
    } else if (controls.hasFormFields || !controlsLoaded) {
      prompts.push(
        draftPrompt(
          "Compila in anteprima i campi del candidato: [nome, cognome, email]",
        ),
      );
    }
    prompts.push(
      sendPrompt("Cosa devo fare oggi? Riassumi le attività in sospeso"),
    );
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.includes("/candidates/") && pathname.endsWith("/edit")) {
    if (controls.formTitle) {
      prompts.push(
        draftPrompt(
          `Aggiorna in anteprima i campi di ${controls.formTitle}: [cosa modificare]`,
        ),
      );
    } else if (controls.hasFormFields || !controlsLoaded) {
      prompts.push(
        draftPrompt(
          "Aggiorna in anteprima i campi del candidato: [cosa modificare]",
        ),
      );
    }
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.includes("/candidates/")) {
    prompts.push(
      sendPrompt("Riassumi il profilo e le candidature di questo candidato"),
    );
    if (hasButton(controls, NEW_RESUME_BUTTON)) prompts.push(newResumePrompt);
    if (hasButton(controls, /associa a una posizione/i)) {
      prompts.push(sendPrompt("Associa questo candidato a una posizione"));
    }
    if (
      hasLink(controls, { href: /\/edit$/ }) ||
      hasButton(controls, /^modifica$/i)
    ) {
      prompts.push(sendPrompt("Apri la modifica di questo candidato"));
    }
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.endsWith("/candidates")) {
    if (hasButtonOrLink(controls, /nuovo candidato/i)) {
      prompts.push(sendPrompt("Vai a creare un nuovo candidato"));
    }
    prompts.push(
      draftPrompt("Cerca un candidato per [nome o email]"),
    );
    prompts.push(
      sendPrompt("Mostrami le candidature in attesa nelle mie azioni"),
    );
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (
    pathname.endsWith("/presets/new") ||
    (pathname.includes("/presets/") && pathname.endsWith("/edit"))
  ) {
    if (controls.formTitle) {
      prompts.push(
        sendPrompt(
          `Completa in anteprima i campi del preset «${controls.formTitle}»`,
        ),
      );
    } else if (controls.hasFormFields || !controlsLoaded) {
      prompts.push(
        draftPrompt("Compila in anteprima un preset per [ruolo e livello]"),
      );
    }
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.includes("/presets")) {
    if (hasButtonOrLink(controls, /nuovo preset/i)) {
      prompts.push(sendPrompt("Vai a creare un nuovo preset"));
    }
    prompts.push(
      sendPrompt("Cosa devo fare oggi? Riassumi le attività in sospeso"),
    );
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.endsWith("/agenda")) {
    prompts.push(
      sendPrompt("Quali sessioni ho in programma questa settimana?"),
    );
    prompts.push(
      sendPrompt("Cosa devo fare oggi? Riassumi le attività in sospeso"),
    );
    return prompts.slice(0, MAX_PROMPTS);
  }

  prompts.push(
    sendPrompt("Cosa devo fare oggi? Riassumi le attività in sospeso"),
  );
  prompts.push(
    sendPrompt("Mostrami le posizioni aperte e quanti candidati hanno"),
  );
  if (hasButtonOrLink(controls, /nuova posizione/i)) {
    prompts.push(sendPrompt("Vai a creare una nuova posizione"));
  } else {
    prompts.push(
      sendPrompt("Quali sessioni ho in programma questa settimana?"),
    );
  }
  return prompts.slice(0, MAX_PROMPTS);
}

interface CompletedToolPart {
  name: string;
  output: Record<string, unknown>;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function extractCompletedTools(
  message: AssistantUIMessage,
): CompletedToolPart[] {
  const result: CompletedToolPart[] = [];
  for (const part of message.parts) {
    if (
      typeof part.type !== "string" ||
      (!part.type.startsWith("tool-") && part.type !== "dynamic-tool")
    ) {
      continue;
    }
    const toolPart = part as {
      type: string;
      toolName?: string;
      state?: string;
      output?: unknown;
    };
    if (toolPart.state !== "output-available") continue;
    const output = asRecord(toolPart.output);
    if (!output || typeof output.error === "string") continue;

    const name =
      part.type === "dynamic-tool"
        ? (toolPart.toolName ?? "")
        : part.type.replace(/^tool-/, "");
    if (!name) continue;
    result.push({ name, output });
  }
  return result;
}

function extractAskedPrompts(
  messages: readonly AssistantUIMessage[],
): Set<string> {
  const asked = new Set<string>();
  for (const message of messages) {
    if (message.role !== "user") continue;
    for (const part of message.parts) {
      if (part.type === "text") {
        const clean = part.text.split("\n\n[Modifiche manuali recenti")[0];
        const key = normalizeKey(clean);
        if (key) asked.add(key);
      }
    }
  }
  return asked;
}

function didTurnNavigate(tools: CompletedToolPart[]): boolean {
  return tools.some((tool) => {
    if (tool.name === "navigate") {
      return (
        tool.output.arrived !== false &&
        tool.output.alreadyOnPage !== true &&
        typeof tool.output.navigatedTo === "string"
      );
    }
    if (tool.name === "act") {
      return typeof tool.output.navigatedTo === "string";
    }
    return false;
  });
}

function pathMatchesCurrent(path: string | undefined, pathname: string): boolean {
  if (!path) return false;
  const cleanPath = path.split("?")[0];
  return cleanPath === pathname;
}

function buildToolDrivenPrompts(
  tools: CompletedToolPart[],
  pathname: string,
  controls: PageControlsSnapshot,
): PromptSuggestion[] {
  const candidates: PromptSuggestion[] = [];

  for (let i = tools.length - 1; i >= 0; i--) {
    const { name, output } = tools[i];

    if (name === "list_positions") {
      const data = asRecord(output.data);
      const positions = asArray(data?.positions)
        .map(asRecord)
        .filter((item): item is Record<string, unknown> => Boolean(item));

      const nonClosed = positions.filter((p) => p.status !== "closed");
      const prioritized = [
        ...nonClosed.filter((p) => p.isMine === true),
        ...nonClosed.filter((p) => p.isMine !== true),
        ...positions.filter((p) => p.status === "closed"),
      ];

      const primary = prioritized[0];
      if (primary) {
        const title = asString(primary.title);
        const path = asString(primary.path);
        if (title) {
          if (!pathMatchesCurrent(path, pathname)) {
            candidates.push(sendPrompt(`Apri la posizione «${title}»`));
          }
          candidates.push(
            sendPrompt(`Mostrami fasi e candidature di «${title}»`),
          );
        }
      }

      const second = prioritized.find((p) => p !== primary);
      if (second) {
        const title = asString(second.title);
        const path = asString(second.path);
        if (title && !pathMatchesCurrent(path, pathname)) {
          candidates.push(sendPrompt(`Apri la posizione «${title}»`));
        }
      }
      continue;
    }

    if (name === "action_center") {
      const actor = asString(output.actor);
      const queues = asArray(output.queues)
        .map(asRecord)
        .filter((item): item is Record<string, unknown> => Boolean(item));

      let addedItems = 0;
      for (const queue of queues) {
        const queueTitle = asString(queue.title);
        const items = asArray(queue.items)
          .map(asRecord)
          .filter((item): item is Record<string, unknown> => Boolean(item));

        for (const item of items) {
          if (addedItems >= 2) break;
          const itemTitle = asString(item.title);
          const itemPath = asString(item.path);
          if (!itemTitle || pathMatchesCurrent(itemPath, pathname)) continue;
          candidates.push(
            sendPrompt(
              queueTitle
                ? `Apri «${itemTitle}» (${queueTitle})`
                : `Apri «${itemTitle}»`,
            ),
          );
          addedItems++;
        }
        if (addedItems >= 2) break;
      }

      if (actor === "interviewer") {
        candidates.push(
          sendPrompt("Quali sessioni ho in programma questa settimana?"),
        );
      } else if (hasButtonOrLink(controls, /nuova posizione/i)) {
        candidates.push(sendPrompt("Vai a creare una nuova posizione"));
      } else {
        candidates.push(
          sendPrompt("Mostrami le posizioni aperte e quanti candidati hanno"),
        );
      }
      continue;
    }

    if (name === "get_position") {
      const data = asRecord(output.data);
      const position = asRecord(data?.position);
      const phases = asArray(data?.phases)
        .map(asRecord)
        .filter((item): item is Record<string, unknown> => Boolean(item));
      const applications = asArray(data?.applications)
        .map(asRecord)
        .filter((item): item is Record<string, unknown> => Boolean(item));

      const unpreparedPhase = phases.find((phase) => phase.prepared === false);
      if (unpreparedPhase) {
        const phaseName = asString(unpreparedPhase.name);
        if (phaseName) {
          candidates.push(
            sendPrompt(`Apri la fase «${phaseName}» da preparare`),
          );
        }
      }

      const priorityApp =
        applications.find((app) => app.finalPending === true) ?? applications[0];
      if (priorityApp) {
        const candidateName = asString(priorityApp.candidateName);
        if (candidateName) {
          candidates.push(
            sendPrompt(
              `Mostrami il dettaglio della candidatura di ${candidateName}`,
            ),
          );
        }
      }

      if (position?.status === "draft" && hasButton(controls, /^pubblica$/i)) {
        candidates.push(sendPrompt("Pubblica la posizione"));
      } else if (hasInactiveTab(controls, "Percorso")) {
        candidates.push(sendPrompt("Apri il tab Percorso"));
      }
      continue;
    }

    if (name === "list_sessions") {
      const data = asRecord(output.data);
      const sessions = asArray(data?.sessions)
        .map(asRecord)
        .filter((item): item is Record<string, unknown> => Boolean(item));

      const first = sessions[0];
      if (first) {
        const candidateName = asString(first.candidateName);
        const phaseName = asString(first.phaseName);
        const path = asString(first.path);
        if (candidateName) {
          if (!pathMatchesCurrent(path, pathname)) {
            candidates.push(
              sendPrompt(
                phaseName
                  ? `Apri la sessione di ${candidateName} (${phaseName})`
                  : `Apri la sessione di ${candidateName}`,
              ),
            );
          }
          candidates.push(
            sendPrompt(
              `Mostrami la preparazione della sessione di ${candidateName}`,
            ),
          );
        }
      }

      const second = sessions[1];
      if (second) {
        const candidateName = asString(second.candidateName);
        const phaseName = asString(second.phaseName);
        const path = asString(second.path);
        if (candidateName && !pathMatchesCurrent(path, pathname)) {
          candidates.push(
            sendPrompt(
              phaseName
                ? `Apri la sessione di ${candidateName} (${phaseName})`
                : `Apri la sessione di ${candidateName}`,
            ),
          );
        }
      }
      continue;
    }

    if (name === "get_application") {
      const data = asRecord(output.data);
      const application = asRecord(data?.application);
      const phases = asArray(application?.phases)
        .map(asRecord)
        .filter((item): item is Record<string, unknown> => Boolean(item));
      const mySessions = asArray(application?.mySessions)
        .map(asRecord)
        .filter((item): item is Record<string, unknown> => Boolean(item));

      const firstMySession = mySessions.find(
        (s) => !pathMatchesCurrent(asString(s.path), pathname),
      );
      if (firstMySession) {
        const phaseName = asString(firstMySession.phaseName);
        candidates.push(
          sendPrompt(
            phaseName
              ? `Apri la mia sessione (${phaseName})`
              : "Apri la mia sessione",
          ),
        );
      }

      for (const phase of phases) {
        const phaseName = asString(phase.name);
        const sessions = asArray(phase.sessions)
          .map(asRecord)
          .filter((item): item is Record<string, unknown> => Boolean(item));
        const openSession = sessions.find(
          (s) => !pathMatchesCurrent(asString(s.path), pathname),
        );
        if (openSession && phaseName) {
          candidates.push(
            sendPrompt(`Apri la sessione della fase «${phaseName}»`),
          );
          break;
        }
      }

      const unpreparedPhase = phases.find((p) => p.prepared === false);
      if (unpreparedPhase) {
        const phaseName = asString(unpreparedPhase.name);
        if (phaseName) {
          candidates.push(
            sendPrompt(`Apri la fase «${phaseName}» da preparare`),
          );
        }
      }

      if (hasButtonOrLink(controls, /pianifica sessione/i)) {
        candidates.push(sendPrompt("Apri la pianificazione della sessione"));
      } else if (
        application?.decisionRecorded === false &&
        hasLink(controls, { href: /\/decision$/ })
      ) {
        candidates.push(sendPrompt("Apri la sezione Decisione"));
      }
      continue;
    }

    if (name === "get_session") {
      const data = asRecord(output.data);
      const session = asRecord(data?.session);
      if (
        session?.editableQuestions === true &&
        hasButton(controls, /genera dal cv/i)
      ) {
        candidates.push(
          sendPrompt("Proponi una domanda personalizzata dal CV del candidato"),
        );
      }
      if (hasButton(controls, /copia riepilogo/i)) {
        candidates.push(
          sendPrompt("Copia il riepilogo della sessione negli appunti"),
        );
      }
      const isLiveNow =
        hasLink(controls, { label: /apri la sessione live/i }) ||
        hasButton(controls, /termina la sessione/i);
      if (isLiveNow && hasLink(controls, { href: /\/live$/ })) {
        candidates.push(sendPrompt("Apri la modalità live della sessione"));
      } else if (hasLink(controls, { href: /\/feedback$/ })) {
        candidates.push(
          sendPrompt("Apri il modulo di riscontro per questa sessione"),
        );
      } else if (hasLink(controls, { href: /\/live$/ })) {
        candidates.push(sendPrompt("Apri la modalità live della sessione"));
      }
      continue;
    }
  }

  return candidates;
}

function finalizePrompts(
  candidates: PromptSuggestion[],
  askedPrompts: Set<string>,
): PromptSuggestion[] {
  const unique: PromptSuggestion[] = [];
  const seen = new Set<string>();
  for (const raw of candidates) {
    const prompt = normalizeText(raw.prompt);
    if (!prompt) continue;
    const key = normalizeKey(prompt);
    if (seen.has(key) || askedPrompts.has(key)) continue;
    seen.add(key);
    unique.push({ prompt, mode: raw.mode });
    if (unique.length >= MAX_PROMPTS) break;
  }
  return unique;
}

/**
 * Deterministically computes 1–3 context-aware follow-up prompts after an
 * assistant answer finishes, grounded strictly in completed tool outputs and
 * live interactive controls mounted on the current page.
 */
export function buildFollowUpPrompts({
  pathname,
  messages,
  staged,
  pageControls,
  navigatedSinceLastTurn,
}: BuildFollowUpParams): FollowUpResult {
  if (messages.length === 0) {
    return { heading: "", prompts: [] };
  }

  const lastMessage = messages[messages.length - 1];
  if (!lastMessage || lastMessage.role !== "assistant") {
    return { heading: "", prompts: [] };
  }

  const askedPrompts = extractAskedPrompts(messages);
  const completedTools = extractCompletedTools(lastMessage);
  const landedOnNewPage =
    navigatedSinceLastTurn || didTurnNavigate(completedTools);

  if (staged && !landedOnNewPage) {
    const stagedCandidates: PromptSuggestion[] = [];
    const autosaved = savesByItself(pathname);
    if (pageControls.hasFormFields) {
      stagedCandidates.push(
        sendPrompt(
          autosaved
            ? "Rendi i testi compilati più sintetici"
            : "Rendi i testi compilati più sintetici in anteprima",
        ),
      );
      stagedCandidates.push(
        draftPrompt(
          autosaved
            ? "Modifica i testi compilati: [cosa cambiare]"
            : "Modifica l'anteprima: [cosa cambiare]",
        ),
      );
    }
    if (pageControls.submitLabel) {
      stagedCandidates.push(
        sendPrompt(`Conferma i valori e premi «${pageControls.submitLabel}»`),
      );
    }
    stagedCandidates.push(...getVerifiedQuickPrompts(pathname, pageControls));
    return {
      heading: autosaved
        ? "Prossimi passi sulla bozza"
        : "Prossimi passi sull'anteprima",
      prompts: finalizePrompts(stagedCandidates, askedPrompts),
    };
  }

  if (landedOnNewPage) {
    const pageCandidates = [
      ...getVerifiedQuickPrompts(pathname, pageControls),
      ...buildToolDrivenPrompts(completedTools, pathname, pageControls),
    ];
    return {
      heading: "Prossimi passi su questa pagina",
      prompts: finalizePrompts(pageCandidates, askedPrompts),
    };
  }

  const toolCandidates = buildToolDrivenPrompts(
    completedTools,
    pathname,
    pageControls,
  );
  const combined = [
    ...toolCandidates,
    ...getVerifiedQuickPrompts(pathname, pageControls),
  ];

  return {
    heading: "Prossimi passi",
    prompts: finalizePrompts(combined, askedPrompts),
  };
}
