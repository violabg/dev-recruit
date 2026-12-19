import { connection } from "next/server";
import { routes } from "@/lib/routes";
import { Fact, FactStrip } from "@/components/detail-blocks";
import PageHeader from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { DeleteWithConfirm } from "@/components/ui/delete-with-confirm";
import { deletePresetAction } from "@/lib/actions/presets";
import { SECTIONS } from "@/components/dashboard/sections";
import { getPresetData } from "@/lib/data/presets";
import { getCurrentUser, isAdmin } from "@/lib/auth-server";
import { getRecentPresetIds } from "@/lib/data/presets";
import { questionTypes } from "@/lib/utils/exercise-form-utils";
import { sectionTrail } from "@/components/breadcrumbs";
import { Edit, Gauge, Hash, ListChecks, Star } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PresetDetailSkeleton } from "./fallbacks";

export async function generateStaticParams() {
  const presetIds = await getRecentPresetIds(100);

  return presetIds.map((id) => ({ id }));
}

type PresetDetailPageProps = {
  params: Promise<{
    id: string;
  }>;
};

const toTitleCase = (value: string) =>
  value.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());

const formatEnum = (value?: string | null) =>
  value ? toTitleCase(value) : "Non specificato";

const formatBoolean = (value?: boolean | null) => {
  if (value === undefined || value === null) {
    return "Non specificato";
  }

  return value ? "Sì" : "No";
};

/**
 * Static shell: the route `params` are only read inside the Suspense
 * boundary, so navigations into this page are instant (see
 * https://nextjs.org/docs/messages/instant-shell-url-data).
 */
export default function PresetDetailPage(
  props: Parameters<typeof PresetDetailContent>[0]
) {
  return (
    <Suspense fallback={<PresetDetailSkeleton />}>
      <PresetDetailContent {...props} />
    </Suspense>
  );
}

async function PresetDetailContent({
  params,
}: PresetDetailPageProps) {
  const { id } = await params;
  // The session is a request value: never read it while prerendering
  await connection();
  const [preset, user] = await Promise.all([getPresetData(id), getCurrentUser()]);

  if (!preset) {
    notFound();
  }

  const behaviorByType: Record<string, { label: string; value: string }[]> = {
    multiple_choice: [
      {
        label: "Complessità distrattori",
        value: formatEnum(preset.distractorComplexity),
      },
      {
        label: "Aree di focus",
        value: preset.focusAreas?.length
          ? `${preset.focusAreas.length} configurati`
          : "Non specificato",
      },
    ],
    open_question: [
      {
        label: "Lunghezza risposta attesa",
        value: formatEnum(preset.expectedResponseLength),
      },
      {
        label: "Aspetti da valutare",
        value: preset.evaluationCriteria?.length
          ? `${preset.evaluationCriteria.length} configurati`
          : "Non specificato",
      },
    ],
    behavioral_scenario: [
      {
        label: "Lunghezza risposta attesa",
        value: formatEnum(preset.expectedResponseLength),
      },
      {
        label: "Aspetti da valutare",
        value: preset.evaluationCriteria?.length
          ? `${preset.evaluationCriteria.length} configurati`
          : "Non specificato",
      },
    ],
    code_snippet: [
      {
        label: "Linguaggio",
        value: preset.language?.trim() || "Non specificato",
      },
      {
        label: "Tipo bug",
        value: formatEnum(preset.bugType),
      },
      {
        label: "Complessità codice",
        value: formatEnum(preset.codeComplexity),
      },
      {
        label: "Includi commenti",
        value: formatBoolean(preset.includeComments),
      },
    ],
  };
  const questionBehaviorItems = behaviorByType[preset.questionType] ?? [];
  const isMultipleChoice = preset.questionType === "multiple_choice";
  const isOpenQuestion = preset.questionType === "open_question";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={preset.label}
        description={preset.description || "Nessuna descrizione fornita."}
        breadcrumbs={sectionTrail(SECTIONS.presets, { label: preset.name })}
        actionBtns={
          isAdmin(user) && (
          <>
            <Link
              href={
                routes.presetEdit(preset.id)
              }
              className={buttonVariants({
                variant: "outline",
                size: "sm",
              })}
            >
              <Edit className="mr-1 size-4" />
              Modifica
            </Link>
            <DeleteWithConfirm
              deleteAction={deletePresetAction.bind(null, preset.id)}
              redirectTo={routes.presets()}
              description="Questa azione non può essere annullata. Il preset verrà eliminato definitivamente."
              successMessage="Preset eliminato con successo"
              errorMessage="Errore nell'eliminazione del preset"
            />
          </>
          )
        }
      />
      <FactStrip>
        <Fact icon={ListChecks} label="Tipo di domanda">
          <span>
            {questionTypes.find((item) => item.value === preset.questionType)
              ?.label ?? preset.questionType.replace(/_/g, " ")}
          </span>
        </Fact>
        <Fact icon={Gauge} label="Livello">
          {preset.difficulty}
        </Fact>
        <Fact icon={Hash} label="Identificatore">
          <span className="break-all">{preset.name}</span>
        </Fact>
        <Fact icon={Star} label="Predefinito">
          {preset.isDefault ? "Sì" : "No"}
        </Fact>
      </FactStrip>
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
              <p className="font-medium">{preset.icon}</p>
            </div>

            <div>
              <p className="text-muted-foreground text-sm">Tag</p>
              {preset.tags.length === 0 ? (
                <p className="mt-2 text-muted-foreground text-sm">
                  Nessun tag configurato per questo preset.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2 mt-2">
                  {preset.tags.map((tag) => (
                    <Badge key={tag} variant="outline" className="text-xs">
                      {tag}
                    </Badge>
                  ))}
                </div>
              )}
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
          <CardContent className="flex flex-col gap-6">
            <div>
              <p className="text-muted-foreground text-sm">Istruzioni</p>
              {preset.instructions ? (
                <p className="mt-2 text-sm whitespace-pre-line">
                  {preset.instructions}
                </p>
              ) : (
                <p className="mt-2 text-muted-foreground text-sm">
                  Nessuna istruzione aggiuntiva fornita.
                </p>
              )}
            </div>

            {isMultipleChoice && (
              <div>
                <p className="text-muted-foreground text-sm">Aree di focus</p>
                {preset.focusAreas?.length ? (
                  <div className="flex flex-wrap gap-2 mt-2">
                    {preset.focusAreas.map((area) => (
                      <Badge key={area} variant="outline" className="text-xs">
                        {area}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-muted-foreground text-sm">
                    Nessuna area di focus configurata.
                  </p>
                )}
              </div>
            )}

            {isOpenQuestion && (
              <div>
                <p className="text-muted-foreground text-sm">
                  Aspetti da valutare
                </p>
                {preset.evaluationCriteria?.length ? (
                  <ul className="flex flex-col gap-1 mt-2 text-sm">
                    {preset.evaluationCriteria.map((criterion) => (
                      <li key={criterion} className="flex items-center gap-2">
                        <span className="bg-muted-foreground/60 rounded-full w-1.5 h-1.5" />
                        <span>{criterion}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-muted-foreground text-sm">
                    Nessun aspetto da valutare definito.
                  </p>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {questionBehaviorItems.length > 0 && (
          <Card>
            <CardHeader className="flex flex-col gap-1">
              <CardTitle>Comportamento domanda</CardTitle>
              <CardDescription>
                Opzioni dettagliate specifiche per il{" "}
                {toTitleCase(preset.questionType)} preset.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="gap-4 grid @2xl/page:grid-cols-2">
                {questionBehaviorItems.map((item) => (
                  <div key={item.label}>
                    <p className="text-muted-foreground text-sm">
                      {item.label}
                    </p>
                    <p className="mt-1 font-medium text-sm">{item.value}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
