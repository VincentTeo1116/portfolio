// Who may use /admin. No server-only imports here, so proxy.ts can share it with the server actions.

// Supabase "authenticated" only means "has an account", so the email is checked against ADMIN_EMAILS too.
export function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

// With ADMIN_EMAILS unset any signed-in account gets in, so a fresh deploy doesn't lock the owner out.
export function adminAllowListConfigured(): boolean {
  return adminEmails().length > 0;
}

export function isAllowedAdmin(user: { email?: string | null } | null | undefined): boolean {
  if (!user) return false;
  const allowed = adminEmails();
  if (allowed.length === 0) return true;
  return !!user.email && allowed.includes(user.email.toLowerCase());
}
