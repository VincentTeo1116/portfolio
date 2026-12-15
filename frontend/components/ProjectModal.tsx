"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { motion } from "motion/react";
import ProjectMedia from "@/components/ProjectMedia";
import AnimatedArrow from "@/components/AnimatedArrow";

export type PreviewItem = {
  title: string;
  description: string;
  tags?: string[];
  image: string;
  screenshots?: string[];
  demoVideoUrl?: string;
  links: { label: string; url: string }[];
  // Link to the full write-up, e.g. /projects/{slug}. Omit for things like research papers that have none.
  caseStudyHref?: string;
  role?: string;
  impact?: string;
};

export default function ProjectModal({
  project,
  onClose,
}: {
  project: PreviewItem;
  onClose: () => void;
}) {
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  const primaryLink = project.links[0];

  // Rendered into <body>: content-visibility on page sections would trap a fixed overlay inside its section.
  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/80 p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <ProjectMedia
          title={project.title}
          image={project.image}
          screenshots={project.screenshots}
          demoVideoUrl={project.demoVideoUrl}
          aspectClassName="aspect-[8/5] max-h-[45dvh]"
        >
          <button
            onClick={onClose}
            aria-label="Close preview"
            className="absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
          >
            &times;
          </button>
        </ProjectMedia>

        <div className="overflow-y-auto p-6">
          <h3 className="font-semibold text-foreground text-lg">{project.title}</h3>
          {project.role && <p className="mt-1 text-xs text-text-subtle">{project.role}</p>}
          <p className="mt-2 text-sm text-text-secondary leading-relaxed">{project.description}</p>
          {project.impact && (
            <p className="mt-3 rounded-lg border border-indigo-400/30 bg-indigo-500/10 px-3 py-2 text-sm font-medium text-indigo-600 dark:text-indigo-300">
              {project.impact}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            {(project.tags ?? []).map((t) => (
              <span
                key={t}
                className="rounded-full bg-surface-hover border border-border px-2.5 py-1 text-xs text-text-secondary"
              >
                {t}
              </span>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            {primaryLink && (
              <a
                href={primaryLink.url}
                target="_blank"
                rel="noreferrer"
                className="rounded-full bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white transition-all hover:bg-indigo-400 hover:scale-105 active:scale-95"
              >
                {primaryLink.label} <AnimatedArrow direction="up-right" />
              </a>
            )}
            {project.links.slice(1).map((l) => (
              <a
                key={l.label}
                href={l.url}
                target="_blank"
                rel="noreferrer"
                className="rounded-full border border-border px-5 py-2.5 text-sm font-semibold text-foreground transition-all hover:bg-foreground/10 hover:scale-105 active:scale-95"
              >
                {l.label}
              </a>
            ))}
            {project.caseStudyHref && (
              <Link
                href={project.caseStudyHref}
                className="inline-flex items-center gap-1 rounded-full border border-border px-5 py-2.5 text-sm font-semibold text-foreground transition-all hover:bg-foreground/10 hover:scale-105 active:scale-95"
              >
                Full case study <AnimatedArrow />
              </Link>
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
    ,
    document.body
  );
}
