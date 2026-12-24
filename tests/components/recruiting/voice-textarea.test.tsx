import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { transcribe, microphone } = vi.hoisted(() => ({
  transcribe: vi.fn(),
  microphone: { released: false, state: "inactive" },
}));
vi.mock("@/lib/actions/transcription", () => ({ transcribeAudioAction: transcribe }));
vi.mock("@/components/ui/live-waveform", () => ({ LiveWaveform: () => null }));
// The browser's recorder: `stop()` hands over the recording a moment later
vi.mock("@/lib/utils/audio", () => ({
  recordSpeech: (_stream: unknown, onStop: (recording: Blob) => void) => {
    microphone.state = "recording";
    return {
      get state() {
        return microphone.state;
      },
      stop: () => {
        microphone.state = "inactive";
        queueMicrotask(() => onStop(new Blob(["voce"])));
      },
    };
  },
}));

import { VoiceTextarea } from "@/components/recruiting/voice-textarea";

function Answer({ initial }: { initial: string }) {
  const [value, setValue] = useState<string | null>(initial);
  return <VoiceTextarea value={value} onChange={setValue} exerciseAttemptToken="t" />;
}

const press = (name: string) =>
  act(async () => void fireEvent.click(screen.getByRole("button", { name })));

beforeEach(() => {
  microphone.released = false;
  transcribe.mockResolvedValue({ success: true, text: "detto a voce" });
  vi.stubGlobal("navigator", {
    ...navigator,
    mediaDevices: {
      getUserMedia: async () => ({
        getTracks: () => [{ stop: () => (microphone.released = true) }],
      }),
    },
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("VoiceTextarea", () => {
  it("adds the transcription after what was typed while recording", async () => {
    render(<Answer initial="prima" />);
    await press("Registra risposta");
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "prima e durante" } });
    await press("Ferma");

    expect(screen.getByRole("textbox")).toHaveValue("prima e durante detto a voce");
    expect(microphone.released).toBe(true);
  });

  it("ends the recording, with no transcription, when the question is left", async () => {
    const { unmount } = render(<Answer initial="" />);
    await press("Registra risposta");
    await act(async () => unmount());

    expect(microphone).toMatchObject({ state: "inactive", released: true });
    expect(transcribe).not.toHaveBeenCalled();
  });
});
