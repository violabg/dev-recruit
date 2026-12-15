"use client";

import { useEffect, useState } from "react";

/**
 * Rough live transcript from the browser's own speech recognition, shown while
 * a dictation is recording. Only a preview: the text that goes into the field
 * is still the server transcription made when the recording stops. Browsers
 * without speech recognition (Firefox) give no preview.
 */

type RecognitionResultList = ArrayLike<
  ArrayLike<{ transcript: string }> & { isFinal: boolean }
>;

type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { results: RecognitionResultList }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type RecognitionConstructor = new () => Recognition;

function recognitionConstructor(): RecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const scope = window as unknown as {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

/** Errors after which restarting would fail again */
const FATAL_ERRORS = new Set([
  "not-allowed",
  "service-not-allowed",
  "audio-capture",
  "language-not-supported",
]);

/** Live preview of what is being said while `active`; empty otherwise. */
export function useLiveTranscript(active: boolean): string {
  const [transcript, setTranscript] = useState("");

  useEffect(() => {
    if (!active) return;
    const Ctor = recognitionConstructor();
    if (!Ctor) return;

    const recognition = new Ctor();
    recognition.lang = "it-IT";
    recognition.continuous = true;
    recognition.interimResults = true;

    // Chrome ends a session after a pause: text of the ended sessions is kept
    let earlier = "";
    let current = "";
    let stopped = false;

    recognition.onresult = (event) => {
      current = Array.from(event.results, (result) => result[0]?.transcript ?? "")
        .join(" ")
        .trim();
      setTranscript([earlier, current].filter(Boolean).join(" "));
    };
    recognition.onerror = (event) => {
      if (FATAL_ERRORS.has(event.error)) stopped = true;
    };
    recognition.onend = () => {
      earlier = [earlier, current].filter(Boolean).join(" ");
      current = "";
      if (stopped) return;
      try {
        recognition.start();
      } catch {
        stopped = true;
      }
    };

    try {
      recognition.start();
    } catch {
      return;
    }

    return () => {
      stopped = true;
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      recognition.abort();
      setTranscript("");
    };
  }, [active]);

  return active ? transcript : "";
}
