import { buttonVariants } from "@/components/ui/button";
import { getApplicationDetail } from "@/lib/data/applications";
import { getNextAction } from "@/lib/utils/next-action";
import Link from "next/link";

type Props = {
  params: Promise<{ id: string }>;
  showAction?: boolean;
};

/** Next action of the application, computed on the server. */
export async function NextActionSection({ params }: Props) {
  const { id } = await params;
  const detail = await getApplicationDetail(id);

  if (!detail) return null;

  const action = getNextAction(detail);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 bg-primary/10 px-4 py-3 rounded-xl">
      <div className="flex flex-col gap-0.5">
        <span className="font-semibold text-primary-ink text-xs">
          Prossima azione
        </span>
        <span className="font-display font-semibold text-heading">
          {action.label}
        </span>
      </div>
      {action.href && (
        <Link href={action.href as never} className={buttonVariants({ size: "sm" })}>
          {action.label}
        </Link>
      )}
    </div>
  );
}
