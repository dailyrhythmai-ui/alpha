/**
 * Wraps a server-function handler so raw Postgres / Supabase errors never
 * reach the client. The full error is logged server-side (Cloudflare logs)
 * with a short correlation id; the client receives a generic message.
 *
 * Usage:
 *   .handler(safeHandler(async ({ data, context }) => { ... }))
 */
const GENERIC_MESSAGE = "Something went wrong. Please try again.";

function corrId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function safeHandler<Args, Result>(
  fn: (args: Args) => Promise<Result>,
): (args: Args) => Promise<Result> {
  return async (args: Args) => {
    try {
      return await fn(args);
    } catch (err) {
      const id = corrId();
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[srv:${id}]`, msg, err);
      // Re-throw a sanitised error. TanStack will serialise this to the client.
      throw new Error(`${GENERIC_MESSAGE} (ref ${id})`);
    }
  };
}

/**
 * Throws a sanitised error from a Supabase response. Logs the original
 * details server-side. Use inside server handlers when you specifically
 * want to surface Supabase failures without leaking schema info.
 */
export function throwSupabaseError(
  error: { message: string } | null | undefined,
  op: string,
): asserts error is null | undefined {
  if (!error) return;
  const id = corrId();
  console.error(`[srv:${id}] ${op}:`, error.message);
  throw new Error(`${GENERIC_MESSAGE} (ref ${id})`);
}
