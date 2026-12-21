import { formatDate, formatDateTime, formatOptional } from "@/lib/utils/dates";
import PageHeader from "@/components/page-header";
import { SECTIONS } from "@/components/dashboard/sections";
import { UserAccessCard } from "@/components/users/user-access-card";
import { UserIdentityCard } from "@/components/users/user-identity-card";
import { UserSessionsCard } from "@/components/users/user-sessions-card";
import { requireAdminPage } from "@/lib/auth-server";
import {
  getSelectableUsers,
  getUserDeletionSummary,
  getUserDetail,
  getUserSessions,
  getUsersActivity,
} from "@/lib/data/users";
import { isPocMode } from "@/lib/poc";
import { sectionTrail } from "@/components/breadcrumbs";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { UserDetailSkeleton } from "../fallbacks";

type UserDetailPageProps = {
  params: Promise<{ id: string }>;
};

/**
 * Administrators only: everything renders after the server check. Name and
 * actor are always editable, the ban is the only way to take a user out;
 * sessions and last access are live reads, never cached, and the login-only
 * controls stay hidden under the POC flag.
 */
async function UserDetailContent({ params }: UserDetailPageProps) {
  const { id } = await params;
  await connection();
  const actor = await requireAdminPage();
  const poc = isPocMode();

  const user = await getUserDetail(id);
  if (!user) {
    notFound();
  }

  const [sessions, activity, deletionSummary, selectableUsers] =
    await Promise.all([
      poc ? Promise.resolve([]) : getUserSessions(id),
      poc
        ? Promise.resolve({ [id]: { lastLoginAt: null, activeSessions: 0 } })
        : getUsersActivity([id]),
      getUserDeletionSummary(id),
      getSelectableUsers(),
    ]);
  const lastLoginAt = activity[id]?.lastLoginAt ?? null;
  const isSelf = actor.id === id;
  const reassignCandidates = selectableUsers.filter((entry) => entry.id !== id);

  const createdAt = formatDate(user.createdAt);
  const lastLogin = formatOptional(lastLoginAt, formatDateTime);

  return (
    <div className="flex flex-col gap-6 w-full">
      <PageHeader
        title={user.name}
        description={user.email}
        breadcrumbs={sectionTrail(SECTIONS.users, { label: user.name })}
        info={
          !poc ? (
            <span className="text-muted-foreground text-sm">
              Creato il {createdAt} · Ultimo accesso {lastLogin}
            </span>
          ) : undefined
        }
      />
      <div className="gap-6 grid grid-cols-1 @5xl/page:grid-cols-2">
        <UserIdentityCard user={user} />
        <UserAccessCard
          user={user}
          isSelf={isSelf}
          deletionSummary={deletionSummary}
          reassignCandidates={reassignCandidates}
          defaultRecipientId={actor.id}
        />
      </div>
      {!poc && <UserSessionsCard userId={id} sessions={sessions} />}
    </div>
  );
}

export default function UserDetailPage(props: UserDetailPageProps) {
  return (
    <Suspense fallback={<UserDetailSkeleton />}>
      <UserDetailContent {...props} />
    </Suspense>
  );
}
