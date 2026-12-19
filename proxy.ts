import { NextRequest, NextResponse } from "next/server";

import { auth } from "./lib/auth";

/**
 * Sign-in, candidate pages and the guide are public. So is the component
 * storyboard, which exists in development only.
 */
const PUBLIC_PREFIXES = [
  "/auth",
  "/recruiting",
  "/guida",
  ...(process.env.NODE_ENV === "development" ? ["/storyboard"] : []),
];

export async function proxy(request: NextRequest) {
  const session = await auth.api.getSession({
    headers: request.headers,
  });
  const { pathname } = request.nextUrl;

  // Root path handling: redirect authenticated users to dashboard
  if (pathname === "/") {
    return session?.user
      ? NextResponse.redirect(new URL("/dashboard", request.url))
      : NextResponse.next();
  }

  // Protected routes: if user is not authenticated and not in a public path, redirect
  if (
    !session?.user &&
    !PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  ) {
    // Preserve the intended destination for redirect after login
    const loginUrl = new URL("/auth/login", request.url);
    loginUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Allow request to continue
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next|api|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
  ],
};
