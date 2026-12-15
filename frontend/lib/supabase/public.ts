import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

// No cookies, so pages can stay static. Anon key for public reads only; never use it for writes or admin data.
export function createClient() {
  return createSupabaseClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
}
