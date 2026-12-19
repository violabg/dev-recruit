import { FactStripSkeleton } from "@/components/detail-blocks";
import {
  BadgeSkeleton,
  ButtonSkeleton,
  FieldSkeleton,
  PageHeaderSkeleton,
  TextSkeleton,
} from "@/components/skeletons";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

/**
 * Mirrors PresetDetailContent: header, facts strip,
 * then the Configurazione and Guida AI cards with static titles.
 */
export function PresetDetailSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeaderSkeleton
        titleClassName="w-72"
        description
        breadcrumbs={["Preset", null]}
        actions={
          <>
            <ButtonSkeleton size="sm" className="w-24" />
            <ButtonSkeleton size="sm" className="w-24" />
          </>
        }
      />
      <FactStripSkeleton
        labels={["Tipo di domanda", "Livello", "Identificatore", "Predefinito"]}
      />
      <div className="flex flex-col gap-4">
        <Card>
          <CardHeader className="flex flex-col gap-1">
            <CardTitle>Configurazione</CardTitle>
            <CardDescription>
              Icona e tag di questo preset.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div>
              <p className="text-muted-foreground text-sm">Icona</p>
              <TextSkeleton className="w-20" />
            </div>
            <div>
              <p className="text-muted-foreground text-sm">Tag</p>
              <div className="flex flex-wrap gap-2 mt-2">
                <BadgeSkeleton />
                <BadgeSkeleton className="w-20" />
                <BadgeSkeleton className="w-12" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-col gap-1">
            <CardTitle>Guida AI</CardTitle>
            <CardDescription>
              Vengono mostrate solo le istruzioni rilevanti per questo tipo di
              domanda.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground text-sm">Istruzioni</p>
            <div className="flex flex-col gap-1 mt-2">
              <TextSkeleton className="w-full" />
              <TextSkeleton className="w-4/5" />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/** Mirrors EditPresetContent: header band, then the form panels in a card. */
export function EditPresetSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeaderSkeleton
        title="Modifica preset"
        description
        breadcrumbs={["Preset", null, "Modifica"]}
      />
      <Card>
        <CardContent className="gap-6 grid grid-cols-1 @5xl/page:grid-cols-12">
          <div className="flex flex-col gap-6 @5xl/page:col-span-8">
            <div className="bg-card/50 shadow-sm p-6 border rounded-xl">
              <h3 className="mb-4 font-heading font-semibold text-foreground/90 text-lg">
                Informazioni Principali
              </h3>
              <div className="gap-6 grid grid-cols-1 @3xl/page:grid-cols-2">
                <FieldSkeleton
                  label="Nome preset"
                  required
                  description="Identificatore univoco per il preset"
                />
                <FieldSkeleton
                  label="Etichetta visualizzata"
                  required
                  description="Nome leggibile dall'uomo"
                />
              </div>
              <div className="mt-6">
                <FieldSkeleton
                  label="Descrizione"
                  description="Descrizione opzionale del preset"
                  controlClassName="h-16"
                />
              </div>
            </div>
            <div className="bg-card/50 shadow-sm p-6 border rounded-xl">
              <h3 className="flex items-center gap-2 mb-4 font-heading font-semibold text-foreground/90 text-lg">
                <span className="text-primary">✨</span> Istruzioni AI
              </h3>
              <FieldSkeleton
                label="Prompt di sistema"
                description="Aiuta l'AI a concentrarsi su requisiti o pattern specifici"
                controlClassName="h-[150px]"
              />
            </div>
          </div>
          <div className="@5xl/page:col-span-4">
            <div className="bg-card/50 shadow-sm p-6 border rounded-xl">
              <h3 className="mb-4 font-heading font-semibold text-foreground/90 text-lg">
                Impostazioni
              </h3>
              <div className="flex flex-col gap-6">
                <FieldSkeleton
                  label="Icona"
                  required
                  description="Visualizzata nelle card"
                />
                <FieldSkeleton
                  label="Tipo domanda"
                  required
                  description="Formato output generato"
                />
                <FieldSkeleton
                  label="Livello difficoltà"
                  required
                  description="1 = Principiante, 5 = Esperto"
                  controlClassName="h-5"
                />
                <FieldSkeleton
                  label="Tag"
                  required
                  description="Categoria del preset"
                />
                <div className="flex flex-col gap-3 pt-6 border-t">
                  <ButtonSkeleton className="w-full" />
                  <ButtonSkeleton className="w-full" />
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
