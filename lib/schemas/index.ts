// ====================
// SCHEMA ENTRY POINT
// ====================
// This file serves as the main entry point for all schema definitions.
// The unified schemas provide a single source of truth for validation.

// UNIFIED SCHEMAS (CURRENT - USE THESE)
// ====================================

// Re-export unified base schemas and types
export * from "./base";

// Re-export unified question schemas and types
export * from "./question";

// Re-export unified exercise schemas and types
export * from "./exercise";

// Re-export exercise attempt answer schemas and types
export * from "./exercise-attempt";

// DOMAIN-SPECIFIC SCHEMAS
// ======================

// Re-export authentication schemas and types
export * from "./auth";

// Re-export profile schemas and types
export * from "./profile";

// Re-export user management schemas and types
export * from "./user";

// Re-export position schemas and types
export * from "./position";

// Re-export position phase schemas and types
export * from "./position-phase";

// Re-export phase preparation schemas and types
export * from "./phase-preparation";

// Re-export AI generation schemas and types
export * from "./ai";

// Re-export candidate schemas and types
export * from "./candidate";

// Re-export application schemas and types
export * from "./application";

// Re-export application phase schemas and types
export * from "./application-phase";

// Re-export session schemas and types
export * from "./session";

// Re-export evaluation schemas and types
export * from "./evaluation";

// Re-export preset schemas and types
export * from "./preset";

// Re-export admin correction schemas and types
export * from "./admin";

// Re-export reason schemas and types
export * from "./reason";

// Re-export path template schemas and types
export * from "./path-template";

// Re-export assistant workflow plan schemas and types
export * from "./assistant-plan";

// ====================
// UTILITY EXPORTS
// ====================
// Common utilities and type helpers

// Re-export any utility types or functions needed across the application
export type {
  AiQuestionType,
  ExerciseAttemptStatus,
  QuestionType,
} from "./base";
