/** Small helpers over the queries of `lib/db.ts`. They import no client, so any module can use them. */

import type { AggregateSelector } from "@prisma/orm-postgres/orm-client";

type Countable = {
  aggregate(
    spec: (aggregate: { count(): AggregateSelector<number> }) => {
      total: AggregateSelector<number>;
    },
  ): Promise<{ total: number }>;
};

/** How many rows match the query */
export async function countRows(query: Countable): Promise<number> {
  const { total } = await query.aggregate((aggregate) => ({
    total: aggregate.count(),
  }));
  return total;
}

/** The `ilike` pattern of the texts that contain `text`, with its own `%`, `_` and `\` taken literally */
export function containsPattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, "\\$&")}%`;
}
