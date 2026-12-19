import { connection } from "next/server";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PositionTransferHistory } from "@/components/positions/position-transfer-history";
import { getCurrentUser } from "@/lib/auth-server";
import { getPositionTransfers } from "@/lib/data/history";
import { getPositionById } from "@/lib/data/positions";

type Props = {
  params: Promise<{ id: string }>;
};

export async function PositionDetailsContent({ params }: Props) {
  const { id } = await params;
  // The session is a request value: never read it while prerendering
  await connection();
  const [position, user] = await Promise.all([
    getPositionById(id),
    getCurrentUser(),
  ]);

  if (!position) {
    return null;
  }

  const transfers =
    user && user.actor !== "interviewer"
      ? await getPositionTransfers(id)
      : [];

  return (
    <div className="flex flex-col gap-6">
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
      <PositionTransferHistory transfers={transfers} />
    </div>
  );
}
