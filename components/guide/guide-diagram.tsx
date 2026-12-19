"use client";

import { cn } from "cn";
import { useTheme } from "next-themes";
import { useEffect, useId, useRef, useState } from "react";

/**
 * Mermaid diagram of the guide.
 *
 * Mermaid is a large dependency used by this page alone, so it is imported
 * dynamically the first time a diagram approaches the viewport: the guide
 * stays light for a reader who never scrolls to a diagram. Renders are queued
 * because `mermaid.render` shares a temporary DOM node and cannot run twice at
 * the same time.
 */
type Theme = "light" | "dark";

/**
 * Mermaid parses colours itself and understands neither `var()` nor `oklch()`,
 * so every colour is read from the app's CSS tokens at render time and
 * converted to a hex value. The tokens follow the theme class, hence the
 * diagrams follow the light or dark theme without a second palette here.
 */
function readToken(name: string): string {
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  const context = document.createElement("canvas").getContext("2d");
  if (!context || !value) return value;
  context.canvas.width = 1;
  context.canvas.height = 1;
  context.clearRect(0, 0, 1, 1);
  context.fillStyle = value;
  context.fillRect(0, 0, 1, 1);
  const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
  return `#${[r, g, b].map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

/** Mermaid theme variables, from the tokens of the current theme. */
function themeVariables() {
  const card = readToken("--card");
  const foreground = readToken("--foreground");
  const accent = readToken("--accent");
  const border = readToken("--border");
  const muted = readToken("--muted");
  const mutedForeground = readToken("--muted-foreground");
  return {
    background: card,
    primaryColor: accent,
    primaryTextColor: foreground,
    primaryBorderColor: border,
    lineColor: mutedForeground,
    secondaryColor: muted,
    tertiaryColor: card,
    mainBkg: accent,
    nodeBorder: border,
    clusterBkg: muted,
    clusterBorder: border,
    titleColor: foreground,
    textColor: foreground,
    edgeLabelBackground: card,
    actorBkg: accent,
    actorBorder: border,
    actorTextColor: foreground,
    signalColor: mutedForeground,
    signalTextColor: foreground,
    // Number badges are filled with the signal colour: the number takes the surface colour
    sequenceNumberColor: card,
    labelBoxBkgColor: muted,
    noteBkgColor: readToken("--guide-warn-fill"),
    noteTextColor: foreground,
    noteBorderColor: readToken("--guide-warn-stroke"),
  };
}

/**
 * Node classes the charts use (`A:::entity`, `class x outcome`): entity = the
 * main objects, step = neutral evidence/steps, outcome = a good end state,
 * danger = a closed/negative end, warn = needs attention, ai = done by the AI.
 *
 * Fill and stroke come from the `--guide-<class>-fill` and
 * `--guide-<class>-stroke` tokens in `app/theme.css`, which also colour the
 * legend swatches below: CSS follows the theme class, so the server and the
 * client render the same markup.
 */
const CLASS_NAMES = ["entity", "step", "outcome", "danger", "warn", "ai"];

function classDefs(): string {
  const foreground = readToken("--foreground");
  return CLASS_NAMES.map((name) => {
    const fill = readToken(`--guide-${name}-fill`);
    const stroke = readToken(`--guide-${name}-stroke`);
    const text =
      name === "entity" ? `${readToken("--primary-foreground")},font-weight:600` : foreground;
    return `    classDef ${name} fill:${fill},stroke:${stroke},color:${text}`;
  }).join("\n");
}

/** Appends the class definitions to flowcharts and state diagrams. */
function withClassDefs(chart: string) {
  const head = chart.trimStart();
  if (!head.startsWith("flowchart") && !head.startsWith("stateDiagram")) {
    return chart;
  }
  return `${chart}\n${classDefs()}`;
}

const CLASS_LABELS: Record<string, string> = {
  entity: "Entità principale",
  step: "Passo o prova",
  outcome: "Esito positivo",
  danger: "Chiusura",
  warn: "Da verificare",
  ai: "AI",
};

/** Classes a chart actually uses, in legend order. */
function usedClasses(chart: string) {
  return Object.keys(CLASS_LABELS).filter((name) =>
    new RegExp(`:::${name}\\b|\\bclass\\s[^\\n]*\\s${name}\\s*$`, "m").test(chart),
  );
}

/** Swatch colour of a legend entry, resolved by CSS from the current theme. */
function swatch(name: string) {
  return {
    background: `var(--guide-${name}-fill)`,
    borderColor: `var(--guide-${name}-stroke)`,
  };
}

type MermaidModule = typeof import("mermaid").default;

let mermaidPromise: Promise<MermaidModule> | null = null;
let configuredTheme: Theme | null = null;
let renderQueue: Promise<unknown> = Promise.resolve();
let renderCount = 0;

async function getMermaid(theme: Theme): Promise<MermaidModule> {
  mermaidPromise ??= import("mermaid").then((module) => module.default);
  const mermaid = await mermaidPromise;
  if (configuredTheme !== theme) {
    const isDark = theme === "dark";
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      theme: "base",
      // Follows the app theme, never the OS: the page can be light on a dark machine
      themeVariables: { ...themeVariables(), darkMode: isDark, fontSize: "15px" },
      fontFamily: getComputedStyle(document.body).fontFamily,
      // Mermaid 12 defaults to the ELK layout engine (~450 KB gzipped, pulled
      // as its own chunk); dagre draws these small box-and-arrow diagrams the
      // same and is already part of the core. The app map is not a Mermaid
      // diagram, so no layout here needs ELK.
      layout: "dagre",
      // Fit the column on desktop; the wrapper below keeps a readable floor on
      // a phone, where Mermaid would otherwise shrink the labels to nothing
      flowchart: {
        curve: "basis",
        htmlLabels: true,
        wrappingWidth: 150,
        nodeSpacing: 28,
        rankSpacing: 36,
        padding: 10,
      },
      state: { padding: 12 },
      sequence: {
        actorMargin: 28,
        width: 120,
        boxMargin: 8,
        messageMargin: 32,
        mirrorActors: false,
      },
    });
    configuredTheme = theme;
  }
  return mermaid;
}

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const next = renderQueue.then(task, task);
  renderQueue = next.catch(() => undefined);
  return next;
}

export function GuideDiagram({
  chart,
  title,
  caption,
  className,
}: {
  chart: string;
  title: string;
  caption?: string;
  className?: string;
}) {
  const { resolvedTheme } = useTheme();
  const reactId = useId();
  const hostRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [svg, setSvg] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [scrollable, setScrollable] = useState(false);
  const legend = usedClasses(chart);

  // Load Mermaid only when the diagram is about to become visible
  useEffect(() => {
    const host = hostRef.current;
    if (!host || typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: "600px 0px" },
    );
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!inView) return;
    const theme: Theme = resolvedTheme === "dark" ? "dark" : "light";
    let cancelled = false;

    enqueue(async () => {
      const id = `guide-diagram-${reactId.replace(/[^a-zA-Z0-9_-]/g, "")}-${renderCount++}`;
      try {
        const mermaid = await getMermaid(theme);
        const result = await mermaid.render(id, withClassDefs(chart));
        if (!cancelled) {
          setSvg(result.svg);
          setFailed(false);
        }
      } catch {
        if (!cancelled) setFailed(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [chart, inView, reactId, resolvedTheme]);

  // A wide diagram keeps its natural size and scrolls; say so instead of
  // hiding half of it behind an invisible scrollbar
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const check = () => setScrollable(host.scrollWidth > host.clientWidth + 4);
    check();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(check);
    observer.observe(host);
    return () => observer.disconnect();
  }, [svg]);

  return (
    <figure className={cn("m-0 flex flex-col gap-2", className)}>
      <span className="font-semibold text-muted-foreground text-xs uppercase tracking-wide">
        Schema · {title}
      </span>
      <div
        ref={hostRef}
        className="flex bg-card p-4 rounded-xl ring-1 ring-border overflow-x-auto"
      >
        {failed ? (
          // Never lose the content: the source is readable and copyable
          <pre className="m-auto w-full text-muted-foreground text-xs whitespace-pre-wrap">
            {chart}
          </pre>
        ) : svg ? (
          <div
            className="m-auto w-full min-w-0 [&_svg]:block [&_svg]:mx-auto [&_svg]:h-auto [&_svg]:max-w-full max-lg:[&_svg]:min-w-[680px]"
            // Mermaid returns its own sanitised SVG for our static source
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        ) : (
          <div
            aria-hidden
            className="flex flex-col justify-center items-center gap-2 m-auto min-h-44 w-full text-muted-foreground/70 text-xs"
          >
            <span className="bg-skeleton rounded-sm w-40 h-3 animate-pulse" />
            <span className="bg-skeleton rounded-sm w-56 h-3 animate-pulse" />
            <span className="bg-skeleton rounded-sm w-32 h-3 animate-pulse" />
          </div>
        )}
      </div>
      {legend.length > 0 && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground text-xs">
          {legend.map((name) => (
            <li key={name} className="flex items-center gap-1.5">
              <span
                aria-hidden
                className="border rounded-sm size-3"
                style={swatch(name)}
              />
              {CLASS_LABELS[name]}
            </li>
          ))}
        </ul>
      )}
      {scrollable && (
        <p className="text-muted-foreground text-xs">
          Diagramma più largo dello schermo: scorrilo in orizzontale.
        </p>
      )}
      {caption ? (
        <figcaption className="text-muted-foreground text-xs">{caption}</figcaption>
      ) : (
        <figcaption className="sr-only">{title}</figcaption>
      )}
    </figure>
  );
}
