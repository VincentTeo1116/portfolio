import Link from "next/link";
import ThemeToggle from "@/components/ThemeToggle";

// Same menu on every page below the homepage, so a visitor or search engine landing anywhere can reach the rest.
const LINKS = [
  { href: "/projects", label: "Projects" },
  { href: "/ai-lab", label: "AI lab" },
  { href: "/research", label: "Research" },
  { href: "/writing", label: "Writing" },
  { href: "/services", label: "Services" },
];

// Goes in a wrapping flex header after the "back" link, so on phones the links drop to their own row.
export default function SiteNav() {
  return (
    <>
      <div className="order-2 sm:order-3"><ThemeToggle /></div>
      <nav aria-label="Explore the portfolio" className="order-3 flex w-full flex-wrap items-center gap-x-4 gap-y-2 text-sm text-text-secondary sm:order-2 sm:w-auto">
        {LINKS.map((link) => (
          <Link key={link.href} href={link.href} className="inline-flex min-h-8 items-center hover:text-foreground">{link.label}</Link>
        ))}
      </nav>
    </>
  );
}
