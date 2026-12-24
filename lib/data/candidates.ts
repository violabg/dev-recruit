import { and, or, type CollectionRowOf } from "@prisma/orm-postgres/orm-client";
import { db } from "@/lib/db";
import { containsPattern, countRows } from "@/lib/db-query";
import { APPLICATION_STAGE_VALUES, type ApplicationStage } from "@/lib/schemas";
import { CacheTags, entityTag } from "@/lib/utils/cache-utils";
import { cacheLife, cacheTag } from "next/cache";
import { toPaging, pageMeta, type PageMeta } from "./pagination";

/** A candidate with its applications, most recent activity first, and its exercise attempts */
const withRelations = db.orm.public.Candidate.fragment((c) =>
  c
    .include("applications", (a) =>
      a
        .include("position", (p) =>
          p
            .select("id", "title", "experienceLevel", "status")
            .include("owner", (u) => u.select("id", "name")),
        )
        .include("phases", (p) =>
          p
            .select("positionPhaseId", "status")
            .include("positionPhase", (p) => p.select("name", "order"))
            .orderBy((p) => p.positionPhase.order.desc()),
        )
        .orderBy((a) => a.stageChangedAt.desc()),
    )
    .include("exerciseAttempts", (e) =>
      e.select("id", "status", "createdAt").orderBy((e) => e.createdAt.desc()),
    ),
);

export type CandidateWithRelations = CollectionRowOf<
  ReturnType<typeof withRelations>
>;

export type FetchCandidatesParams = {
  search?: string;
  /** An ApplicationStage or "all" */
  stage?: string;
  /** A position id or "all" */
  positionId?: string;
  /** "newest" | "oldest" | "name" */
  sort?: string;
  page?: number;
  pageSize?: number;
};

export type PaginatedCandidates = PageMeta & {
  candidates: CandidateWithRelations[];
};

const isApplicationStage = (value: string): value is ApplicationStage =>
  (APPLICATION_STAGE_VALUES as readonly string[]).includes(value);

const matchingCandidates = ({
  search,
  stage,
  positionId,
}: Pick<FetchCandidatesParams, "search" | "stage" | "positionId">) => {
  const stageFilter =
    stage && stage !== "all" && isApplicationStage(stage) ? stage : null;
  const positionFilter =
    positionId && positionId !== "all" ? positionId : null;

  return db.orm.public.Candidate.with(
    (q) =>
      (stageFilter !== null || positionFilter !== null) &&
      // Both conditions apply to the same application
      q.where((c) =>
        c.applications.some((a) =>
          and(
            ...(stageFilter ? [a.stage.eq(stageFilter)] : []),
            ...(positionFilter ? [a.positionId.eq(positionFilter)] : []),
          ),
        ),
      ),
  ).with(
    (q) =>
      search &&
      q.where((c) =>
        or(
          c.firstName.ilike(containsPattern(search)),
          c.lastName.ilike(containsPattern(search)),
          c.email.ilike(containsPattern(search)),
        ),
      ),
  );
};

export async function getFilteredCandidates(
  params?: FetchCandidatesParams
): Promise<PaginatedCandidates> {
  "use cache";
  cacheLife("hours");
  // Joins applications (positions, phases) + exercise attempts
  cacheTag(
    CacheTags.CANDIDATES,
    CacheTags.POSITIONS,
    CacheTags.APPLICATION_PHASES,
    CacheTags.EXERCISE_ATTEMPTS,
  );

  const {
    search = "",
    stage = "all",
    positionId = "all",
    sort = "newest",
    page,
    pageSize,
  } = params ?? {};

  // Ensure page and pageSize are valid positive numbers
  const paging = toPaging(page, pageSize);
  const matching = matchingCandidates({ search, stage, positionId });

  const [candidates, totalCount] = await Promise.all([
    matching
      .with(withRelations)
      .orderBy((c) => {
        if (sort === "name") return c.lastName.asc();
        return sort === "oldest" ? c.createdAt.asc() : c.createdAt.desc();
      })
      .offset(paging.skip)
      .limit(paging.take)
      .all(),
    countRows(matching),
  ]);

  return {
    candidates,
    ...pageMeta(totalCount, paging),
  };
}

export const getCandidateWithDetails = async (
  id: string
): Promise<CandidateWithRelations | null> => {
  "use cache";
  cacheLife("hours");
  cacheTag(entityTag.candidate(id));

  const candidate = await db.orm.public.Candidate.where({ id })
    .with(withRelations)
    .first();
  if (!candidate) return null;

  cacheTag(
    ...candidate.applications.map((row) => entityTag.position(row.positionId)),
    ...candidate.exerciseAttempts.map((row) => entityTag.exerciseAttempt(row.id)),
  );

  return candidate;
};

/**
 * One candidate as offered by the association picker on the position page.
 * `applications` holds every application, withdrawn included, with the
 * position title.
 */
export type CandidatePickerOption = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  doNotContact: boolean;
  createdAt: Date;
  applications: {
    positionId: string;
    positionTitle: string;
    stage: ApplicationStage;
  }[];
};

/**
 * Every candidate with its applications, for the existing-candidate picker.
 * Every signed-in user sees every candidate: no per-user filter.
 */
export async function getCandidatePickerOptions(): Promise<
  CandidatePickerOption[]
> {
  "use cache";
  cacheLife("hours");
  // Reads candidates + applications (positions, stages) + position titles
  cacheTag(
    CacheTags.CANDIDATES,
    CacheTags.POSITIONS,
    CacheTags.APPLICATION_PHASES,
  );

  const rows = await db.orm.public.Candidate.select(
    "id",
    "firstName",
    "lastName",
    "email",
    "doNotContact",
    "createdAt",
  )
    .include("applications", (a) =>
      a
        .select("positionId", "stage")
        .include("position", (p) => p.select("title")),
    )
    .orderBy([(c) => c.lastName.asc(), (c) => c.firstName.asc()])
    .all();

  return rows.map((r) => ({
    id: r.id,
    firstName: r.firstName,
    lastName: r.lastName,
    email: r.email,
    doNotContact: r.doNotContact,
    createdAt: r.createdAt,
    applications: r.applications.map((a) => ({
      positionId: a.positionId,
      positionTitle: a.position.title,
      stage: a.stage,
    })),
  }));
}

/**
 * Returns last N candidates for generateStaticParams.
 * Used to pre-render most recent candidate detail pages at build time.
 */
export const getRecentCandidateIds = async (limit = 100): Promise<string[]> => {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.CANDIDATES);

  const candidates = await db.orm.public.Candidate.select("id")
    .orderBy((c) => c.createdAt.desc())
    .limit(limit)
    .all();

  return candidates.map((c) => c.id);
};
