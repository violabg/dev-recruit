import { GuideSection, GuideTable } from "@/components/guide/guide-blocks";
import { GUIDE_SECTION } from "@/components/guide/sections";

const meta = GUIDE_SECTION.glossario;

export function GlossarioSection() {
  return (
    <GuideSection meta={meta}>
      <GuideTable
        head={["Termine", "Significato"]}
        rows={[
          [<strong key="1">Posizione</strong>, "L'offerta di lavoro, con il suo percorso"],
          [
            <strong key="2">Responsabile</strong>,
            "Chi segue la posizione: fa il triage, decide avanti o stop e la decisione finale",
          ],
          [
            <strong key="3">Tipo di ingaggio</strong>,
            "Assunzione interna o Risorsa esterna",
          ],
          [
            <strong key="4">Percorso</strong>,
            "Le fasi della posizione, in ordine: Conoscitivo, Tecnico, Finale",
          ],
          [
            <strong key="5">Preparazione della fase</strong>,
            "Checklist, domande, intervistatori predefiniti ed esercizio, uguali per tutti i candidati della fase",
          ],
          [
            <strong key="6">Candidatura</strong>,
            "Un candidato per una posizione: triage, fasi, decisione finale",
          ],
          [
            <strong key="7">Triage</strong>,
            "Il passo prima delle fasi: In selezione o Scarta, con motivo",
          ],
          [
            <strong key="8">Stato della candidatura</strong>,
            "Triage · In fase · Assunzione · Ingaggio · Non prosegue",
          ],
          [
            <strong key="9">Sessione</strong>,
            "L'incontro dal vivo di una fase, con uno o più intervistatori",
          ],
          [
            <strong key="10">Esercizio</strong>,
            "Le domande di una fase che il candidato svolge online durante la sessione",
          ],
          [
            <strong key="11">Svolgimento dell&apos;esercizio</strong>,
            "Il momento in cui il candidato risponde, dal link aperto in sessione",
          ],
          [
            <strong key="12">Riscontri</strong>,
            "Quello che ogni intervistatore scrive dopo la sessione; non sono mai una decisione",
          ],
          [
            <strong key="13">Esito dell&apos;esercizio</strong>,
            "Positivo · Parziale · Negativo · Non svolto, scritto nei riscontri",
          ],
          [
            <strong key="14">Avanti / Stop</strong>,
            "La scelta del responsabile alla fine di ogni fase; lo stop chiede un motivo",
          ],
          [
            <strong key="15">Informazioni pratiche</strong>,
            "RAL o tariffa, preavviso, disponibilità, modalità e luogo",
          ],
          [
            <strong key="16">Decisione finale</strong>,
            "Assunzione, Ingaggio o Non prosegue, dopo l'ultima fase",
          ],
          [
            <strong key="17">Profilo candidato</strong>,
            "La pagina della persona: dati, CV e candidature",
          ],
        ]}
      />
    </GuideSection>
  );
}
