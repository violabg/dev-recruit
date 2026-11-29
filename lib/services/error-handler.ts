import { AIErrorCode } from "./ai-service";
import { logger } from "./logger";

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

// Enhanced error handler class
export class ErrorHandler {
  private isDevelopment: boolean;

  constructor() {
    this.isDevelopment = process.env.NODE_ENV === "development";
  }

  /**
   * Handle and log errors with appropriate context
   */
  async handleError(error: unknown, context: ErrorContext = {}): Promise<void> {
    const timestamp = new Date().toISOString();
    const errorInfo = this.extractErrorInfo(error);

    // Create comprehensive error log
    const logEntry = {
      timestamp,
      level: "error",
      message: errorInfo.message,
      code: errorInfo.code,
      stack: errorInfo.stack,
      context,
      ...errorInfo.details,
    };

    // Log using centralized logger
    if (this.isDevelopment) {
      logger.error("Error occurred", {
        message: errorInfo.message,
        code: errorInfo.code,
        context,
        stack: errorInfo.stack,
      });
    } else {
      // In production, log structured data
      logger.error(errorInfo.message, {
        code: errorInfo.code,
        context,
        ...errorInfo.details,
      });
    }

    // In a real application, you would also store logs or send alerts.
  }

  /**
   * Extract structured information from any error type
   */
  private extractErrorInfo(error: unknown): {
    message: string;
    code?: string;
    stack?: string;
    details?: Record<string, any>;
  } {
    if (error instanceof ExerciseSystemError) {
      return {
        message: error.message,
        code: error.code,
        stack: error.stack,
        details: error.context,
      };
    }

    if (error instanceof Error) {
      return {
        message: error.message,
        stack: error.stack,
        code: "UNKNOWN_ERROR",
      };
    }

    return {
      message: String(error),
      code: "UNKNOWN_ERROR",
    };
  }

  // No external monitoring integration in this project.

  /**
   * Create a ExerciseSystemError from an AI error
   */
  mapAIError(aiError: any): ExerciseSystemError {
    if (typeof aiError === "object" && aiError.code) {
      switch (aiError.code) {
        case AIErrorCode.GENERATION_FAILED:
          return new ExerciseSystemError(
            "AI generation failed",
            ExerciseErrorCode.AI_GENERATION_FAILED,
            { aiError: aiError.message },
          );

        case AIErrorCode.MODEL_UNAVAILABLE:
          return new ExerciseSystemError(
            "AI model unavailable",
            ExerciseErrorCode.AI_MODEL_UNAVAILABLE,
            { aiError: aiError.message },
          );

        case AIErrorCode.TIMEOUT:
          return new ExerciseSystemError(
            "AI generation timeout",
            ExerciseErrorCode.TIMEOUT,
            { aiError: aiError.message },
          );

        case AIErrorCode.RATE_LIMITED:
          return new ExerciseSystemError(
            "AI service rate limited",
            ExerciseErrorCode.RATE_LIMITED,
            { aiError: aiError.message },
          );

        case AIErrorCode.QUOTA_EXCEEDED:
          return new ExerciseSystemError(
            "AI service quota exceeded",
            ExerciseErrorCode.SERVICE_UNAVAILABLE,
            { aiError: aiError.message },
          );

        default:
          return new ExerciseSystemError(
            "AI generation failed",
            ExerciseErrorCode.AI_GENERATION_FAILED,
            { aiError: aiError.message },
          );
      }
    }

    // Fallback for unknown AI errors
    return new ExerciseSystemError(
      "AI generation failed",
      ExerciseErrorCode.AI_GENERATION_FAILED,
      { aiError: String(aiError) },
    );
  }
}

// Utility function to create standardized errors
export function createExerciseError(
  message: string,
  code: ExerciseErrorCode,
  context?: Record<string, any>,
): ExerciseSystemError {
  return new ExerciseSystemError(message, code, context);
}

// Utility function to check if an error is a known exercise error
export function isExerciseSystemError(error: unknown): error is ExerciseSystemError {
  return error instanceof ExerciseSystemError;
}

// Utility function to safely extract error message
export function getErrorMessage(error: unknown): string {
  if (error instanceof ExerciseSystemError) {
    return getUserFriendlyErrorMessage(error);
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "Si è verificato un errore imprevisto.";
}
