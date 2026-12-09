import { routes } from "@/lib/routes";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getPositionById } from "@/lib/data/positions";
import { cn } from "cn";
import { ExternalLink } from "lucide-react";
import Link from "next/link";

type Props = {
  params: Promise<{ id: string }>;
};

export async function PositionDetailsContent({ params }: Props) {
  const { id } = await params;
  const position = await getPositionById(id);

  if (!position) {
    return null;
  }

  return (
    <div className="flex flex-col gap-6">
      {position.status === "open" && (
        <div>
          <Link
            href={routes.publicPosition(position.id)}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            <ExternalLink className="mr-1 size-4" />
            Apri il modulo di candidatura
          </Link>
        </div>
      )}

      <div className="gap-4 grid @3xl/page:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Descrizione</CardTitle>
          </CardHeader>
          <CardContent>
            {position.description ? (
              <p className="whitespace-pre-line">{position.description}</p>
            ) : (
              <p className="text-muted-foreground">
                Nessuna descrizione disponibile
              </p>
            )}
          </CardContent>
        </Card>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Competenze tecniche</CardTitle>
            </CardHeader>
            <CardContent>
              {position.skills.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {position.skills.map((skill, index) => (
                    <Badge key={index}>{skill}</Badge>
                  ))}
                </div>
              ) : (
                <p className="text-muted-foreground">
                  Nessuna competenza indicata
                </p>
              )}
            </CardContent>
          </Card>

          {position.softSkills.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Soft skills</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-2">
                  {position.softSkills.map((skill, index) => (
                    <Badge key={index} variant="secondary">
                      {skill}
                    </Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
