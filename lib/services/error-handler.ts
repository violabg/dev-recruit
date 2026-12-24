
// Exercise-specific error types
export class ExerciseSystemError extends Error {
  constructor(
    message: string,
    public code: ExerciseErrorCode,
    public context?: Record<string, any>,
  ) {
    super(message);
    this.name = "ExerciseSystemError";
  }
}

export enum ExerciseErrorCode {
  // Input validation errors
  INVALID_INPUT = "INVALID_INPUT",
  INVALID_EXERCISE_PARAMS = "INVALID_EXERCISE_PARAMS",

  // Authentication and authorization errors
  UNAUTHORIZED = "UNAUTHORIZED",

  // Resource errors
  POSITION_NOT_FOUND = "POSITION_NOT_FOUND",
  EXERCISE_NOT_FOUND = "EXERCISE_NOT_FOUND",
  QUESTION_NOT_FOUND = "QUESTION_NOT_FOUND",

  // AI service errors
  AI_GENERATION_FAILED = "AI_GENERATION_FAILED",
  AI_MODEL_UNAVAILABLE = "AI_MODEL_UNAVAILABLE",

  // System errors
  DATABASE_ERROR = "DATABASE_ERROR",
  INTERNAL_ERROR = "INTERNAL_ERROR",
  SERVICE_UNAVAILABLE = "SERVICE_UNAVAILABLE",
  TIMEOUT = "TIMEOUT",
  RATE_LIMITED = "RATE_LIMITED",
}

// Error context interface
export interface ErrorContext {
  operation?: string;
  userId?: string;
  positionId?: string;
  exerciseId?: string;
  questionType?: string;
  [key: string]: any;
}

// Italian error messages for user-friendly display
const USER_FRIENDLY_MESSAGES: Record<ExerciseErrorCode, string> = {
  [ExerciseErrorCode.INVALID_INPUT]:
    "I dati inseriti non sono validi. Controlla e riprova.",
  [ExerciseErrorCode.INVALID_EXERCISE_PARAMS]:
    "I parametri dell'esercizio non sono corretti. Verifica le impostazioni.",
  [ExerciseErrorCode.UNAUTHORIZED]:
    "Non hai i permessi per eseguire questa operazione.",
  [ExerciseErrorCode.POSITION_NOT_FOUND]: "Posizione non trovata o accesso negato.",
  [ExerciseErrorCode.EXERCISE_NOT_FOUND]: "Esercizio non trovato o accesso negato.",
  [ExerciseErrorCode.QUESTION_NOT_FOUND]: "Domanda non trovata o accesso negato.",
  [ExerciseErrorCode.AI_GENERATION_FAILED]:
    "Generazione AI fallita. Riprova tra qualche minuto.",
  [ExerciseErrorCode.AI_MODEL_UNAVAILABLE]:
    "Il modello AI richiesto non è disponibile. Prova con un altro modello.",
  [ExerciseErrorCode.DATABASE_ERROR]: "Errore del database. Riprova più tardi.",
  [ExerciseErrorCode.INTERNAL_ERROR]:
    "Si è verificato un errore interno. Riprova più tardi.",
  [ExerciseErrorCode.SERVICE_UNAVAILABLE]:
    "Il servizio è temporaneamente non disponibile. Riprova tra qualche minuto.",
  [ExerciseErrorCode.TIMEOUT]:
    "L'operazione ha richiesto troppo tempo. Riprova con parametri più semplici.",
  [ExerciseErrorCode.RATE_LIMITED]:
    "Troppe richieste. Attendi un minuto prima di riprovare.",
};

// Get user-friendly error message
export function getUserFriendlyErrorMessage(error: ExerciseSystemError): string {
  return (
    USER_FRIENDLY_MESSAGES[error.code] ||
    "Si è verificato un errore imprevisto."
  );
}
