import Link from "next/link";
import ThemeToggle from "@/components/ThemeToggle";

// The same menu on every page below the homepage, so a visitor (or a search engine) that lands on any one of them can reach all the others.
const LINKS = [
  { href: "/projects", label: "Projects" },
  { href: "/ai-lab", label: "AI lab" },
  { href: "/research", label: "Research" },
  { href: "/writing", label: "Writing" },
  { href: "/services", label: "Services" },
];

// Goes inside a wrapping flex header, after the page's "back" link. On a phone the theme switch sits beside the back link and the
// links get the row below to themselves; from tablet width up everything is on one row with the switch last.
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
