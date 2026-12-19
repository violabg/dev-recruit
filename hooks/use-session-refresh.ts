"use client";

import { toast } from "@/components/ui/toast";
import { authClient } from "@/lib/auth-client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Keeps the session alive while a tab stays open on the same page, and leaves
 * for the login when it has ended. The server already checked the session to
 * render the page, so the first check runs after one interval.
 *
 * A failed request says nothing about the session (offline, server restart):
 * the next round tries again.
 *
 * @param interval - Check interval in milliseconds (default: 5 minutes)
 */
export function useSessionRefresh(interval = 5 * 60 * 1000) {
  const router = useRouter();

  useEffect(() => {
    const checkSession = async () => {
      const { data, error } = await authClient.getSession();
      if (error || data?.user) return;
      toast.error("La tua sessione è scaduta. Accedi di nuovo.");
      router.push("/auth/login");
    };

    const timer = setInterval(
      () => void checkSession().catch(() => {}),
      interval,
    );
    return () => clearInterval(timer);
  }, [interval, router]);
}
