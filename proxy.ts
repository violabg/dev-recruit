import { NextRequest, NextResponse } from "next/server";

import { auth } from "./lib/auth";

/**
 * Sign-in, candidate pages, the guide and the video presentation are public. So is the component
 * storyboard, which exists in development only.
 */
const PUBLIC_PREFIXES = [
  "/auth",
  "/recruiting",
  "/guida",
  "/presentazione",
  ...(process.env.NODE_ENV === "development" ? ["/storyboard"] : []),
];

const isPublic = (pathname: string) =>
  PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));

/**
 * Gate of the private pages, static parts included. The session comes from its
 * signed cookie when that is fresh, otherwise from the database: the renewed
 * cookies travel back on the response, whatever it is, because a server
 * component cannot set them.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname !== "/" && isPublic(pathname)) return NextResponse.next();

  const { response: session, headers } = await auth.api.getSession({
    headers: request.headers,
    returnHeaders: true,
  });

  const response = route(request, Boolean(session?.user));
  for (const cookie of headers.getSetCookie()) {
    response.headers.append("set-cookie", cookie);
  }
  return response;
}

function route(request: NextRequest, signedIn: boolean): NextResponse {
  const { pathname } = request.nextUrl;

  // The landing page is public, but a signed-in person goes to the dashboard
  if (pathname === "/") {
    return signedIn
      ? NextResponse.redirect(new URL("/dashboard", request.url))
      : NextResponse.next();
  }

  if (signedIn) return NextResponse.next();

  // Preserve the intended destination for redirect after login
  const loginUrl = new URL("/auth/login", request.url);
  loginUrl.searchParams.set("callbackUrl", pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: [
    "/((?!_next|api|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
  ],
};
