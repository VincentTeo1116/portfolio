"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Image from "next/image";
import { motion, useMotionValue, useScroll, useSpring, useTransform } from "motion/react";
import MagneticButton from "@/components/MagneticButton";
import NeuralBackground from "@/components/NeuralBackground";
import SplitText from "@/components/SplitText";
import AnimatedArrow, { FlowArrow } from "@/components/AnimatedArrow";
import ShortcutKey from "@/components/ShortcutKey";
import { openChat } from "@/lib/chat-widget";
import type { Profile } from "@/lib/types";

// Entrance animations are CSS (.enter-* in globals.css) so they run before hydration; this sets each start delay.
const delay = (seconds: number) => ({ "--enter-delay": `${seconds}s` }) as CSSProperties;

// Scroll fade/lift thresholds assume desktop's side-by-side layout, so just skip them on mobile's stacked one.
function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 640px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return isDesktop;
}

const HERO_BUTTON =
  "flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2 py-2.5 text-[13px] font-semibold transition-colors duration-200 active:scale-95 sm:inline-flex sm:w-auto sm:gap-2 sm:px-6 sm:py-3 sm:text-sm";

const ICON_PATHS = {
  projects: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  chat: <><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" /><path d="M9 11h6M9 14h3.5" /></>,
  resume: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></>,
};

function ButtonIcon({ name }: { name: keyof typeof ICON_PATHS }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {ICON_PATHS[name]}
    </svg>
  );
}

// Which section each step of the data, models, software idea leads to.
const PIPELINE = [
  { stage: "Data", label: "Research", href: "#research" },
  { stage: "Models", label: "Model demos", href: "#model-demo" },
  { stage: "Software", label: "Projects", href: "#projects" },
];

export default function Hero({ profile }: { profile: Profile }) {
  const rotateX = useMotionValue(0);
  const rotateY = useMotionValue(0);
  const springRotateX = useSpring(rotateX, { stiffness: 150, damping: 15 });
  const springRotateY = useSpring(rotateY, { stiffness: 150, damping: 15 });
  const isDesktop = useIsDesktop();

  // The glow drifts slower than the page; the content eases up and fades.
  const { scrollY } = useScroll();
  const glowY = useTransform(scrollY, [0, 700], [0, 200]);
  const contentY = useTransform(scrollY, [0, 500], [0, 80]);
  const contentOpacity = useTransform(scrollY, [0, 420], [1, 0]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    rotateY.set(x * 12);
    rotateX.set(-y * 12);
  };

  const handleMouseLeave = () => {
    rotateX.set(0);
    rotateY.set(0);
  };

  return (
    <section id="top" className="relative isolate overflow-hidden pt-24 pb-14 sm:pt-40 sm:pb-28">
      <NeuralBackground />
      <motion.div aria-hidden="true" style={{ y: glowY }} className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -top-40 left-1/2 h-[560px] w-[560px] -translate-x-1/2 glow glow-indigo opacity-[var(--blob-opacity)]" />
      </motion.div>

      <motion.div
        style={{ y: isDesktop ? contentY : 0, opacity: isDesktop ? contentOpacity : 1 }}
        className="mx-auto max-w-6xl px-6 grid gap-8 sm:gap-12 sm:grid-cols-[1.2fr_0.8fr] items-center"
      >
        <div>
          <p
            style={delay(0.05)}
            className="enter-rise inline-flex items-center rounded-full border border-indigo-400/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-600 dark:text-indigo-300 mb-4 sm:mb-6"
          >
            {profile.location}
          </p>

          <h1 className="text-3xl sm:text-6xl font-bold tracking-tight text-foreground leading-[1.05]">
            <SplitText text={`Hi, I'm ${profile.name}.`} label={`Hi, I'm ${profile.name}, an AI/ML developer in ${profile.location}.`} delay={0.15} />
            <span className="mt-2 block overflow-hidden pb-[0.15em] -mb-[0.15em] text-2xl leading-tight sm:text-4xl">
              {/* Two layers on purpose: slide-in outside, looping shimmer inside. On one element the slide kept repeating. */}
              <span style={delay(0.4)} className="enter-word block">
                <span className="block bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 bg-clip-text text-transparent dark:from-indigo-300 dark:via-violet-300 dark:to-fuchsia-300">
                  {profile.tagline}
                </span>
              </span>
            </span>
          </h1>

          <div>
            <p style={delay(0.45)} className="enter-rise mt-4 max-w-xl text-base text-text-secondary leading-relaxed sm:mt-6 sm:text-lg">
              {profile.heroSummary}
            </p>

            {/* Phones get short labels so all three buttons share one row; the full wording comes back from `sm` up. */}
            <div style={delay(0.55)} className="enter-rise mt-6 flex gap-2 sm:mt-10 sm:flex-wrap sm:gap-4">
              <MagneticButton className="min-w-0 flex-1 sm:flex-none">
                <a href="#projects" className={`${HERO_BUTTON} bg-indigo-500 text-white hover:bg-indigo-400 hover:shadow-lg hover:shadow-indigo-500/30`}>
                  <ButtonIcon name="projects" />
                  <span className="sm:hidden">Projects</span>
                  <span className="hidden sm:inline">Explore my projects</span>
                </a>
              </MagneticButton>
              <MagneticButton className="min-w-0 flex-1 sm:flex-none">
                <button type="button" onClick={openChat} className={`${HERO_BUTTON} border border-border text-foreground hover:bg-foreground/5`}>
                  <ButtonIcon name="chat" />
                  <span className="sm:hidden">Ask AI</span>
                  <span className="hidden sm:inline">Chat with my AI assistant</span>
                </button>
              </MagneticButton>
              {/* Recruiters look for the resume first, so it's up here too. Contact owns the modal and listens for this event. */}
              {profile.contact.resumeUrl && (
                <MagneticButton className="min-w-0 flex-1 sm:flex-none">
                  <button
                    type="button"
                    data-analytics-event="resume_open"
                    onClick={() => window.dispatchEvent(new CustomEvent("portfolio:open-resume"))}
                    className={`${HERO_BUTTON} border border-border text-foreground hover:bg-foreground/5`}
                  >
                    <ButtonIcon name="resume" />
                    <span className="sm:hidden">Resume</span>
                    <span className="hidden sm:inline">View resume</span>
                  </button>
                </MagneticButton>
              )}
            </div>

            {profile.availability && (
              <p style={delay(0.6)} className="enter-rise mt-6 inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                {profile.availability}
              </p>
            )}

            <nav aria-label="Jump to a section" style={delay(0.65)} className="enter-rise mt-6 flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-7">
              <ol className="flex flex-wrap items-center gap-2 text-text-subtle sm:gap-x-0 [&_.flow-arrow]:mx-1.5 [&_.flow-arrow]:w-8">
                {PIPELINE.map((step, index) => (
                  <li key={step.href} className="flex items-center">
                    <a
                      href={step.href}
                      className="group flex flex-col rounded-xl border border-border bg-surface/70 px-3 py-1.5 backdrop-blur-sm transition duration-200 hover:-translate-y-0.5 hover:border-indigo-400/60 hover:shadow-md hover:shadow-indigo-500/10 sm:px-3.5 sm:py-2"
                    >
                      <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-text-subtle transition-colors group-hover:text-indigo-500 dark:group-hover:text-indigo-300">{step.stage}</span>
                      <span className="text-sm font-medium text-foreground">{step.label}</span>
                    </a>
                    {/* Chips wrap on phones and an arrow at a line end points at nothing, so arrows are desktop only. */}
                    {index < PIPELINE.length - 1 && <span className="hidden sm:inline-flex"><FlowArrow /></span>}
                  </li>
                ))}
              </ol>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-text-secondary sm:border-l sm:border-border sm:pl-7">
                <a href="#contact" className="font-medium text-indigo-600 underline-offset-4 hover:underline dark:text-indigo-300">Contact me <AnimatedArrow /></a>
                {profile.contact.github && <a href={profile.contact.github} target="_blank" rel="noreferrer" className="font-medium text-indigo-600 underline-offset-4 hover:underline dark:text-indigo-300">GitHub <AnimatedArrow direction="up-right" /></a>}
              </div>
            </nav>

            <p style={delay(0.65)} className="enter-rise mt-6 hidden text-xs text-text-subtle sm:block">
              Press{" "}
              <kbd className="whitespace-nowrap rounded border border-border bg-surface px-1.5 py-0.5 text-text-secondary"><ShortcutKey /></kbd>{" "}
              to search, or open the terminal in the corner {"↙"}
            </p>
          </div>
        </div>

        <div style={delay(0.2)} className="enter-slide">
          <div
            className="relative mx-auto w-32 sm:w-72"
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
          >
            <div className="absolute -inset-8 rounded-full bg-[radial-gradient(closest-side,rgba(99,102,241,0.5),rgba(217,70,239,0.22)_65%,transparent)]" />
            <motion.div
              style={{ rotateX: springRotateX, rotateY: springRotateY, transformPerspective: 800 }}
              whileHover={{ scale: 1.03 }}
              transition={{ scale: { type: "spring", stiffness: 200, damping: 15 } }}
            >
              <Image
                src={profile.avatarUrl}
                alt={profile.name}
                width={400}
                height={400}
                className="relative rounded-3xl border border-border shadow-2xl"
                sizes="(min-width: 640px) 288px, 128px"
                priority
              />
            </motion.div>
          </div>
        </div>
      </motion.div>

      <motion.div
        aria-hidden
        style={{ opacity: contentOpacity }}
        className="absolute bottom-6 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-2 text-text-subtle sm:flex"
      >
        <span className="text-[10px] uppercase tracking-[0.25em]">Scroll</span>
        <span className="relative h-9 w-5 rounded-full border border-border">
          <motion.span
            className="absolute left-1/2 top-1.5 h-1.5 w-1 -translate-x-1/2 rounded-full bg-indigo-400"
            animate={{ y: [0, 14, 0], opacity: [1, 0.2, 1] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
          />
        </span>
      </motion.div>
    </section>
  );
}
