import { or } from "@prisma/orm-postgres/orm-client";
import { db } from "@/lib/db";
import { containsPattern, countRows } from "@/lib/db-query";
import type { ActorType } from "@/lib/db-types";
import { POSITION_OWNER_ACTORS } from "@/lib/services/position-owner";
import {
  readUserDeletionSummary,
  type UserDeletionSummary,
} from "@/lib/services/user-deletion";
import { CacheTags } from "@/lib/utils/cache-utils";
import { cacheLife, cacheTag } from "next/cache";
import { toPaging, pageMeta, type PageMeta } from "./pagination";

export type UserOption = { id: string; name: string; email: string };

/** One user of the header selector: the app runs as this person. */
export type SelectableUser = { id: string; name: string; actor: ActorType };

/**
 * Every non-banned user ordered by name: the participant picker options.
 * Tagged users: a block, unblock or rename shows on the next load.
 */
export async function getUserOptions(): Promise<UserOption[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(CacheTags.USERS);

  return db.orm.public.User.where({ banned: false })
    .select("id", "name", "email")
    .orderBy((u) => u.name.asc())
    .all();
}

/**
 * Non-banned Responsabili and Amministratori ordered by name: the
 * "Responsabile" options of a position. An Intervistatore is never offered.
 */
export async function getPositionOwnerOptions(): Promise<UserOption[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(CacheTags.USERS);

  return db.orm.public.User.where({ banned: false })
    .where((u) => u.actor.in([...POSITION_OWNER_ACTORS]))
    .select("id", "name", "email")
    .orderBy((u) => u.name.asc())
    .all();
}

/**
 * Every non-banned user with their actor, ordered by actor and name: the
 * header selector options. Tagged users: an actor change or a ban shows on
 * the next load.
 */
export async function getSelectableUsers(): Promise<SelectableUser[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(CacheTags.USERS);

  return db.orm.public.User.where({ banned: false })
    .select("id", "name", "actor")
    .orderBy([(u) => u.actor.asc(), (u) => u.name.asc()])
    .all();
}

// ============================================================================
// User management reads (callers are admin-guarded pages)
// ============================================================================

export type UserListItem = {
  id: string;
  name: string;
  email: string;
  actor: ActorType;
  banned: boolean;
  createdAt: Date;
};

export type UserDetail = UserListItem & {
  firstName: string | null;
  lastName: string | null;
  jobTitle: string | null;
  department: string | null;
  banReason: string | null;
};

export type UsersFilterParams = {
  search?: string;
  actor?: ActorType | "all";
  page?: number;
  pageSize?: number;
};

export type PaginatedUsers = PageMeta & {
  users: UserListItem[];
};

export type UserActivity = { lastLoginAt: Date | null; activeSessions: number };

export type UserSessionRow = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  expiresAt: Date;
  ipAddress: string | null;
  userAgent: string | null;
};

/**
 * Paginated users, searched by name or email, ordered by name.
 * Tagged users: invalidated by invalidateUserCache after every user change.
 */
export async function getUsersPage(
  params?: UsersFilterParams,
): Promise<PaginatedUsers> {
  "use cache";
  cacheLife("minutes");
  cacheTag(CacheTags.USERS);

  const { search, actor, page, pageSize } = params ?? {};
  const paging = toPaging(page, pageSize);
  const searchTerm = search?.trim();

  const matching = db.orm.public.User.with(
    (q) =>
      searchTerm &&
      q.where((u) =>
        or(
          u.name.ilike(containsPattern(searchTerm)),
          u.email.ilike(containsPattern(searchTerm)),
        ),
      ),
  ).with((q) => (actor && actor !== "all" ? q.where({ actor }) : null));

  const [rows, totalCount] = await Promise.all([
    matching
      .select("id", "name", "email", "actor", "banned", "createdAt")
      .orderBy([(u) => u.name.asc(), (u) => u.createdAt.asc()])
      .offset(paging.skip)
      .limit(paging.take)
      .all(),
    countRows(matching),
  ]);

  return {
    users: rows.map((row) => ({
      ...row,
      banned: row.banned === true,
    })),
    ...pageMeta(totalCount, paging),
  };
}

/**
 * One user for the detail page, or null when missing.
 * Tagged users: invalidated by invalidateUserCache after every user change.
 */
export async function getUserDetail(userId: string): Promise<UserDetail | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(CacheTags.USERS);

  const row = await db.orm.public.User.where({ id: userId })
    .select(
      "id",
      "name",
      "email",
      "actor",
      "jobTitle",
      "department",
      "banned",
      "createdAt",
      "firstName",
      "lastName",
      "banReason",
    )
    .first();

  if (!row) return null;

  return {
    ...row,
    banned: row.banned === true,
  };
}

/**
 * Last access and number of active sessions per user. Live data, not cached:
 * callers await connection() first. Every requested id is present.
 */
export async function getUsersActivity(
  userIds: string[],
  now: Date = new Date(),
): Promise<Record<string, UserActivity>> {
  if (userIds.length === 0) return {};

  const [users, counts] = await Promise.all([
    db.orm.public.User.where((u) => u.id.in(userIds))
      .select("id", "lastLoginAt")
      .all(),
    db.orm.public.Session.where((s) => s.userId.in(userIds))
      .where((s) => s.expiresAt.gt(now))
      .groupBy("userId")
      .aggregate((sessions) => ({ active: sessions.count() })),
  ]);

  const activity: Record<string, UserActivity> = {};
  for (const id of userIds) {
    const user = users.find((u) => u.id === id);
    const count = counts.find((c) => c.userId === id);
    activity[id] = {
      lastLoginAt: user?.lastLoginAt ?? null,
      activeSessions: count?.active ?? 0,
    };
  }
  return activity;
}

/**
 * Active (not expired) sessions of a user, newest first. Live data, not
 * cached: callers await connection() first. The session token is never read.
 */
export async function getUserSessions(
  userId: string,
  now: Date = new Date(),
): Promise<UserSessionRow[]> {
  return db.orm.public.Session.where({ userId })
    .where((s) => s.expiresAt.gt(now))
    .select(
      "id",
      "createdAt",
      "updatedAt",
      "expiresAt",
      "ipAddress",
      "userAgent",
    )
    .orderBy((s) => s.createdAt.desc())
    .all();
}

/**
 * Counts interview participations and transferable records before deleting a
 * user. Live read, not cached: callers await connection() first.
 */
export async function getUserDeletionSummary(
  userId: string,
): Promise<UserDeletionSummary> {
  return readUserDeletionSummary(db, userId);
}
