import { AppShell } from "@/components/dashboard/app-shell";

/**
 * Work area and admin area share one shell: the sidebar follows the current
 * actor and the header carries the POC user selector.
 */
export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AppShell>{children}</AppShell>;
}
