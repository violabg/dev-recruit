"use client";
import { BrandLockup } from "@/components/brand/spindox";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { CheckCircle } from "lucide-react";

export function ExerciseAttemptComplete() {
  return (
    <div className="flex flex-col justify-center items-center p-4 min-h-dvh">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="flex justify-center items-center bg-success/10 mx-auto mb-4 rounded-full w-12 h-12">
            <CheckCircle className="w-6 h-6 text-success" />
          </div>
          <CardTitle className="text-2xl">Esercizio completato</CardTitle>
          <CardDescription>
            Grazie per aver completato l&apos;esercizio tecnico
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 text-center">
          <p>
            Le tue risposte sono state registrate con successo. Il recruiter
            esaminerà i risultati e ti contatterà per i prossimi passi.
          </p>
          <div className="flex justify-center">
            <BrandLockup />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
