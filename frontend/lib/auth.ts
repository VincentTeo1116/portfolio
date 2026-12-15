import "server-only";
import type { User } from "@supabase/supabase-js";
import { isAllowedAdmin } from "@/lib/admin-access";
import { createClient } from "@/lib/supabase/server";

// First line of every admin server action: the proxy guards /admin pages, but an action is its own endpoint.
export async function requireAdmin(): Promise<User> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !isAllowedAdmin(user)) throw new Error("Not authorised");
  return user;
}
