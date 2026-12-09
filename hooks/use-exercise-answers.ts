"use client";

import { useState } from "react";

export type StoredAnswer = string | { code: string } | null;
export type ExerciseAnswers = Record<string, StoredAnswer>;

type Options = {
  questionIds: string[];
  /** Answers already on the server */
  saved: ExerciseAnswers | null;
  /** Resume on the first unanswered question (an attempt in progress) */
  resume: boolean;
  /** Sends one answer to the server; throws when it is refused */
  submit: (questionId: string, answer: StoredAnswer) => Promise<void>;
  /** Completes the attempt on the server; throws when it is refused */
  complete: () => Promise<void>;
  /** Runs server work, reporting a failure with the given message */
  run: (work: () => Promise<void>, failure: string) => void;
};

/** The first question without an answer; the last one when every question has one */
function resumeIndex(questionIds: string[], saved: ExerciseAnswers | null) {
  const first = questionIds.findIndex((id) => saved?.[id] === undefined);
  return first === -1 ? Math.max(questionIds.length - 1, 0) : first;
}

/**
 * The candidate's answers on the exercise page. Successiva, Precedente,
 * Completa and the time running out are save points: each keeps the answer on
 * screen, an edit of an answer already saved included.
 */
export function useExerciseAnswers({ questionIds, saved, resume, submit, complete, run }: Options) {
  const [answers, setAnswers] = useState<ExerciseAnswers>(() => ({ ...saved }));
  const [index, setIndex] = useState(() => (resume ? resumeIndex(questionIds, saved) : 0));
  const [onScreen, setOnScreen] = useState<StoredAnswer>(null);
  const questionId = questionIds[index];

  const hasAnswer = (id: string) => answers[id] != null || (id === questionId && onScreen !== null);

  /** Keeps the answer on screen locally and returns the call that sends it */
  const keepOnScreen = () => {
    if (questionId === undefined || onScreen === null) return;
    const answer = onScreen;
    setAnswers((prev) => ({ ...prev, [questionId]: answer }));
    return () => submit(questionId, answer);
  };

  const move = (to: number) => {
    const send = keepOnScreen();
    if (send) run(send, "Impossibile salvare la risposta");
    setIndex(to);
  };

  return {
    index,
    answers,
    setOnScreen,
    canGoNext: questionId !== undefined && hasAnswer(questionId),
    canComplete: questionIds.every(hasAnswer),
    /** Offered before the last question */
    next: () => move(index + 1),
    /** Offered after the first question */
    previous: () => move(index - 1),
    /** Completa: saves the answer on screen, then completes */
    finish: () => {
      const send = keepOnScreen();
      run(async () => {
        await send?.();
        await complete();
      }, "Impossibile completare l'esercizio");
    },
    /** The time ran out: the server accepts a last answer shortly after the limit; if it is refused anyway, the attempt is still completed */
    finishOnTime: () => {
      const send = keepOnScreen();
      run(async () => {
        await send?.().catch(() => undefined);
        await complete();
      }, "Impossibile completare l'esercizio");
    },
  };
}
