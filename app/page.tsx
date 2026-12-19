import { BrandLockup, SpindoxSegno } from "@/components/brand/spindox";
import { ThemeToggle } from "@/components/theme-toggle";
import { buttonVariants } from "@/components/ui/button";

import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/lib/auth-server";
import { ArrowRight, BrainCircuit, CheckCircle, Route, Users } from "lucide-react";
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
      Area team
      <ArrowRight className="size-4" />
    </Link>
  );
}

export default async function Home() {
  return (
    <div className="flex flex-col items-center min-h-dvh">
      <main className="flex-1 w-full">
        {/* Brand cover: racing green in both themes */}
        <section className="dark bg-brand-green pt-8 pb-20 md:pb-28 text-foreground">
          <div className="mx-auto px-4 md:px-6 container">
            <BrandLockup className="mb-16 md:mb-20" />
            <div className="items-center gap-6 lg:gap-12 grid lg:grid-cols-2">
              <div className="flex flex-col justify-center gap-4">
                <div className="flex flex-col gap-2">
                  <SpindoxSegno className="mb-3 w-24 text-primary" />
                  <h1 className="font-title text-heading text-3xl sm:text-5xl xl:text-6xl/tight text-balance">
                    Dalla candidatura alla decisione
                  </h1>
                  <p className="max-w-[600px] text-muted-foreground md:text-xl">
                    Organizza i colloqui tecnici, coinvolgi il cliente e raccogli i
                    riscontri del team in un unico percorso.
                  </p>
                </div>
                <div className="flex flex-wrap min-[400px]:flex-row flex-col items-start min-[400px]:items-center gap-2">
                  <ThemeToggle size="icon-lg" />
                  <Link
                    href="/recruiting"
                    className={buttonVariants({ variant: "outline", size: "lg" })}
                  >
                    Posizioni aperte
                  </Link>
                  <Suspense fallback={<Skeleton className="rounded-lg w-36 h-9" />}>
                    <StartButton />
                  </Suspense>
                </div>
              </div>
              <div className="relative mx-auto lg:mx-0">
                <div className="relative bg-foreground/5 p-6 border border-foreground/15 rounded-xl">
                  <div className="flex flex-col gap-4">
                    <div className="flex items-center gap-2 font-semibold text-lg">
                      <Route className="w-5 h-5 text-primary" />
                      <span>Backend Engineer · Esempio</span>
                    </div>
                    <ol className="grid gap-3 text-sm">
                      {[
                        ["Conoscitivo", "Disponibilità e aspettative raccolte"],
                        ["Prova tecnica", "Manca un riscontro su due"],
                        ["Incontro con il cliente", "Da pianificare dopo la prova tecnica"],
                      ].map(([label, detail], index) => (
                        <li key={label} className="flex items-center gap-3 rounded-lg border border-foreground/15 p-4">
                          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 font-semibold text-primary">{index + 1}</span>
                          <div>
                            <p className="font-semibold">{label}</p>
                            <p className="text-muted-foreground">{detail}</p>
                          </div>
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
        <section className="bg-background py-12 md:py-16">
          <div className="mx-auto px-4 md:px-6 container">
            <div className="flex flex-col gap-3 mb-12 text-center">
              <SpindoxSegno className="mx-auto text-primary" />
              <h2 className="font-title text-heading text-3xl">
                Come lavora il team
              </h2>
              <p className="mx-auto max-w-[800px] text-muted-foreground md:text-lg">
                Ogni posizione ha le sue fasi e un responsabile che decide come procedere.
              </p>
            </div>
            <div className="gap-8 grid md:grid-cols-3">
              <div className="flex flex-col items-center gap-4 bg-card shadow-sm hover:shadow-md p-6 border rounded-xl text-center transition-shadow">
                <div className="bg-primary/10 p-4 border border-primary/20 rounded-xl">
                  <BrainCircuit className="w-7 h-7 text-primary" />
                </div>
                <h3 className="font-bold text-xl">
                  Preparazione con AI
                </h3>
                <p className="text-muted-foreground">
                  Verifica la sintesi del CV e adatta le domande proposte ai requisiti della posizione.
                </p>
              </div>
              <div className="flex flex-col items-center gap-4 bg-card shadow-sm hover:shadow-md p-6 border rounded-xl text-center transition-shadow">
                <div className="bg-primary/10 p-4 border border-primary/20 rounded-xl">
                  <Users className="w-7 h-7 text-primary" />
                </div>
                <h3 className="font-bold text-xl">Colloqui ed esercizi</h3>
                <p className="text-muted-foreground">
                  Prendi appunti durante il colloquio e apri un esercizio se la fase lo prevede.
                </p>
              </div>
              <div className="flex flex-col items-center gap-4 bg-card shadow-sm hover:shadow-md p-6 border rounded-xl text-center transition-shadow">
                <div className="bg-primary/10 p-4 border border-primary/20 rounded-xl">
                  <CheckCircle className="w-7 h-7 text-primary" />
                </div>
                <h3 className="font-bold text-xl">Decisione finale</h3>
                <p className="text-muted-foreground">
                  Confronta i riscontri degli intervistatori e verifica le condizioni prima di confermare.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>
      <footer className="py-8 md:py-12 border-t w-full">
        <div className="mx-auto px-4 md:px-6 flex md:flex-row flex-col md:justify-between md:items-center gap-4 container">
          <BrandLockup className="text-sm" />
          <div className="flex gap-4 text-muted-foreground text-sm">
            <Link href="/guida" className="hover:underline">
              Guida
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
