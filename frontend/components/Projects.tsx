"use client";

import { useEffect, useState, ViewTransition } from "react";
import dynamic from "next/dynamic";
import FitImage from "@/components/FitImage";
import Link from "next/link";
import { AnimatePresence } from "motion/react";
import Reveal from "@/components/Reveal";
import SectionHeading from "@/components/SectionHeading";
import TiltCard from "@/components/TiltCard";
import AnimatedArrow from "@/components/AnimatedArrow";
import { hasCaseStudy } from "@/lib/project-case-study";
import type { Project } from "@/lib/types";

// Loaded on first open: most visitors never open it, so it shouldn't be in the initial bundle.
const ProjectModal = dynamic(() => import("@/components/ProjectModal"));

// Collapsed view shows this many on every screen size, so a project never appears on desktop but not on a phone.
const COLLAPSED_COUNT = 4;
// Award winners are picked first, then featured projects, then the rest in their admin order.
const highlightRank = (p: Project) => (p.award ? 0 : p.featured ? 1 : 2);

export default function Projects({ projects }: { projects: Project[] }) {
  const [previewSlug, setPreviewSlug] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const shownSlugs = [...projects]
    .sort((a, b) => highlightRank(a) - highlightRank(b))
    .slice(0, COLLAPSED_COUNT)
    .map((p) => p.slug);
  const hiddenCount = projects.length - shownSlugs.length;

  // A deep link (#project-<slug>) or palette jump to a collapsed project has to open the list first.
  useEffect(() => {
    const reveal = (slug: string) => {
      if (document.getElementById(`project-${slug}`)?.offsetParent === null) setExpanded(true);
    };
    const fromHash = () => {
      const m = window.location.hash.match(/^#project-(.+)$/);
      if (m) reveal(m[1]);
    };
    const fromEvent = (e: Event) => reveal(String((e as CustomEvent).detail).replace(/^project-/, ""));
    fromHash();
    window.addEventListener("hashchange", fromHash);
    window.addEventListener("portfolio:reveal-project", fromEvent);
    return () => {
      window.removeEventListener("hashchange", fromHash);
      window.removeEventListener("portfolio:reveal-project", fromEvent);
    };
  }, []);

  function toggle() {
    setExpanded((open) => !open);
    if (expanded) document.getElementById("projects")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  const previewProject = projects.find((p) => p.slug === previewSlug) ?? null;

  return (
    <section id="projects" className="py-24 sm:py-32">
      <div className="mx-auto max-w-6xl px-6">
        <SectionHeading eyebrow="Selected work" title="AI systems & software I've built">
          <p className="mt-4 max-w-2xl leading-relaxed text-text-secondary">Explore the problem, implementation, engineering decisions, and evidence behind each project.</p>
        </SectionHeading>

        <div className="mt-12 grid grid-cols-1 gap-8 sm:grid-cols-2">
          {projects.map((p, i) => {
            const previewable = (p.screenshots?.length ?? 0) > 0 || !!p.demoVideoUrl;
            const visibility = expanded || shownSlugs.includes(p.slug) ? "" : "hidden";
            return (
              <Reveal key={p.slug} className={visibility} delay={i * 80} direction={i % 2 === 0 ? "left" : "right"}>
                <TiltCard
                  id={`project-${p.slug}`}
                  className="group h-full scroll-mt-24 rounded-2xl border border-border bg-surface overflow-hidden transition-colors duration-300 hover:border-indigo-400/40 hover:shadow-2xl hover:shadow-indigo-500/10 target:border-indigo-400/70 target:ring-2 target:ring-indigo-400/40"
                >
                  {/* Same name as the media on /projects/[slug]: opening the case study grows this image into that page's header. */}
                  <ViewTransition name={`project-media-${p.slug}`} share="morph" default="none">
                  <div
                    className={`relative aspect-[8/5] overflow-hidden ${previewable ? "cursor-pointer" : ""}`}
                    onClick={previewable ? () => setPreviewSlug(p.slug) : undefined}
                  >
                    <FitImage
                      src={p.image}
                      alt={p.title}
                      sizes="(min-width: 1152px) 536px, (min-width: 640px) calc(50vw - 40px), calc(100vw - 48px)"
                      className="transition-transform duration-500 group-hover:scale-105"
                    />
                    {/* One wrapping row, so a project that is both featured and an award winner shows two badges side by side instead of one on top of the other. */}
                    {(p.featured || p.award) && (
                      <div className="absolute inset-x-3 top-3 flex flex-wrap gap-2">
                        {p.award && (
                          <span className="rounded-full bg-amber-400 px-2.5 py-1 text-xs font-medium text-amber-950">{p.award}</span>
                        )}
                        {p.featured && (
                          <span className="rounded-full bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white">Featured</span>
                        )}
                      </div>
                    )}
                  </div>
                  </ViewTransition>
                  <div className="p-6">
                    <h3 className="font-semibold text-foreground text-lg">
                      <Link href={`/projects/${p.slug}`} className="transition-colors hover:text-indigo-500 dark:hover:text-indigo-300">
                        {p.title}
                      </Link>
                    </h3>
                    <p className="mt-2 line-clamp-4 text-sm text-text-secondary leading-relaxed">{p.description}</p>
                    {p.impact && (
                      <p className="mt-2 text-xs font-medium text-indigo-600 dark:text-indigo-300">{p.impact}</p>
                    )}
                    <div className="mt-4 flex flex-wrap gap-2">
                      {p.tags.map((t) => (
                        <span
                          key={t}
                          className="rounded-full bg-surface-hover border border-border px-2.5 py-1 text-xs text-text-secondary transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-400/50 hover:bg-indigo-500/10 hover:text-foreground"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                    <div className="mt-5 flex flex-wrap gap-4">
                      {hasCaseStudy(p.caseStudy) && (
                        <Link
                          href={`/projects/${p.slug}`}
                          className="group/link inline-flex items-center gap-1 text-sm font-medium text-indigo-600 dark:text-indigo-300 transition-colors hover:text-indigo-500 dark:hover:text-indigo-200"
                        >
                          Case study
                          <AnimatedArrow />
                        </Link>
                      )}
                      {p.links.map((l) => (
                        <a
                          key={l.label}
                          href={l.url}
                          target="_blank"
                          rel="noreferrer"
                          className="group/link inline-flex items-center gap-1 text-sm font-medium text-indigo-600 dark:text-indigo-300 transition-colors hover:text-indigo-500 dark:hover:text-indigo-200"
                        >
                          {l.label}
                          <AnimatedArrow direction="up-right" />
                        </a>
                      ))}
                    </div>
                  </div>
                </TiltCard>
              </Reveal>
            );
          })}
        </div>

        {hiddenCount > 0 && (
          <div className="mt-10">
            <button
              type="button"
              onClick={toggle}
              aria-expanded={expanded}
              className="rounded-full border border-border px-6 py-2.5 text-sm font-semibold text-foreground transition-all hover:bg-foreground/10 active:scale-95"
            >
              {expanded ? "Show fewer projects" : `Show all ${projects.length} projects`}
            </button>
          </div>
        )}
        <p className="mt-6">
          <Link href="/projects" className="inline-flex min-h-11 items-center text-sm font-medium text-indigo-600 dark:text-indigo-300">
            See every project on one page <AnimatedArrow />
          </Link>
        </p>
      </div>

      <AnimatePresence>
        {previewProject && (
          <ProjectModal
            project={{ ...previewProject, caseStudyHref: hasCaseStudy(previewProject.caseStudy) ? `/projects/${previewProject.slug}` : undefined }}
            onClose={() => setPreviewSlug(null)}
          />
        )}
      </AnimatePresence>
    </section>
  );
}
