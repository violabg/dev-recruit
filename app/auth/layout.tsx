import { BrandLockup } from "@/components/brand/spindox";
import { ThemeToggle } from "@/components/theme-toggle";
import Link from "next/link";
import type React from "react";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <header className="top-0 z-30 sticky flex items-center gap-4 bg-background supports-backdrop-filter:bg-background/80 backdrop-blur-md px-6 border-b h-16">
        <Link href="/" aria-label="Spindox DevRecruit, pagina iniziale">
          <BrandLockup />
        </Link>
        <div className="flex items-center gap-4 ml-auto">
          <ThemeToggle />
        </div>
      </header>
      {children}
    </>
  );
}
