import { CodeHighlight } from "@/components/exercises/code-highlight";
import { ThemeToggle } from "@/components/theme-toggle";
import { buttonVariants } from "@/components/ui/button";

import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/lib/auth-server";
import { ArrowRight, BrainCircuit, CheckCircle, Users } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

async function StartButton() {
  // The session is read per request, after connection(), never while the
  // route is prerendered
  await connection();
  const user = await getCurrentUser().catch(() => null);
  const href = user ? "/dashboard" : "/auth/login";
  return (
    <Link
      href={href}
      className={buttonVariants({ size: "lg", className: "gap-1.5" })}
    >
      Inizia ora
      <ArrowRight className="size-4" />
    </Link>
  );
}

export default async function Home() {
  return (
    <div className="flex flex-col items-center min-h-dvh">
      <main className="flex-1">
        <section className="bg-linear-to-b from-background via-background/90 to-muted/20 py-20 md:py-32">
          <div className="px-4 md:px-6 container">
            <div className="items-center gap-6 lg:gap-12 grid lg:grid-cols-2">
              <div className="flex flex-col justify-center gap-4">
                <div className="flex flex-col gap-2">
                  <h1 className="font-bold text-3xl sm:text-5xl xl:text-6xl/none tracking-tighter">
                    Selezione tecnica potenziata dall&apos;AI
                  </h1>
                  <p className="max-w-[600px] text-muted-foreground md:text-xl">
                    Valuta le competenze tecniche dei candidati con esercizi
                    personalizzati e svolgimento in tempo reale supportati
                    dall&apos;intelligenza artificiale.
                  </p>
                </div>
                <div className="flex min-[400px]:flex-row flex-col items-center gap-2">
                  <ThemeToggle />
                  <Link
                    href="/guida"
                    className={buttonVariants({ variant: "outline", size: "lg" })}
                  >
                    Guida
                  </Link>
                  <Suspense fallback={<Skeleton className="rounded-lg w-36 h-9" />}>
                    <StartButton />
                  </Suspense>
                </div>
              </div>
              <div className="relative mx-auto lg:mx-0">
                <div className="relative bg-card shadow-lg p-6 border rounded-xl">
                  <div className="flex flex-col gap-4">
                    <div className="flex items-center gap-2 font-semibold text-lg">
                      <BrainCircuit className="w-5 h-5 text-primary" />
                      <span>Esercizio generato dall&apos;AI</span>
                    </div>
                    <div className="flex flex-col gap-3 text-sm">
                      <div className="bg-muted/50 p-3 border rounded-lg">
                        <p className="font-medium">
                          Domanda 1: Cosa è un closure in JavaScript?
                        </p>
                        <div className="flex flex-col gap-1 mt-2 text-muted-foreground">
                          <div className="flex items-center gap-2">
                            <div className="flex justify-center items-center border rounded-full size-4">
                              <div className="bg-primary rounded-full w-2 h-2" />
                            </div>
                            <span>
                              Una funzione che ha accesso al proprio scope
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="border rounded-full size-4" />
                            <span>Un metodo per chiudere una connessione</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="border rounded-full size-4" />
                            <span>Un tipo di variabile globale</span>
                          </div>
                        </div>
                      </div>
                      <div className="bg-muted/50 p-3 border rounded-lg">
                        <p className="font-medium">
                          Domanda 2: Identifica l&apos;errore nel seguente
                          codice:
                        </p>
                        <CodeHighlight
                          code={`function fetchData() {\n  return fetch('/api/data')\n  .then(res => res.json());\n}`}
                          language="JavaScript"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
        <section className="bg-background py-12 md:py-16">
          <div className="px-4 md:px-6 container">
            <div className="flex flex-col gap-3 mb-12 text-center">
              <h2 className="font-bold text-3xl tracking-tighter">
                Perché scegliere DevRecruit AI
              </h2>
              <p className="mx-auto max-w-[800px] text-muted-foreground md:text-lg">
                Ottimizza il processo di selezione tecnica con strumenti
                avanzati e intelligenti
              </p>
            </div>
            <div className="gap-8 grid md:grid-cols-3">
              <div className="flex flex-col items-center gap-4 bg-card shadow-sm hover:shadow-md p-6 border rounded-xl text-center transition-shadow">
                <div className="bg-primary/10 p-4 border border-primary/20 rounded-2xl">
                  <BrainCircuit className="w-7 h-7 text-primary" />
                </div>
                <h3 className="font-bold text-xl">
                  Esercizi personalizzati con AI
                </h3>
                <p className="text-muted-foreground">
                  Genera automaticamente esercizi tecnici su misura per ogni
                  posizione e livello di esperienza.
                </p>
              </div>
              <div className="flex flex-col items-center gap-4 bg-card shadow-sm hover:shadow-md p-6 border rounded-xl text-center transition-shadow">
                <div className="bg-primary/10 p-4 border border-primary/20 rounded-2xl">
                  <Users className="w-7 h-7 text-primary" />
                </div>
                <h3 className="font-bold text-xl">Esercizi in tempo reale</h3>
                <p className="text-muted-foreground">
                  Visualizza e valuta le risposte dei candidati.
                </p>
              </div>
              <div className="flex flex-col items-center gap-4 bg-card shadow-sm hover:shadow-md p-6 border rounded-xl text-center transition-shadow">
                <div className="bg-primary/10 p-4 border border-primary/20 rounded-2xl">
                  <CheckCircle className="w-7 h-7 text-primary" />
                </div>
                <h3 className="font-bold text-xl">Valutazione oggettiva</h3>
                <p className="text-muted-foreground">
                  Valuta le competenze tecniche in modo oggettivo e riduci i
                  bias nel processo di selezione.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>
      <footer className="py-8 md:py-12 border-t">
        <div className="flex md:flex-row flex-col md:justify-between md:items-center gap-4 container">
          <div className="flex items-center gap-2 text-sm">
            <BrainCircuit className="size-4" />
            <span>© 2025 DevRecruit AI. Tutti i diritti riservati.</span>
          </div>
          <div className="flex gap-4 text-muted-foreground text-sm">
            <Link href="/guida" className="hover:underline">
              Guida
            </Link>
            <Link href="/" className="hover:underline">
              Privacy
            </Link>
            <Link href="/" className="hover:underline">
              Termini
            </Link>
            <Link href="/" className="hover:underline">
              Contatti
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
