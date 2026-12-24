import { PositionFormSkeleton } from "./position-form-skeleton";
import { getApplicationsByPosition } from "@/lib/data/applications";
import { getPositionFieldOptions } from "@/lib/data/reference-data";
import {
  getPathTemplates,
  type PathTemplateRow,
} from "@/lib/data/path-templates";
import { getPositionOwnerOptions, type UserOption } from "@/lib/data/users";
import { requireViewer } from "@/lib/auth-server";
import type { Position } from "@/lib/db-types";
import { Suspense } from "react";
import { PositionForm } from "./position-form";

interface PositionFormWithDataProps {
  position?: Position;
  onCancel?: () => void;
  hasApplications?: boolean;
  pathTemplates?: PathTemplateRow[];
  users?: UserOption[];
}

/**
 * Server component wrapper that fetches reference data from DB
 * and passes it to the client-side PositionForm component.
 * Includes Suspense fallback for graceful loading.
 */
export async function PositionFormWithData({
  position,
  onCancel,
  hasApplications,
  pathTemplates,
  users,
}: PositionFormWithDataProps) {
  const [options, templates, userOptions, viewer, applications] =
    await Promise.all([
      getPositionFieldOptions(),
      pathTemplates ? Promise.resolve(pathTemplates) : getPathTemplates(),
      users ? Promise.resolve(users) : getPositionOwnerOptions(),
      requireViewer(),
      position && hasApplications === undefined
        ? getApplicationsByPosition(position.id)
        : Promise.resolve([]),
    ]);

  return (
    <PositionForm
      position={position}
      onCancel={onCancel}
      hasApplications={hasApplications ?? applications.length > 0}
      pathTemplates={templates}
      users={userOptions}
      currentUserId={viewer.id}
      {...options}
    />
  );
}

/**
 * Wrapper component with Suspense boundary for safe rendering
 */
export function PositionFormLoading(props: PositionFormWithDataProps) {
  return (
    <Suspense
      fallback={<PositionFormSkeleton mode={props.position ? "edit" : "new"} />}
    >
      <PositionFormWithData {...props} />
    </Suspense>
  );
}
