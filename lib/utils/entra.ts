import type { ActorType } from "@/lib/prisma/client";

export const ENTRA_ID_PREFIX = "entra:";
export const GUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type DirectoryEmployee = {
  oid: string;
  displayName: string;
  firstName: string | null;
  lastName: string | null;
  email: string;
  jobTitle: string | null;
  department: string | null;
};

export type DirectorySearchResult = DirectoryEmployee & {
  localUserId: string | null;
  actor: ActorType | null;
  banned: boolean;
};

export function isEntraRef(value: string): boolean {
  return value.startsWith(ENTRA_ID_PREFIX);
}

export function parseEntraRef(value: string): string | null {
  if (!isEntraRef(value)) return null;
  const oid = value.slice(ENTRA_ID_PREFIX.length);
  return GUID_REGEX.test(oid) ? oid.toLowerCase() : null;
}
