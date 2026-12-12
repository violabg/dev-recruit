import { cn } from "cn";
import { DemoBridgeListener } from "@/components/demo/demo-bridge-listener";
import { ThemeProvider } from "@/components/theme-provider";
import { ConfirmDialogHost } from "@/components/ui/confirm-dialog";
import { AppToaster } from "@/components/ui/toast";
import { UiSdkAgent } from "@/components/ui-sdk-agent";
import { isPocMode } from "@/lib/poc";
import type { Metadata, Viewport } from "next";
import {
  Geist_Mono,
  IBM_Plex_Sans,
  Schibsted_Grotesk,
} from "next/font/google";
import { Suspense, type ReactNode } from "react";
import "./globals.css";

/** UI + body text: engineered, highly legible, tabular figures available */
const plexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  axes: ["wdth"],
});

/** Display: titles, counts and station labels */
const schibsted = Schibsted_Grotesk({
  subsets: ["latin"],
  variable: "--font-display",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "DevRecruit AI",
  description: "AI-powered technical recruitment platform",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: [
    {
      media: "(prefers-color-scheme: light)",
      color: "oklch(0.962 0.009 247)",
    },
    {
      media: "(prefers-color-scheme: dark)",
      color: "oklch(0.185 0.028 257)",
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
        plexSans.variable,
        schibsted.variable,
        geistMono.variable,
      )}
      suppressHydrationWarning
    >
      <body
        className="bg-background min-h-dvh font-sans text-foreground antialiased"
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <UiSdkAgent />
          {poc && (
            <Suspense fallback={null}>
              <DemoBridgeListener />
            </Suspense>
          )}
          <ConfirmDialogHost />
          <div className="relative min-h-dvh">{children}</div>
          <AppToaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
