import { buttonVariants } from "@/components/ui/button";

import { Plus } from "lucide-react";
import Link from "next/link";

type NewExerciseButtonProps = {
  size?: "default" | "sm" | "lg" | "icon";
  variant?: "default" | "outline" | "ghost" | "link";
  className?: string;
};

/**
 * Reusable button component for creating a new exercise
 * Used in both page header and empty state
 */
export function NewExerciseButton({
  size = "sm",
  variant = "default",
  className,
}: NewExerciseButtonProps) {
  return (
    <Link
      href="/dashboard/exercises/new"
      className={buttonVariants({ variant, size, className })}
    >
      <Plus className="mr-1 size-4" />
      Nuovo esercizio
    </Link>
  );
}
