import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getQuizzesForPosition } from "@/lib/data/quizzes";
import Link from "next/link";

type Props = {
  params: Promise<{ id: string }>;
  /** This section may hold the page's next step (unused: tests belong to a phase) */
  primary?: boolean;
};

export default async function Quizzes({ params }: Props) {
  const { id } = await params;
  const quizzes = await getQuizzesForPosition(id);

  return (
    <>
      <div className="flex flex-wrap justify-between items-center gap-3">
        <h2 className="font-display font-bold text-heading text-xl tracking-[-0.02em]">
          Test
        </h2>
      </div>

      {quizzes.length > 0 ? (
        <div className="gap-4 grid md:grid-cols-2">
          {quizzes.map((quiz) => (
            <Card key={quiz.id}>
              <CardHeader className="pb-2">
                <CardTitle className="text-lg">{quiz.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex flex-col gap-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">
                      {quiz.questions.length} domande
                    </span>
                    <span className="text-muted-foreground">
                      {quiz.timeLimit
                        ? `${quiz.timeLimit} minuti`
                        : "Nessun limite di tempo"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <Link
                      href={`/dashboard/quizzes/${quiz.id}`}
                      className={buttonVariants({
                        variant: "outline",
                        size: "sm",
                      })}
                    >
                      Visualizza
                    </Link>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <p className="text-muted-foreground text-sm">
          Nessun test per questa posizione
        </p>
      )}
    </>
  );
}
