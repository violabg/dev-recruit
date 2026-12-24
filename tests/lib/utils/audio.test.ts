import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_AUDIO_BYTES, recordSpeech } from "@/lib/utils/audio";

/** A recorder that writes as many bytes as its rate and the time passed say */
class FakeRecorder {
  static rate: number | undefined;
  audioBitsPerSecond: number;
  mimeType = "audio/webm;codecs=opus";
  ondataavailable?: (event: { data: Blob }) => void;
  onstop?: () => void;
  private startedAt = 0;
  constructor(_stream: MediaStream, options: { audioBitsPerSecond: number }) {
    this.audioBitsPerSecond = FakeRecorder.rate ?? options.audioBitsPerSecond;
  }
  start() {
    this.startedAt = Date.now();
  }
  stop() {
    const seconds = (Date.now() - this.startedAt) / 1000;
    const bytes = Math.round((this.audioBitsPerSecond / 8) * seconds);
    this.ondataavailable?.({ data: new Blob([new Uint8Array(bytes)]) });
    this.onstop?.();
  }
}

const MINUTE = 60_000;

describe("recordSpeech", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    FakeRecorder.rate = undefined;
    vi.stubGlobal("MediaRecorder", FakeRecorder);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("hands over the whole recording, once, when it is stopped", () => {
    const onStop = vi.fn();
    const recorder = recordSpeech({} as MediaStream, onStop);
    vi.advanceTimersByTime(2 * MINUTE);
    expect(onStop).not.toHaveBeenCalled();

    recorder.stop();
    vi.advanceTimersByTime(60 * MINUTE);

    expect(onStop).toHaveBeenCalledOnce();
    const [recording] = onStop.mock.calls[0] as [Blob];
    expect(recording.size).toBe(480_000);
    expect(recording.type).toBe("audio/webm;codecs=opus");
  });

  it.each([
    ["the rate asked for", undefined, 14 * MINUTE],
    ["a higher rate, chosen by the browser", 128_000, 3 * MINUTE],
  ])("stops by itself before the recording is too large, at %s", (_name, rate, stillGoing) => {
    FakeRecorder.rate = rate;
    const onStop = vi.fn();
    recordSpeech({} as MediaStream, onStop);
    vi.advanceTimersByTime(stillGoing);
    expect(onStop).not.toHaveBeenCalled();

    vi.advanceTimersByTime(60 * MINUTE);

    expect(onStop).toHaveBeenCalledOnce();
    const [recording] = onStop.mock.calls[0] as [Blob];
    expect(recording.size).toBeLessThan(MAX_AUDIO_BYTES);
  });
});
