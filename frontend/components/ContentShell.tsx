import Link from "next/link";
import type { ReactNode } from "react";
import SiteNav from "@/components/SiteNav";
import AnimatedArrow from "@/components/AnimatedArrow";

export default function ContentShell({ eyebrow, title, intro, children }: { eyebrow: string; title: string; intro?: string; children: ReactNode }) {
  return (
    <main className="flex-1">
      <header className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-x-5 gap-y-3 px-6 pt-8">
        <Link href="/" className="order-1 min-w-0 flex-1 text-sm font-medium text-text-secondary hover:text-foreground"><AnimatedArrow direction="left" /> Portfolio</Link>
        <SiteNav />
      </header>
      <article className="mx-auto max-w-4xl px-6 pb-24 pt-14">
        <p className="text-xs font-semibold uppercase tracking-widest text-indigo-600 dark:text-indigo-300">{eyebrow}</p>
        <h1 className="mt-4 max-w-3xl text-3xl font-bold leading-tight tracking-tight text-foreground sm:text-5xl">{title}</h1>
        {intro && <p className="mt-6 max-w-3xl text-lg leading-relaxed text-text-secondary">{intro}</p>}
        {children}
      </article>
    </main>
  );
}
