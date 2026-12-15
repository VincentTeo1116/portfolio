// Admin-edited links: only web, mail and on-site paths are rendered, so a stored "javascript:" URL can't run.
export function safeUrl(value: unknown): string {
  if (typeof value !== "string") return "";
  const url = value.trim();
  return /^(https?:\/\/|mailto:|\/(?!\/))/i.test(url) ? url : "";
}

export function safeLinks(value: unknown): { label: string; url: string }[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => ({ label: String(item?.label ?? "").slice(0, 80), url: safeUrl(item?.url) }))
    .filter((link) => link.label && link.url);
}
