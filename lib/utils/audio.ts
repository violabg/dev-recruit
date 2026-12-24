import { MAX_UPLOAD_BYTES } from "./file-validation";

/** Largest accepted recording: like every file sent to the app */
export const MAX_AUDIO_BYTES = MAX_UPLOAD_BYTES;

/** Plenty for speech; left to itself, a browser may use several times as much */
const SPEECH_BITS_PER_SECOND = 32_000;

/** How long a recording at this rate fits in MAX_AUDIO_BYTES, less a tenth since the rate is an average */
const longestRecordingMs = (bitsPerSecond: number) =>
  ((MAX_AUDIO_BYTES * 8) / bitsPerSecond) * 0.9 * 1000;

/**
 * Records speech from the microphone until `stop()`. After about 15 minutes it
 * stops by itself, so that a long recording is transcribed, never refused.
 */
export function recordSpeech(
  stream: MediaStream,
  onStop: (recording: Blob) => void,
): MediaRecorder {
  const recorder = new MediaRecorder(stream, {
    audioBitsPerSecond: SPEECH_BITS_PER_SECOND,
  });
  const chunks: Blob[] = [];
  // The rate the browser chose: it may be higher than the one asked for
  const bitsPerSecond = recorder.audioBitsPerSecond || SPEECH_BITS_PER_SECOND;
  const limit = setTimeout(
    () => recorder.stop(),
    longestRecordingMs(bitsPerSecond),
  );

  recorder.ondataavailable = ({ data }) => {
    if (data.size > 0) chunks.push(data);
  };
  recorder.onstop = () => {
    clearTimeout(limit);
    onStop(new Blob(chunks, { type: recorder.mimeType || "audio/webm" }));
  };
  recorder.start();
  return recorder;
}
