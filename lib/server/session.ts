// Signed-in user for route handlers and server components. Runs as the user (RLS on).
import { cache } from "react";
import { isAllowedEmail } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type Session = {
  supabase: Awaited<ReturnType<typeof createClient>>;
  userId: string;
  email: string;
};

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Throws HttpError(401/403) when nobody allowed is signed in. Cached per request. */
export const requireSession = cache(async (): Promise<Session> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const email = (claims?.email as string | undefined) ?? null;
  if (!claims?.sub || !email) throw new HttpError(401, "Not signed in");
  if (!isAllowedEmail(email)) throw new HttpError(403, "Not allowed");
  return { supabase, userId: claims.sub, email };
});

/** Wraps a route handler: turns HttpError and unexpected errors into `{ error }` JSON. */
export function handle<Args extends unknown[]>(fn: (...args: Args) => Promise<Response>) {
  return async (...args: Args): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
      console.error(e);
      return Response.json({ error: "Something went wrong" }, { status: 500 });
    }
  };
}
