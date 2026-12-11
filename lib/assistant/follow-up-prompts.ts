import type { AssistantUIMessage } from "@/lib/assistant/message-metadata";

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
}

export const EMPTY_PAGE_CONTROLS: PageControlsSnapshot = {
  buttons: [],
  tabs: [],
  links: [],
  hasFormFields: false,
};

export interface FollowUpResult {
  heading: string;
  prompts: string[];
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
const DESTRUCTIVE_LABEL_RE = /\b(elimina|rimuovi|cancella|scarta|annulla)\b/i;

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

/**
 * Reads the currently mounted, enabled interactive controls on the active
 * dashboard page so follow-up suggestions only reference actions that are
 * genuinely available for the current user and entity state.
 */
export function readPageControls(
  agentSnapshot?: ReadonlyArray<{
    component?: string;
    label?: string;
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
  const links: PageLinkInfo[] = [];
  const seenLinks = new Set<string>();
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
      btn.type === "submit" &&
      !DESTRUCTIVE_LABEL_RE.test(label)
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

  for (const anchor of root.querySelectorAll("a[href]")) {
    if (isHiddenOrAgentExcluded(anchor) || isDisabledControl(anchor)) continue;
    const rawHref = anchor.getAttribute("href") ?? "";
    if (!rawHref.startsWith("/dashboard")) continue;
    const label = labelOfElement(anchor);
    const linkKey = `${rawHref}|${normalizeKey(label)}`;
    if (seenLinks.has(linkKey)) continue;
    seenLinks.add(linkKey);
    links.push({ label, href: rawHref });
  }

  let hasFormFields = false;
  for (const field of root.querySelectorAll(
    'form input:not([type="hidden"]):not([type="search"]), form textarea, form select, form [role="combobox"]',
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

  return {
    buttons: Array.from(buttonSet.values()),
    tabs: Array.from(tabSet.values()),
    activeTab,
    links,
    hasFormFields,
    submitLabel,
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
 * live controls mounted on the page so unavailable or unauthorized actions are
 * never suggested.
 */
export function getVerifiedQuickPrompts(
  pathname: string,
  controls: PageControlsSnapshot,
): string[] {
  const prompts: string[] = [];
  const controlsLoaded = hasAnyControls(controls);

  if (pathname.includes("/sessions/") && pathname.endsWith("/feedback")) {
    if (controls.hasFormFields || !controlsLoaded) {
      prompts.push(
        "Compila il riscontro in anteprima: buon livello React, da approfondire SQL, valutazione positiva",
      );
    }
    prompts.push(
      "Riassumi la preparazione della sessione prima di scrivere il riscontro",
    );
    if (hasButton(controls, /salva bozza/i)) {
      prompts.push("Salva il riscontro come bozza");
    }
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.includes("/sessions/") && pathname.endsWith("/live")) {
    prompts.push("Riassumi checklist, domande e dettagli di questa sessione");
    if (hasLink(controls, { href: /\/feedback$/ })) {
      prompts.push("Apri il modulo di riscontro per questa sessione");
    }
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.includes("/sessions/")) {
    prompts.push("Riassumi checklist, domande e dettagli di questa sessione");
    if (hasButton(controls, /aggiungi domanda/i)) {
      prompts.push("Proponi una domanda personalizzata dal CV del candidato");
    }
    if (hasButton(controls, /copia riepilogo/i)) {
      prompts.push("Copia il riepilogo della sessione negli appunti");
    }
    if (hasLink(controls, { href: /\/feedback$/ })) {
      prompts.push("Apri il modulo di riscontro per questa sessione");
    } else if (hasLink(controls, { href: /\/live$/ })) {
      prompts.push("Apri la modalità live della sessione");
    }
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.includes("/applications/") && pathname.endsWith("/decision")) {
    prompts.push("Riassumi i riscontri della candidatura prima della decisione");
    if (controls.hasFormFields || !controlsLoaded) {
      prompts.push(
        "Proponi una motivazione per la decisione finale in anteprima",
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
        "Imposta data, durata e intervistatori per questa sessione in anteprima",
      );
    }
    prompts.push("Verifica i dettagli della candidatura prima di pianificare");
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.includes("/applications/")) {
    prompts.push("Riassumi il percorso e i riscontri di questa candidatura");
    prompts.push("Cosa manca per avanzare questo candidato?");
    if (hasButtonOrLink(controls, /pianifica sessione/i)) {
      prompts.push("Apri la pianificazione della sessione");
    } else if (
      hasLink(controls, { href: /\/decision$/ }) ||
      hasInactiveTab(controls, "Decisione")
    ) {
      prompts.push("Apri la sezione Decisione");
    }
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.endsWith("/positions/new")) {
    if (controls.hasFormFields || !controlsLoaded) {
      prompts.push(
        "Compila in anteprima: Senior Frontend React/Next.js, assunzione interna, con una breve Job Description",
      );
      prompts.push(
        "Suggerisci titolo e descrizione per un profilo Backend Node/PostgreSQL",
      );
    }
    if (hasButton(controls, /genera con ai/i)) {
      prompts.push("Genera la Job Description con AI dai campi inseriti");
    }
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.includes("/positions/") && pathname.endsWith("/edit")) {
    if (controls.hasFormFields || !controlsLoaded) {
      prompts.push(
        "Migliora la Job Description rendendola più chiara e sintetica",
      );
      prompts.push("Aggiorna competenze e livello di esperienza in anteprima");
    }
    if (hasButton(controls, /genera con ai/i)) {
      prompts.push("Rigenera la Job Description con AI");
    }
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.includes("/positions/") && pathname.includes("/phases/")) {
    if (controls.hasFormFields || !controlsLoaded) {
      prompts.push("Suggerisci checklist e domande per questa fase in anteprima");
    }
    prompts.push(
      "Verifica cosa manca per completare la preparazione della fase",
    );
    if (hasButton(controls, /crea un esercizio/i)) {
      prompts.push("Apri la creazione di un nuovo esercizio per questa fase");
    } else if (hasLink(controls, { label: /modifica l['’]esercizio/i })) {
      prompts.push("Apri la modifica dell'esercizio di questa fase");
    }
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.includes("/positions/")) {
    prompts.push(
      "Riassumi lo stato di questa posizione, delle fasi e delle candidature",
    );
    if (hasInactiveTab(controls, "Percorso")) {
      prompts.push("Apri il tab Percorso");
    } else if (hasInactiveTab(controls, "Candidature")) {
      prompts.push("Apri il tab Candidature");
    }
    if (hasButton(controls, /^pubblica$/i)) {
      prompts.push("Pubblica la posizione");
    } else if (hasLink(controls, { href: /\/edit$/ })) {
      prompts.push("Apri la modifica della posizione");
    }
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.endsWith("/positions")) {
    prompts.push("Mostrami le posizioni aperte e quanti candidati hanno");
    if (hasButtonOrLink(controls, /nuova posizione/i)) {
      prompts.push("Vai a creare una nuova posizione");
    }
    prompts.push("Cosa devo fare oggi? Riassumi le attività in sospeso");
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.includes("/exercises/") && pathname.endsWith("/edit")) {
    if (hasButton(controls, /genera.*ai/i)) {
      prompts.push("Genera con AI una domanda snippet di codice su TypeScript");
    }
    if (controls.hasFormFields || !controlsLoaded) {
      prompts.push("Migliora titolo e descrizione dell'esercizio in anteprima");
    }
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.includes("/exercises/")) {
    if (
      hasLink(controls, { href: /\/edit$/ }) ||
      hasButton(controls, /^modifica$/i)
    ) {
      prompts.push("Vai a modificare questo esercizio");
    }
    prompts.push("Riassumi le domande e la struttura di questo esercizio");
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.endsWith("/exercises")) {
    prompts.push(
      "Quali fasi devo ancora preparare? Aprine una per creare l'esercizio",
    );
    prompts.push("Cosa devo fare oggi? Riassumi le attività in sospeso");
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.endsWith("/candidates/new")) {
    if (controls.hasFormFields || !controlsLoaded) {
      prompts.push(
        "Compila in anteprima i campi visibili di questa scheda candidato",
      );
    }
    prompts.push("Cosa devo fare oggi? Riassumi le attività in sospeso");
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.includes("/candidates/") && pathname.endsWith("/edit")) {
    if (controls.hasFormFields || !controlsLoaded) {
      prompts.push(
        "Aggiorna in anteprima i campi visibili di questo candidato",
      );
    }
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.includes("/candidates/")) {
    if (
      hasLink(controls, { href: /\/edit$/ }) ||
      hasButton(controls, /^modifica$/i)
    ) {
      prompts.push("Apri la modifica di questo candidato");
    }
    prompts.push("Cosa devo fare oggi? Riassumi le attività in sospeso");
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.endsWith("/candidates")) {
    if (hasButtonOrLink(controls, /nuovo candidato/i)) {
      prompts.push("Vai a creare un nuovo candidato");
    }
    prompts.push("Mostrami le candidature in attesa nelle mie azioni");
    prompts.push("Mostrami le posizioni aperte e quanti candidati hanno");
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (
    pathname.endsWith("/presets/new") ||
    (pathname.includes("/presets/") && pathname.endsWith("/edit"))
  ) {
    if (controls.hasFormFields || !controlsLoaded) {
      prompts.push("Compila in anteprima un preset per colloquio tecnico Senior");
    }
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.includes("/presets")) {
    if (hasButtonOrLink(controls, /nuovo preset/i)) {
      prompts.push("Vai a creare un nuovo preset");
    }
    prompts.push("Cosa devo fare oggi? Riassumi le attività in sospeso");
    return prompts.slice(0, MAX_PROMPTS);
  }

  if (pathname.endsWith("/agenda")) {
    prompts.push("Quali colloqui ho in programma questa settimana?");
    prompts.push("Cosa devo fare oggi? Riassumi le attività in sospeso");
    return prompts.slice(0, MAX_PROMPTS);
  }

  prompts.push("Cosa devo fare oggi? Riassumi le attività in sospeso");
  prompts.push("Mostrami le posizioni aperte e quanti candidati hanno");
  if (hasButtonOrLink(controls, /nuova posizione/i)) {
    prompts.push("Vai a creare una nuova posizione");
  } else {
    prompts.push("Quali colloqui ho in programma questa settimana?");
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
): string[] {
  const candidates: string[] = [];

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
            candidates.push(`Apri la posizione «${title}»`);
          }
          candidates.push(`Mostrami fasi e candidature di «${title}»`);
        }
      }

      const second = prioritized.find((p) => p !== primary);
      if (second) {
        const title = asString(second.title);
        const path = asString(second.path);
        if (title && !pathMatchesCurrent(path, pathname)) {
          candidates.push(`Apri la posizione «${title}»`);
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
            queueTitle
              ? `Apri «${itemTitle}» (${queueTitle})`
              : `Apri «${itemTitle}»`,
          );
          addedItems++;
        }
        if (addedItems >= 2) break;
      }

      if (actor === "interviewer") {
        candidates.push("Quali colloqui ho in programma questa settimana?");
      } else if (hasButtonOrLink(controls, /nuova posizione/i)) {
        candidates.push("Vai a creare una nuova posizione");
      } else {
        candidates.push("Mostrami le posizioni aperte e quanti candidati hanno");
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
          candidates.push(`Apri la fase «${phaseName}» da preparare`);
        }
      }

      const priorityApp =
        applications.find((app) => app.finalPending === true) ?? applications[0];
      if (priorityApp) {
        const candidateName = asString(priorityApp.candidateName);
        if (candidateName) {
          candidates.push(
            `Mostrami il dettaglio della candidatura di ${candidateName}`,
          );
        }
      }

      if (position?.status === "draft" && hasButton(controls, /^pubblica$/i)) {
        candidates.push("Pubblica la posizione");
      } else if (hasInactiveTab(controls, "Percorso")) {
        candidates.push("Apri il tab Percorso");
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
              phaseName
                ? `Apri la sessione di ${candidateName} (${phaseName})`
                : `Apri la sessione di ${candidateName}`,
            );
          }
          candidates.push(
            `Mostrami la preparazione della sessione di ${candidateName}`,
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
            phaseName
              ? `Apri la sessione di ${candidateName} (${phaseName})`
              : `Apri la sessione di ${candidateName}`,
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
          phaseName
            ? `Apri la mia sessione (${phaseName})`
            : "Apri la mia sessione",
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
          candidates.push(`Apri la sessione della fase «${phaseName}»`);
          break;
        }
      }

      const unpreparedPhase = phases.find((p) => p.prepared === false);
      if (unpreparedPhase) {
        const phaseName = asString(unpreparedPhase.name);
        if (phaseName) {
          candidates.push(`Apri la fase «${phaseName}» da preparare`);
        }
      }

      if (hasButtonOrLink(controls, /pianifica sessione/i)) {
        candidates.push("Apri la pianificazione della sessione");
      } else if (
        application?.decisionRecorded === false &&
        (hasLink(controls, { href: /\/decision$/ }) ||
          hasInactiveTab(controls, "Decisione"))
      ) {
        candidates.push("Apri la sezione Decisione");
      }
      continue;
    }

    if (name === "get_session") {
      const data = asRecord(output.data);
      const session = asRecord(data?.session);
      if (
        session?.editableQuestions === true &&
        hasButton(controls, /aggiungi domanda/i)
      ) {
        candidates.push("Proponi una domanda personalizzata dal CV del candidato");
      }
      if (hasButton(controls, /copia riepilogo/i)) {
        candidates.push("Copia il riepilogo della sessione negli appunti");
      }
      if (hasLink(controls, { href: /\/feedback$/ })) {
        candidates.push("Apri il modulo di riscontro per questa sessione");
      } else if (hasLink(controls, { href: /\/live$/ })) {
        candidates.push("Apri la modalità live della sessione");
      }
      continue;
    }
  }

  return candidates;
}

function finalizePrompts(
  candidates: string[],
  askedPrompts: Set<string>,
): string[] {
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const raw of candidates) {
    const prompt = normalizeText(raw);
    if (!prompt) continue;
    const key = normalizeKey(prompt);
    if (seen.has(key) || askedPrompts.has(key)) continue;
    seen.add(key);
    unique.push(prompt);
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
    const stagedCandidates: string[] = [];
    if (pageControls.hasFormFields) {
      stagedCandidates.push(
        "Rendi i testi compilati più sintetici in anteprima",
      );
    }
    if (pageControls.submitLabel) {
      stagedCandidates.push(
        `Conferma i valori e premi «${pageControls.submitLabel}»`,
      );
    }
    stagedCandidates.push(...getVerifiedQuickPrompts(pathname, pageControls));
    return {
      heading: "Prossimi passi sull'anteprima",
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
