"use client";

import { createParts } from "@ui-sdk/react/primitive";
import { chatLog, promptComposer } from "./copilot-primitives";

const {
  Root: ChatLog,
  Log: ChatLogViewport,
  Jump: ChatLogJump,
} = createParts(chatLog, {
  root: "div",
  log: "div",
  jump: "button",
});

const { Root: PromptComposer, Input: PromptComposerInput } = createParts(
  promptComposer,
  {
    input: "textarea",
  },
);

export {
  ChatLog,
  ChatLogViewport,
  ChatLogJump,
  PromptComposer,
  PromptComposerInput,
};
