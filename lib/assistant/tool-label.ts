/**
 * What the assistant's panel calls its tools, and what it says while one of
 * them is running.
 */

import type { ChatStatus } from "ai";
import type { AssistantUIMessage } from "./message-metadata";
import { ASSISTANT_PLAN_TOOL_NAME } from "./tool-names";

export function toolLabel(name: string): string {
  switch (name) {
    case "snapshot":
      return "Lettura pagina";
    case "query":
      return "Ricerca opzioni";
    case "act":
      return "Azione UI";
    case "stageSuggestions":
      return "Anteprima suggerimenti";
    case "navigate":
      return "Navigazione";
    case "action_center":
      return "Attività in sospeso";
    case "list_positions":
      return "Ricerca posizioni";
    case "get_position":
      return "Dettaglio posizione";
    case "get_phase_preparation":
      return "Preparazione fase";
    case "list_applications":
      return "Ricerca candidature";
    case "get_application":
      return "Dettaglio candidatura";
    case "list_sessions":
      return "Ricerca sessioni";
    case "get_session":
      return "Dettaglio sessione";
    case "get_session_feedback":
      return "Stato riscontro";
    case "search_candidates":
      return "Ricerca candidati";
    case "get_candidate":
      return "Dettaglio candidato";
    case "list_exercises":
      return "Ricerca esercizi";
    case "get_exercise":
      return "Dettaglio esercizio";
    case "list_presets":
      return "Elenco preset";
    case "list_reasons":
      return "Elenco motivi";
    case "list_users":
      return "Ricerca utenti";
    case "list_path_templates":
      return "Modelli di percorso";
    case "list_reference_data":
      return "Dati di riferimento";
    case ASSISTANT_PLAN_TOOL_NAME:
      return "Piano operativo";
    default:
      return name;
  }
}

/** The tool a message part calls; null for text, reasoning and the rest */
export function toolNameOf(
  part: AssistantUIMessage["parts"][number],
): string | null {
  if (part.type === "dynamic-tool") return part.toolName;
  return part.type.startsWith("tool-") ? part.type.replace(/^tool-/, "") : null;
}

/** The line shown while the assistant works; null when the reply itself is streaming */
export function busyLabelOf(
  messages: AssistantUIMessage[],
  status: ChatStatus,
  isNavigating: boolean,
): string | null {
  if (isNavigating) return "Apertura pagina in corso...";
  const lastMessage = messages[messages.length - 1];
  if (lastMessage?.role === "assistant") {
    // Reply text or reasoning streaming in is its own progress indicator.
    const lastPart = lastMessage.parts[lastMessage.parts.length - 1];
    if (
      status === "streaming" &&
      (lastPart?.type === "text" || lastPart?.type === "reasoning") &&
      lastPart.text.trim()
    ) {
      return null;
    }
    for (let i = lastMessage.parts.length - 1; i >= 0; i--) {
      const part = lastMessage.parts[i];
      const toolName = toolNameOf(part);
      if (toolName) {
        const state = (part as { state?: string }).state;
        if (state !== "output-available" && state !== "output-error") {
          return `${toolLabel(toolName)} in corso...`;
        }
      }
    }
  }
  return "Elaborazione in corso...";
}
