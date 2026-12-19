"use client";
import { routes } from "@/lib/routes";
import { fullName } from "@/lib/presentation/person";
import { formatShortDate } from "@/lib/utils/dates";
import { CandidateApplications } from "./candidate-applications";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TableRowLink } from "@/components/ui/table-row-link";
import { CandidateWithRelations } from "@/lib/data/candidates";
import { EntityActionsMenu } from "../ui/entity-actions-menu";

// Props for the candidate table
interface CandidateTableProps {
  candidates: CandidateWithRelations[];
}

// Candidate table component
export function CandidateTable({ candidates }: CandidateTableProps) {
  return (
    <div className="border rounded-md">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-[250px]">Nome</TableHead>
            <TableHead>Email</TableHead>
            <TableHead>Posizione</TableHead>
            <TableHead>Data</TableHead>
            <TableHead className="text-right">Azioni</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {candidates.map((candidate) => {
            return (
              <TableRow key={candidate.id} className="group">
                <TableCell className="relative font-medium">
                  <div className="flex flex-wrap items-center gap-2">
                    <TableRowLink href={routes.candidate(candidate.id)} opensTitle>
                      {fullName(candidate)}
                    </TableRowLink>
                    {candidate.doNotContact && (
                      <Badge className="bg-destructive/10 text-destructive">
                        Non ricontattare
                      </Badge>
                    )}
                  </div>
                </TableCell>
                <TableCell>{candidate.email}</TableCell>
                <TableCell>
                  <CandidateApplications
                    applications={candidate.applications}
                  />
                </TableCell>
                <TableCell>
                  {candidate.createdAt && formatShortDate(candidate.createdAt)}
                </TableCell>
                <TableCell className="z-10 relative text-right">
                  <EntityActionsMenu
                    entityId={candidate.id}
                    entityLabel={fullName(candidate)}
                    editHref={routes.candidateEdit(candidate.id)}
                  />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
