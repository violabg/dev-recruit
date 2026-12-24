/**
 * Short Italian descriptions of what an assistant tool call asked for and what
 * it returned, for the step badges of the in-app assistant.
 */

import { formatDayMonth } from "@/lib/utils/dates";

const MAX_TEXT = 140;

const SESSION_STATUS_LABELS: Record<string, string> = {
  active: "attive",
  scheduled: "pianificate",
  in_progress: "in corso",
  completed: "concluse",
  cancelled: "annullate",
  no_show: "non presentati",
  all: "tutte",
};

const APPLICATION_STAGE_LABELS: Record<string, string> = {
  all: "tutte",
  triage: "triage",
  in_phases: "in selezione",
  hired: "assunti",
  engaged: "ingaggiati",
  rejected: "scartati",
};

const POSITION_STATUS: Record<string, string> = {
  draft: "bozze",
  open: "aperte",
  closed: "chiuse",
  all: "tutte",
};

const ACT_VERBS: Record<string, string> = {
  fill: "Compila",
  type: "Compila",
  set: "Imposta",
  clear: "Svuota",
  press: "Premi",
  click: "Premi",
  select: "Seleziona",
  check: "Spunta",
  uncheck: "Togli spunta",
  toggle: "Cambia",
  open: "Apri",
  close: "Chiudi",
  focus: "Seleziona",
};

function record(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function shorten(value: string): string {
  const firstLine = value.split("\n").find((line) => line.trim()) ?? value;
  const clean = firstLine.replace(/[*_`#]/g, "").trim();
  return clean.length > MAX_TEXT ? `${clean.slice(0, MAX_TEXT - 1)}…` : clean;
}

function formatDay(value: unknown): string | undefined {
  const raw = text(value);
  if (!raw) return undefined;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return formatDayMonth(date);
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** What the tool call asked for, or null when its input says nothing useful. */
export function describeToolInput(name: string, input: unknown): string | null {
  const args = record(input);

  switch (name) {
    case "list_positions": {
      const parts: string[] = [];
      if (args.mineOnly === true) parts.push("solo le mie");
      const status = text(args.status);
      if (status) parts.push(POSITION_STATUS[status] ?? status);
      const search = text(args.search);
      if (search) parts.push(`"${search}"`);
      return parts.length > 0 ? parts.join(" · ") : null;
    }
    case "list_sessions": {
      const parts: string[] = [];
      if (args.mineOnly === true) parts.push("solo le mie");
      const status = text(args.status);
      if (status && status !== "active") {
        parts.push(SESSION_STATUS_LABELS[status] ?? status);
      }
      const from = formatDay(args.from);
      const to = formatDay(args.to);
      if (from && to) parts.push(`dal ${from} al ${to}`);
      else if (from) parts.push(`dal ${from}`);
      else if (to) parts.push(`fino al ${to}`);
      return parts.length > 0 ? parts.join(" · ") : null;
    }
    case "list_applications": {
      const parts: string[] = [];
      const stage = text(args.stage);
      if (stage && stage !== "all") {
        parts.push(APPLICATION_STAGE_LABELS[stage] ?? stage);
      }
      const search = text(args.search);
      if (search) parts.push(`"${search}"`);
      return parts.length > 0 ? parts.join(" · ") : null;
    }
    case "list_exercises": {
      const parts: string[] = [];
      const level = text(args.experienceLevel);
      if (level) parts.push(level);
      const search = text(args.search);
      if (search) parts.push(`"${search}"`);
      return parts.length > 0 ? parts.join(" · ") : null;
    }
    case "list_presets": {
      const search = text(args.search);
      return search ? `"${search}"` : null;
    }
    case "search_candidates": {
      const search = text(args.search);
      return search ? `"${search}"` : null;
    }
    case "list_users": {
      const parts: string[] = [];
      const actor = text(args.actor);
      if (actor && actor !== "all") {
        const label =
          actor === "owner"
            ? "responsabili"
            : actor === "interviewer"
              ? "intervistatori"
              : actor === "admin"
                ? "amministratori"
                : actor;
        parts.push(label);
      }
      const search = text(args.search);
      if (search) parts.push(`"${search}"`);
      return parts.length > 0 ? parts.join(" · ") : null;
    }
    case "list_reference_data": {
      const search = text(args.search);
      return search ? `"${search}"` : null;
    }
    case "propose_plan": {
      const title = text(args.title);
      return title ? shorten(title) : null;
    }
    case "navigate":
      return text(args.path) ?? null;
    case "query": {
      const query = text(args.text);
      return query ? `"${query}"` : null;
    }
    case "act": {
      const steps = Array.isArray(args.steps) ? args.steps.map(record) : [];
      const groups = new Map<string, string[]>();
      for (const step of steps) {
        const action = text(step.action);
        const ref = text(step.ref);
        if (!action || !ref) continue;
        const verb = ACT_VERBS[action] ?? action;
        const refs = groups.get(verb) ?? [];
        if (!refs.includes(ref)) refs.push(ref);
        groups.set(verb, refs);
      }
      if (groups.size === 0) return null;
      return [...groups]
        .map(([verb, refs]) => `${verb}: ${refs.join(", ")}`)
        .join(" · ");
    }
    case "stageSuggestions": {
      const summary = text(args.summary);
      if (summary) return shorten(summary);
      const changes = Array.isArray(args.changes) ? args.changes.map(record) : [];
      const refs = changes.map((change) => text(change.ref)).filter(Boolean);
      return refs.length > 0 ? `Campi: ${refs.join(", ")}` : null;
    }
    default:
      return null;
  }
}

export type ToolOutcome = { text: string; failed: boolean };

/** What the tool call returned, or null while there is nothing to tell. */
export function describeToolOutput(
  name: string,
  state: string | undefined,
  output: unknown,
  errorText?: string,
): ToolOutcome | null {
  if (state === "output-error") {
    return { text: shorten(errorText ?? "Passaggio non riuscito"), failed: true };
  }
  if (state !== "output-available") return null;

  const result = record(output);
  const error = text(result.error) ?? text(record(result.error).message);
  if (error) return { text: shorten(error), failed: true };

  switch (name) {
    case "snapshot": {
      if (Array.isArray(output)) {
        return {
          text: `${plural(output.length, "controllo letto", "controlli letti")} nella pagina`,
          failed: false,
        };
      }
      const controls = Array.isArray(result.controls) ? result.controls : null;
      const links = Array.isArray(result.links) ? result.links : [];
      if (controls) {
        const parts = [
          plural(controls.length, "controllo letto", "controlli letti"),
        ];
        if (links.length > 0) {
          parts.push(`${links.length} link`);
        }
        return { text: `${parts.join(" e ")} nella pagina`, failed: false };
      }
      return null;
    }
    case "query":
      return Array.isArray(output)
        ? { text: plural(output.length, "risultato", "risultati"), failed: false }
        : null;
    case "act": {
      const steps = Array.isArray(result.steps) ? result.steps.map(record) : [];
      const changed = steps.filter(
        (step) => Array.isArray(step.changes) && step.changes.length > 0,
      ).length;
      const navigatedTo = text(result.navigatedTo);
      const parts = [
        changed > 0
          ? plural(changed, "controllo modificato", "controlli modificati")
          : `${plural(steps.length, "azione eseguita", "azioni eseguite")}`,
      ];
      if (navigatedTo) parts.push(`ora su ${navigatedTo}`);
      return { text: parts.join(" · "), failed: false };
    }
    case "stageSuggestions": {
      const count = typeof result.appliedCount === "number" ? result.appliedCount : 0;
      return result.ok === false || count === 0
        ? { text: "Nessun campo compilato", failed: true }
        : {
            text: `${plural(count, "campo", "campi")} ${result.savedInDraft === true ? "nella bozza" : "in anteprima"}`,
            failed: false,
          };
    }
    case "navigate": {
      const destination = text(result.navigatedTo) ?? "";
      if (result.alreadyOnPage === true) {
        return { text: `Già su ${destination}`, failed: false };
      }
      return result.arrived === false
        ? { text: `Pagina non raggiunta (ancora su ${destination})`, failed: true }
        : { text: `Aperta ${destination}`, failed: false };
    }
    case "action_center": {
      const queues = Array.isArray(result.queues) ? result.queues.map(record) : [];
      const total = queues.reduce(
        (sum, queue) => sum + (typeof queue.count === "number" ? queue.count : 0),
        0,
      );
      return {
        text:
          total === 0
            ? "Nessuna attività in sospeso"
            : `${plural(total, "attività", "attività")} in ${plural(queues.length, "elenco", "elenchi")}`,
        failed: false,
      };
    }
    case "list_positions": {
      const data = record(result.data);
      const shown = Array.isArray(data.positions) ? data.positions.length : 0;
      const total = typeof data.totalCount === "number" ? data.totalCount : shown;
      return {
        text:
          total > shown
            ? `${plural(total, "posizione trovata", "posizioni trovate")} (${shown} mostrate)`
            : plural(total, "posizione trovata", "posizioni trovate"),
        failed: false,
      };
    }
    case "list_sessions": {
      const data = record(result.data);
      const count = Array.isArray(data.sessions) ? data.sessions.length : 0;
      return { text: plural(count, "sessione trovata", "sessioni trovate"), failed: false };
    }
    case "list_applications": {
      const data = record(result.data);
      const shown = Array.isArray(data.applications) ? data.applications.length : 0;
      const total = typeof data.totalCount === "number" ? data.totalCount : shown;
      return {
        text:
          total > shown
            ? `${plural(total, "candidatura trovata", "candidature trovate")} (${shown} mostrate)`
            : plural(total, "candidatura trovata", "candidature trovate"),
        failed: false,
      };
    }
    case "list_exercises": {
      const data = record(result.data);
      const shown = Array.isArray(data.exercises) ? data.exercises.length : 0;
      const total = typeof data.totalCount === "number" ? data.totalCount : shown;
      return {
        text:
          total > shown
            ? `${plural(total, "esercizio trovato", "esercizi trovati")} (${shown} mostrati)`
            : plural(total, "esercizio trovato", "esercizi trovati"),
        failed: false,
      };
    }
    case "list_presets": {
      const data = record(result.data);
      const shown = Array.isArray(data.presets) ? data.presets.length : 0;
      const total = typeof data.totalCount === "number" ? data.totalCount : shown;
      return {
        text:
          total > shown
            ? `${plural(total, "preset trovato", "preset trovati")} (${shown} mostrati)`
            : plural(total, "preset trovato", "preset trovati"),
        failed: false,
      };
    }
    case "list_reasons": {
      const data = record(result.data);
      const count = Array.isArray(data.reasons) ? data.reasons.length : 0;
      return { text: plural(count, "motivo trovato", "motivi trovati"), failed: false };
    }
    case "search_candidates": {
      const data = record(result.data);
      const shown = Array.isArray(data.candidates) ? data.candidates.length : 0;
      const total = typeof data.totalCount === "number" ? data.totalCount : shown;
      return {
        text:
          total > shown
            ? `${plural(total, "candidato trovato", "candidati trovati")} (${shown} mostrati)`
            : plural(total, "candidato trovato", "candidati trovati"),
        failed: false,
      };
    }
    case "list_users": {
      const data = record(result.data);
      const shown = Array.isArray(data.users) ? data.users.length : 0;
      const total = typeof data.totalCount === "number" ? data.totalCount : shown;
      return {
        text:
          total > shown
            ? `${plural(total, "utente trovato", "utenti trovati")} (${shown} mostrati)`
            : plural(total, "utente trovato", "utenti trovati"),
        failed: false,
      };
    }
    case "list_path_templates": {
      const data = record(result.data);
      const count = Array.isArray(data.templates) ? data.templates.length : 0;
      return {
        text: plural(count, "modello trovato", "modelli trovati"),
        failed: false,
      };
    }
    case "propose_plan": {
      const plan = record(result.plan);
      const steps = Array.isArray(plan.steps) ? plan.steps : [];
      return {
        text: `Piano pronto (${plural(steps.length, "passaggio", "passaggi")})`,
        failed: false,
      };
    }
    default: {
      const summary = text(result.summary);
      return summary ? { text: shorten(summary), failed: false } : null;
    }
  }
}
