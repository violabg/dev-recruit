import { PresetsTable } from "@/components/presets/presets-table";
import type { Preset } from "@/lib/data/presets";

type PresetsClientProps = {
  presets: Preset[];
  canManage: boolean;
};

export function PresetsClient({ presets, canManage }: PresetsClientProps) {
  return <PresetsTable presets={presets} canManage={canManage} />;
}
