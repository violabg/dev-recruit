"use client";
import { routes } from "@/lib/routes";
import { getPositionStatusPresentation } from "@/lib/presentation/position-status";
import { Badge } from "@/components/ui/badge";
import { EntityActionsMenu } from "@/components/ui/entity-actions-menu";
import { TableCell, TableRow } from "@/components/ui/table";
import { TableRowLink } from "@/components/ui/table-row-link";
import { deletePositionAction } from "@/lib/actions/positions";
import { formatDate } from "@/lib/utils/dates";
import { cn } from "cn";

type Position = {
  id: string;
  title: string;
  status: string;
  ownerName: string;
  experienceLevel: string;
  skills: string[];
  createdAt: string;
};

type PositionsTableClientProps = {
  positions: Position[];
  showActions?: boolean;
};

export function PositionsTableClient({
  positions,
  showActions = true,
}: PositionsTableClientProps) {
  return (
    <>
      {positions.map((position) => {
        const status = getPositionStatusPresentation(position.status);

        return (
        <TableRow key={position.id} className="group">
          <TableCell className="relative font-medium">
            <TableRowLink href={routes.position(position.id)}>
              {position.title}
            </TableRowLink>
          </TableCell>
          <TableCell>
            <Badge className={cn("w-fit", status.badge)}>{status.label}</Badge>
          </TableCell>
          <TableCell>{position.ownerName}</TableCell>
          <TableCell>
            <Badge variant="outline">{position.experienceLevel}</Badge>
          </TableCell>
          <TableCell>
            <div className="flex flex-wrap gap-1">
              {position.skills.slice(0, 3).map((skill, index) => (
                <Badge key={index} variant="secondary">
                  {skill}
                </Badge>
              ))}
              {position.skills.length > 3 && (
                <Badge variant="secondary">+{position.skills.length - 3}</Badge>
              )}
            </div>
          </TableCell>
          <TableCell>{formatDate(position.createdAt)}</TableCell>
          {showActions && (
            <TableCell className="z-10 relative text-right">
              <EntityActionsMenu
                entityId={position.id}
                entityLabel={position.title}
                editHref={routes.positionEdit(position.id)}
                deleteAction={deletePositionAction.bind(null, position.id)}
                deleteTitle="Elimina posizione"
                deleteDescription="Sei sicuro di voler eliminare questa posizione? Questa azione non può essere annullata."
                deleteErrorMessage="Errore durante l'eliminazione della posizione"
              />
            </TableCell>
          )}
        </TableRow>
        );
      })}
    </>
  );
}
