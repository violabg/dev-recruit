import type { Route } from "next";
import { routes } from "@/lib/routes";
import PageHeader from "@/components/page-header";
import { SECTIONS } from "@/components/dashboard/sections";
import { buttonVariants } from "@/components/ui/button";
import { UrlPagination } from "@/components/ui/url-pagination";
import { UsersTable } from "@/components/users/users-table";
import { ACTOR_TYPE_OPTIONS } from "@/lib/presentation/user";
import { UrlSearchBar } from "@/components/url-filters";
import { requireAdminPage } from "@/lib/auth-server";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import { getUsersActivity, getUsersPage } from "@/lib/data/users";
import { isPocMode } from "@/lib/poc";
import type { ActorType } from "@/lib/prisma/client";
import { sectionTrail } from "@/components/breadcrumbs";
import { Plus } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { UsersListSkeleton } from "./fallbacks";
import { parsePageParam } from "@/lib/data/pagination";

type UsersSearchParams = Promise<{
  search?: string;
  actor?: string;
  page?: string;
}>;

const ACTOR_FILTERS: { value: ActorType | "all"; label: string }[] = [
  { value: "all", label: "Tutti" },
  ...ACTOR_TYPE_OPTIONS,
];

function isActor(value: string | undefined): value is ActorType {
  return ACTOR_TYPE_OPTIONS.some((option) => option.value === value);
}

/** Query string of the list with one parameter replaced, page dropped. */
function listHref(
  params: { search?: string; actor?: ActorType | "all" },
  next: { actor?: ActorType | "all" },
): Route {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  const actor = next.actor ?? params.actor ?? "all";
  if (actor !== "all") query.set("actor", actor);
  const queryString = query.toString();
  return `${routes.admin.users()}${queryString ? `?${queryString}` : ""}` as Route;
}

/**
 * Administrators only: everything, header included, renders after the server
 * check, so a non-admin gets the not-found page and no user data.
 */
async function UsersContent({
  searchParams,
}: {
  searchParams: UsersSearchParams;
}) {
  // A request value first, then the current actor (requireAdminPage)
  const params = await searchParams;
  await connection();
  await requireAdminPage();

  const search = params.search?.trim();
  const actor: ActorType | "all" = isActor(params.actor) ? params.actor : "all";
  const page = parsePageParam(params.page);
  const poc = isPocMode();

  const data = await getUsersPage({
    search,
    actor,
    page,
    pageSize: DEFAULT_PAGE_SIZE,
  });
  const activity = await getUsersActivity(data.users.map((user) => user.id));

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title="Utenti"
        description="Gestisci chi accede all'applicazione"
        breadcrumbs={sectionTrail(SECTIONS.users)}
        actionBtns={
          !poc ? (
            <Link
              href={routes.admin.newUser()}
              className={buttonVariants({ variant: "default", size: "sm" })}
            >
              <Plus className="mr-1 size-4" />
              Nuovo utente
            </Link>
          ) : undefined
        }
      />
      <div className="flex flex-col gap-3">
        <UrlSearchBar placeholder="Cerca per nome o email" />
        <nav aria-label="Filtra per attore" className="flex flex-wrap gap-2">
          {ACTOR_FILTERS.map((option) => (
            <Link
              key={option.value}
              href={listHref({ search, actor }, { actor: option.value })}
              aria-current={actor === option.value ? "page" : undefined}
              className={buttonVariants({
                variant: actor === option.value ? "secondary" : "outline",
                size: "sm",
              })}
            >
              {option.label}
            </Link>
          ))}
        </nav>
      </div>
      <div className="flex flex-col gap-6">
        {data.users.length === 0 ? (
          <p className="text-muted-foreground text-sm">Nessun utente trovato</p>
        ) : (
          <UsersTable users={data.users} activity={activity} />
        )}
        <UrlPagination
          pagination={data}
          itemLabel="utente"
          itemLabelPlural="utenti"
        />
      </div>
    </div>
  );
}

export default function UsersPage({
  searchParams,
}: {
  searchParams: UsersSearchParams;
}) {
  return (
    <Suspense fallback={<UsersListSkeleton />}>
      <UsersContent searchParams={searchParams} />
    </Suspense>
  );
}
