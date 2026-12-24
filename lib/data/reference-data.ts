import { cacheLife, cacheTag } from "next/cache";
import { cache } from "react";
import {
  ReferenceCategory,
  referenceCategoryLabels,
} from "../constants/reference-categories";
import { db } from "@/lib/db";
import { CacheTags, entityTag } from "../utils/cache-utils";

/** Reference data the position fields choose from */
export interface PositionFieldOptions {
  allSkills: { label: string; value: string; category: string }[];
  allSoftSkills: { label: string; value: string }[];
  experienceLevels: string[];
  contractTypes: string[];
}

export const getReferenceDataByCategory = cache(
  async (category: ReferenceCategory) => {
    "use cache";
    cacheLife("hours");
    cacheTag(CacheTags.REFERENCE_DATA, entityTag.referenceCategory(category));

    return await db.orm.public.ReferenceData.where({ category, isActive: true })
      .select("id", "label", "category", "order", "isActive")
      .orderBy((r) => r.order.asc())
      .all();
  }
);

/**
 * Reference data the position form chooses from (skills grouped by category,
 * soft skills, experience levels, contract types).
 */
export async function getPositionFieldOptions(): Promise<PositionFieldOptions> {
  const [
    programmingLanguages,
    frameworks,
    databases,
    tools,
    aiSkills,
    softSkills,
    experienceLevels,
    contractTypes,
  ] = await Promise.all([
    getReferenceDataByCategory("programmingLanguage"),
    getReferenceDataByCategory("framework"),
    getReferenceDataByCategory("database"),
    getReferenceDataByCategory("tool"),
    getReferenceDataByCategory("ai_skill"),
    getReferenceDataByCategory("soft_skill"),
    getReferenceDataByCategory("experience_level"),
    getReferenceDataByCategory("contract_type"),
  ]);

  const skillsOf = (
    items: { label: string }[],
    category: keyof typeof referenceCategoryLabels,
  ) =>
    items.map((item) => ({
      label: item.label,
      value: item.label,
      category: referenceCategoryLabels[category],
    }));

  return {
    allSkills: [
      ...skillsOf(programmingLanguages, "programmingLanguage"),
      ...skillsOf(frameworks, "framework"),
      ...skillsOf(databases, "database"),
      ...skillsOf(tools, "tool"),
      ...skillsOf(aiSkills, "ai_skill"),
    ],
    allSoftSkills: softSkills.map((item) => ({ label: item.label, value: item.label })),
    experienceLevels: experienceLevels.map((item) => item.label),
    contractTypes: contractTypes.map((item) => item.label),
  };
}
