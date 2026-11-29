import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isAllowedEmail } from "@/lib/auth";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./env";

// /api/cron checks its own secret (it is called by the database scheduler, not a signed-in person).
const PUBLIC_PATHS = ["/login", "/api/cron"];

// Refreshes the session cookie and gates every page and API route.
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const email = (data?.claims?.email as string | undefined) ?? null;
  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(p + "/"));
  const isApi = path.startsWith("/api/");

  // Keep the refreshed cookies on any redirect we return.
  const redirectTo = (to: string, search = "") => {
    const url = request.nextUrl.clone();
    url.pathname = to;
    url.search = search;
    const r = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => r.cookies.set(c));
    return r;
  };

  if (email && !isAllowedEmail(email)) {
    await supabase.auth.signOut();
    if (isApi) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
    return redirectTo("/login", "?error=not_allowed");
  }

  if (!email && !isPublic) {
    if (isApi) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
    return redirectTo("/login");
  }

  if (email && isPublic) return redirectTo("/home");

  return response;
}
