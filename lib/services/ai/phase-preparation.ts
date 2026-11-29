/**
 * AI proposal of the preparation of a phase: checklist items and questions
 * from the position description.
 *
 * Only a proposal: it never touches the database or the cache. The person
 * corrects it by hand and saves it; it reads no scorecard, previous phase,
 * exercise or candidate data.
 */

import {
  phasePreparationProposalSchema,
  type PhasePreparationProposal,
} from "@/lib/schemas/phase-preparation";
import { generateStructured } from "./generate";
import { prompt } from "./prompt-text";
import { sanitizeInput } from "./sanitize";

const ENGAGEMENT_TYPE_LABEL: Record<"internal" | "external", string> = {
  internal: "Assunzione interna",
  external: "Risorsa esterna",
};

const PHASE_TYPE_LABEL: Record<"screening" | "technical" | "final", string> = {
  screening: "Conoscitivo",
  technical: "Tecnico",
  final: "Finale",
};

export async function generatePhasePreparation(input: {
  title: string;
  description: string;
  engagementType: "internal" | "external";
  phaseType: "screening" | "technical" | "final";
}): Promise<PhasePreparationProposal> {
  const sanitizedTitle = sanitizeInput(input.title);
  const sanitizedDescription = sanitizeInput(input.description);

  const systemPrompt = prompt`
    Sei un assistente alla selezione del personale. Proponi la preparazione
    di una fase di selezione: una checklist di verifica e domande da porre.

    Rispondi SOLO con un oggetto JSON valido con questa forma:
    { "items": [ { "kind": "checklist" | "question", "text": string } ] }

    I nomi dei campi restano in inglese; ogni valore di "text" è scritto in
    italiano.

    - kind "checklist": un punto concreto da verificare durante la fase.
    - kind "question": una domanda aperta da porre al candidato.

    La proposta è un aiuto, mai una decisione: una persona la corregge e la
    salva.
  `;

  const userPrompt = prompt`
    Posizione:
    - Titolo: ${sanitizedTitle}
    - Descrizione: ${sanitizedDescription || "Non indicata"}
    - Tipo di ingaggio: ${ENGAGEMENT_TYPE_LABEL[input.engagementType]}
    - Tipo di fase: ${PHASE_TYPE_LABEL[input.phaseType]}

    Proponi da 5 a 10 voci complessive, con una checklist adatta al tipo di
    fase e domande che verifichino le competenze descritte nella posizione.
  `;

  return generateStructured({
    task: "phase_preparation_generation",
    schema: phasePreparationProposalSchema,
    system: systemPrompt,
    prompt: userPrompt,
    temperature: 0.7,
  });
}
