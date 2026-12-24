/** The exercise is closed: its session is over, or the attempt was cancelled */
export function ExerciseAttemptInactive() {
  return (
    <div className="flex flex-col justify-center items-center p-4 min-h-dvh">
      <div className="bg-card shadow-lg p-6 border rounded-lg w-full max-w-md">
        <h1 className="font-bold text-2xl text-center">
          L&apos;esercizio non è più attivo
        </h1>
      </div>
    </div>
  );
}
