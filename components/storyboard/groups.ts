/** Groups of the storyboard, in page order. Their stories are in `./stories`. */
export const STORY_GROUPS = [
  { id: "foundations", title: "Colori e testi" },
  { id: "buttons", title: "Pulsanti" },
  { id: "fields", title: "Campi" },
  { id: "choices", title: "Scelte" },
  { id: "forms", title: "Campi dei form" },
  { id: "overlays", title: "Finestre e menu" },
  { id: "navigation", title: "Navigazione" },
  { id: "data", title: "Dati e contenuti" },
  { id: "feedback", title: "Stato e attesa" },
  { id: "blocks", title: "Blocchi di pagina" },
] as const;

export type StoryGroupId = (typeof STORY_GROUPS)[number]["id"];
