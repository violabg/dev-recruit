"use client";

import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { LogOut } from "lucide-react";

export function LogoutButton(props: React.ComponentProps<typeof Button>) {
  const logout = async () => {
    await authClient.signOut();
    // A full load: the pages kept in memory belong to the person who leaves
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/auth/login");
  };

  return (
    <Button onClick={logout} {...props}>
      <LogOut className="mr-2 size-4" />
      Logout
    </Button>
  );
}
