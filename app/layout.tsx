import { cn } from "cn";
import { DemoBridgeListener } from "@/components/demo/demo-bridge-listener";
import { ThemeProvider } from "@/components/theme-provider";
import { ConfirmDialogHost } from "@/components/ui/confirm-dialog";
import { AppToaster } from "@/components/ui/toast";
import { UiSdkAgent } from "@/components/ui-sdk-agent";
import { getIdentity } from "@/lib/auth-server";
import { isPocMode } from "@/lib/poc";
import { OverlayHost } from "@ui-sdk/react/overlays";
import type { Metadata, Viewport } from "next";
import {
  Geist_Mono,
  Libre_Caslon_Text,
  Red_Hat_Display,
} from "next/font/google";
import { Suspense, type ReactNode } from "react";
import "./globals.css";

/** Spindox brand font: body, H2, H3, numbers and controls */
const redHat = Red_Hat_Display({
  subsets: ["latin"],
  variable: "--font-red-hat",
});

/** Spindox brand font for H1 titles */
const caslon = Libre_Caslon_Text({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-caslon",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "DevRecruit · Spindox",
  description: "AI-powered technical recruitment platform",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: [
    {
      media: "(prefers-color-scheme: light)",
      color: "oklch(0.957 0.004 165)",
    },
    {
      media: "(prefers-color-scheme: dark)",
      color: "oklch(0.165 0 0)",
    },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  const poc = isPocMode();
  return (
    <html
      lang="it"
      data-scroll-behavior="smooth"
      className={cn(
        redHat.variable,
        caslon.variable,
        geistMono.variable,
      )}
      suppressHydrationWarning
    >
      <body
        className="bg-background min-h-dvh font-sans text-foreground antialiased"
      >
        <ThemeProvider>
          <UiSdkAgent />
          {poc && (
            <Suspense fallback={null}>
              <AdminDemoBridge />
            </Suspense>
          )}
          <OverlayHost />
          <ConfirmDialogHost />
          <div className="relative min-h-dvh">{children}</div>
          <AppToaster />
        </ThemeProvider>
      </body>
    </html>
  );
}

async function AdminDemoBridge() {
  const identity = await getIdentity();
  if (!identity || identity.signedIn.actor !== "admin") return null;
  return <DemoBridgeListener />;
}
