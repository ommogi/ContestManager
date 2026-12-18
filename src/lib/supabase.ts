import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | undefined;

/**
 * Browser client. The session stays in localStorage under the key the Nuxt app
 * used, so nobody has to sign in again, and the implicit flow is kept on
 * purpose: with PKCE a recovery email opened on another device would not work.
 */
export function getSupabase(): SupabaseClient {
  client ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: "contest-saas-auth",
    },
  });
  return client;
}
