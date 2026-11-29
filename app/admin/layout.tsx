import { AppShell } from "@/components/dashboard/app-shell";

/**
 * Admin area shell: the same sidebar and header as the work area. The guard
 * is on every page (requireAdminPage after a request value), because a layout
 * does not re-run on client navigations.
 */
export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AppShell>{children}</AppShell>;
}
