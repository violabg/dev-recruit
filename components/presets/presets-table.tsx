"use client";
import { routes } from "@/lib/routes";
import { Badge } from "@/components/ui/badge";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { EntityActionsMenu } from "@/components/ui/entity-actions-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TableRowLink } from "@/components/ui/table-row-link";
import { deletePresetAction } from "@/lib/actions/presets";
import { type Preset } from "@/lib/data/presets";
import { questionTypes } from "@/lib/utils/exercise-form-utils";
import { getPresetIcon } from "@/lib/utils/preset-icons";
import { Settings2 } from "lucide-react";

const QUESTION_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  questionTypes
    .filter((item) => item.value !== "all")
    .map((item) => [item.value, item.label]),
);

type PresetsTableProps = {
  presets: Preset[];
  /** Edit and delete: an admin only */
  canManage?: boolean;
};

export function PresetsTable({ presets, canManage = false }: PresetsTableProps) {
  return (
    <>
      <div className="border rounded-lg">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nome</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Difficoltà</TableHead>
              <TableHead>Tag</TableHead>
              <TableHead className="text-right">Azioni</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {presets.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="p-0">
                  <Empty className="h-[200px]">
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <Settings2 />
                      </EmptyMedia>
                      <EmptyTitle>Nessun preset ancora</EmptyTitle>
                      <EmptyDescription>
                        Crea il tuo primo preset per iniziare.
                      </EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                </TableCell>
              </TableRow>
            ) : (
              presets.map((preset) => {
                const Icon = getPresetIcon(preset.icon);
                return (
                  <TableRow key={preset.id} className="group">
                    <TableCell className="relative">
                      <div className="flex items-center gap-3">
                        <Icon
                          className="size-5 text-primary shrink-0"
                          aria-hidden="true"
                        />
                        <div>
                          <p className="font-medium">
                            <TableRowLink href={routes.preset(preset.id)} opensTitle>
                              {preset.label}
                            </TableRowLink>
                          </p>
                          <p className="text-muted-foreground text-sm">
                            {preset.name}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {QUESTION_TYPE_LABELS[preset.questionType] ??
                          preset.questionType.replace(/_/g, " ")}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">
                        Livello {preset.difficulty}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {preset.tags.slice(0, 3).map((tag) => (
                          <Badge
                            key={tag}
                            variant="outline"
                            className="text-xs"
                          >
                            {tag}
                          </Badge>
                        ))}
                        {preset.tags.length > 3 && (
                          <Badge variant="outline" className="text-xs">
                            +{preset.tags.length - 3}
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="z-10 relative text-right">
                      <EntityActionsMenu
                        entityId={preset.id!}
                        entityLabel={preset.label}
                        editHref={canManage ? routes.presetEdit(preset.id) : undefined}
                        deleteAction={canManage ? deletePresetAction.bind(null, preset.id!) : undefined}
                        deleteSuccessMessage="Preset eliminato con successo"
                        deleteErrorMessage="Errore nell'eliminazione del preset"
                        deleteDescription="Sei sicuro di voler eliminare questo preset? Questa azione è irreversibile."
                      />
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
