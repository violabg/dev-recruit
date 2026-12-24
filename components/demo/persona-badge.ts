import type { DemoStep } from "@/lib/demo/walkthrough";
import { Globe, UserRound } from "lucide-react";

/** The colours, icon and label of who acts in a step */
export function personaBadgeStyles(step: DemoStep) {
  if (!step.persona) {
    return {
      banner: "border-border bg-muted/60 text-foreground",
      pill: "bg-background text-muted-foreground border-border",
      icon: Globe,
      label: "Sito pubblico · Candidato",
    };
  }
  if (step.persona.tone === "owner") {
    return {
      banner: "border-primary/25 bg-primary/8 text-foreground",
      pill: "bg-primary/15 text-primary-ink border-primary/30",
      icon: UserRound,
      label: `${step.persona.name} · ${step.persona.roleLabel}`,
    };
  }
  return {
    banner: "border-success/30 bg-success/10 text-foreground",
    pill: "bg-success/15 text-success border-success/30",
    icon: UserRound,
    label: `${step.persona.name} · ${step.persona.roleLabel}`,
  };
}
