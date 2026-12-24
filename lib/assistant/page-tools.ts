/**
 * The assistant's tools that run in the browser, on the page the user has
 * open: reading its controls, acting on them, staging a preview, moving to
 * another page.
 */

import type { StagedChange } from "@ui-sdk/react/history";
import { elementOf } from "@ui-sdk/core/observe";
import { getUiSdkAgent, highlightAgentRefs } from "@/lib/ui-sdk-agent";
import { savesByItself } from "./autosaved-pages";
import { readPageControls } from "./follow-up-prompts";

type Agent = NonNullable<ReturnType<typeof getUiSdkAgent>>;

export type PageToolContext = {
  /** The user stopped the turn: waits end early */
  isStopped: () => boolean;
  push: (path: string) => void;
  setNavigating: (navigating: boolean) => void;
  stage: (
    summary: string,
    changes: StagedChange[],
  ) => Promise<readonly unknown[]>;
  /** The action under way, for the stop button */
  abortControllerRef: { current: AbortController | null };
};

function compactSnapshot(items: ReturnType<Agent["snapshot"]>) {
  return items
    .filter((item) => item.component !== "tooltip" && !item.offPage)
    .map((item) => {
      const clean = { ...item };
      delete clean.source;
      return clean;
    });
}

async function waitForRouteChange(
  pathBefore: string,
  isStopped: () => boolean,
): Promise<string | undefined> {
  if (typeof window === "undefined") return undefined;
  const maxAttempts = 20; // ~3s total (20 * 150ms)
  for (let i = 0; i < maxAttempts && !isStopped(); i++) {
    await new Promise((resolve) => window.setTimeout(resolve, 150));
    if (window.location.pathname !== pathBefore) {
      const destination = window.location.pathname;
      // Allow the destination route's UI SDK controls to finish mounting.
      await new Promise((resolve) => window.setTimeout(resolve, 350));
      return destination;
    }
  }
  return undefined;
}

async function waitForTargetRoute(
  targetPath: string,
  isStopped: () => boolean,
): Promise<{ arrived: boolean; currentPath: string }> {
  if (typeof window === "undefined") {
    return { arrived: false, currentPath: "" };
  }
  const parsed = new URL(targetPath, window.location.origin);
  const matchesTarget = () =>
    window.location.pathname === parsed.pathname &&
    (!parsed.search || window.location.search === parsed.search);

  const maxAttempts = 42; // ~5s total (42 * 120ms)
  for (let i = 0; i < maxAttempts && !isStopped(); i++) {
    if (matchesTarget()) {
      // Allow the destination route's UI SDK controls to finish mounting.
      await new Promise((resolve) => window.setTimeout(resolve, 250));
      return {
        arrived: true,
        currentPath: `${window.location.pathname}${window.location.search}`,
      };
    }
    await new Promise((resolve) => window.setTimeout(resolve, 120));
  }
  return {
    arrived: matchesTarget(),
    currentPath: `${window.location.pathname}${window.location.search}`,
  };
}

/** Runs a page tool and hands its output, or its error, to `emit`. */
export async function runPageTool(
  agent: Agent,
  { toolName: name, input }: { toolName: string; input: unknown },
  ctx: PageToolContext,
  emit: (output: unknown) => void,
): Promise<void> {
  try {
    if (name === "snapshot") {
      const rawSnapshot = agent.snapshot();
      const controls = compactSnapshot(rawSnapshot);
      const links = readPageControls(rawSnapshot)
        .links.filter((link) => link.label.length > 0)
        .slice(0, 25);
      emit({ controls, links });
      return;
    }

    if (name === "query") {
      const output = await agent.query(
        (input ?? {}) as Parameters<typeof agent.query>[0],
      );
      emit(output);
      return;
    }

    if (name === "stageSuggestions") {
      const payload = input as {
        summary?: string;
        changes?: StagedChange[];
      };
      const applied = await ctx.stage(
        payload.summary ?? "Modifiche proposte dall'assistente",
        payload.changes ?? [],
      );
      emit({
        ok: applied.length > 0,
        appliedCount: applied.length,
        applied,
        ...(applied.length > 0 && savesByItself(window.location.pathname)
          ? { savedInDraft: true }
          : {}),
      });
      return;
    }

    if (name === "navigate") {
      const { path } = (input ?? {}) as { path?: string };
      if (!path || !path.startsWith("/dashboard")) {
        emit({ error: "Percorso non consentito" });
        return;
      }
      const parsed =
        typeof window !== "undefined"
          ? new URL(path, window.location.origin)
          : null;
      const alreadyHere =
        parsed !== null &&
        window.location.pathname === parsed.pathname &&
        (!parsed.search || window.location.search === parsed.search);

      if (alreadyHere) {
        emit({
          ok: true,
          navigatedTo: `${window.location.pathname}${window.location.search}`,
          arrived: true,
          alreadyOnPage: true,
        });
        return;
      }

      ctx.setNavigating(true);
      try {
        ctx.push(path);
        const { arrived, currentPath } = await waitForTargetRoute(
          path,
          ctx.isStopped,
        );
        emit({
          ok: arrived,
          navigatedTo: currentPath || path,
          arrived,
        });
      } finally {
        ctx.setNavigating(false);
      }
      return;
    }

    if (name === "act") {
      const pathBefore =
        typeof window !== "undefined" ? window.location.pathname : "";
      const actInput = input as Parameters<typeof agent.act>[0];
      const currentControls = agent.snapshot();
      const pressedSubmit = Boolean(
        actInput.steps?.some((step) => {
          if (step.action !== "press") return false;
          const matched = currentControls.find(
            (c) => c.ref === step.ref || c.label === step.ref,
          );
          const resolvedRef = matched?.ref ?? step.ref;
          try {
            const el = elementOf(resolvedRef);
            return (
              el instanceof HTMLButtonElement &&
              (el.type === "submit" || el.closest("form") !== null)
            );
          } catch {
            return false;
          }
        }),
      );

      const controller = new AbortController();
      ctx.abortControllerRef.current = controller;
      const output = await agent.act(actInput, {
        signal: controller.signal,
      });
      if (ctx.abortControllerRef.current === controller) {
        ctx.abortControllerRef.current = null;
      }
      const changedRefs = output.steps
        .filter((step) => (step.changes?.length ?? 0) > 0)
        .map((step) => step.ref);
      if (changedRefs.length > 0) {
        highlightAgentRefs(changedRefs);
      }

      // If a form submit button was pressed, give Next.js Server Action
      // redirects a brief window to settle so follow-up steps (e.g.
      // "salva e pubblica") see the destination page.
      const navigatedTo = pressedSubmit
        ? await waitForRouteChange(pathBefore, ctx.isStopped)
        : undefined;

      const payload = navigatedTo ? { ...output, navigatedTo } : output;
      emit(
        output.ok
          ? payload
          : {
              ...payload,
              hint: "Controllo non trovato o ref scaduto: chiama snapshot per leggere i controlli attuali della pagina.",
            },
      );
      return;
    }

    emit({ error: `Strumento non supportato: ${name}` });
  } catch (err) {
    emit({
      error: err instanceof Error ? err.message : "Errore durante l'azione UI",
    });
  }
}
