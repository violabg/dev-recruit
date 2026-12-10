"use client";

import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";

export function LogoutButton(props: React.ComponentProps<typeof Button>) {
  const router = useRouter();

  const logout = async () => {
    await authClient.signOut();
    router.push("/auth/login");
  };

  return (
    <Button onClick={logout} {...props}>
      <LogOut className="mr-2 size-4" />
      Logout
    </Button>
  );
}
