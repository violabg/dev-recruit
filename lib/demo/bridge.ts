export const DEMO_BRIDGE_CHANNEL = "devrecruit-demo-bridge";
export const DEMO_APP_WINDOW_NAME = "devrecruit-demo-app";
export const DEMO_CANDIDATE_WINDOW_NAME = "devrecruit-demo-candidate";
export const DEMO_GUIDE_WINDOW_NAME = "devrecruit-demo-guide";

export type DemoAutoDriveStep = {
  ref: string;
  action: string;
  args?: unknown[];
};

export type DemoBridgeMessage =
  | { type: "ping"; id: string }
  | {
      type: "pong";
      id: string;
      pathname: string;
      search?: string;
      personaEmail?: string;
    }
  | {
      type: "location";
      pathname: string;
      search?: string;
      personaEmail?: string;
    }
  | { type: "disconnect" }
  | { type: "navigate"; href: string; hardReload?: boolean }
  | { type: "refresh"; fallbackHref?: string }
  | {
      type: "highlight";
      label: string;
      /** 1-based action badge shown on the floating highlight overlay */
      stepIndex?: number;
      /** Optional short caption shown beside the highlighted element */
      caption?: string;
      /** When true, keeps watching the DOM if the target mounts later (e.g. a dialog) */
      persistent?: boolean;
    }
  | { type: "highlight-result"; label: string; found: boolean }
  | { type: "target-interacted"; label: string }
  | { type: "clear-highlight" }
  | {
      type: "act";
      id: string;
      mode?: "act" | "stage";
      summary?: string;
      steps: DemoAutoDriveStep[];
    }
  | { type: "act-result"; id: string; ok: boolean; error?: string }
  | { type: "undo-demo" };

export function createDemoBridgeChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
    return null;
  }
  try {
    return new BroadcastChannel(DEMO_BRIDGE_CHANNEL);
  } catch {
    return null;
  }
}

export function openDemoCompanionWindow(): void {
  if (typeof window === "undefined") return;
  const width = Math.min(520, Math.max(420, Math.round(window.screen.availWidth * 0.35)));
  const height = Math.max(700, window.screen.availHeight - 60);
  const left = Math.max(0, window.screen.availWidth - width);
  const features = `popup=yes,width=${width},height=${height},left=${left},top=24,resizable=yes,scrollbars=yes`;
  const popup = window.open("/demo", DEMO_GUIDE_WINDOW_NAME, features);
  popup?.focus();
}
