"use client";

import { useState } from "react";
import { DictationButton } from "./dictation-button";
import { RewriteButton } from "./rewrite-button";

/** Appends dictated text to what is already written, with one space between. */
export function appendDictation(current: string, dictated: string): string {
  const head = current.trimEnd();
  const tail = dictated.trim();
  if (!tail) return current;
  return head ? `${head} ${tail}` : tail;
}

/** `footer` of a TextareaField that adds dictation and AI rewrite. */
export function noteActionsFooter(field: {
  value: string;
  onChange: (text: string) => void;
}) {
  return <NoteActions value={field.value} onChange={field.onChange} />;
}

/**
 * Actions of a text written by a person: dictation (appends to the text) and
 * AI rewrite (better form, same content). Each blocks the other while busy.
 */
export function NoteActions({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (text: string) => void;
  disabled?: boolean;
}) {
  const [rewriting, setRewriting] = useState(false);

  return (
    <DictationButton
      disabled={disabled || rewriting}
      onText={(dictated) => onChange(appendDictation(value, dictated))}
    >
      {(dictating) => (
        <RewriteButton
          value={value}
          onChange={onChange}
          disabled={disabled || dictating}
          onPendingChange={setRewriting}
        />
      )}
    </DictationButton>
  );
}
