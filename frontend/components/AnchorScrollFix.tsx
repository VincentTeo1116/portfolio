"use client";

import { useEffect } from "react";

// Sections below the fold are not laid out until they come near the screen (content-visibility in globals.css), so the browser
// starts a jump to "#research" with guessed heights and can stop hundreds of pixels short the first time. Once the page has
// come to rest, this checks where the target really is and finishes the jump.
const SETTLE_CHECK_MS = 100;
const STILL_CHECKS = 3;
const MAX_CORRECTIONS = 3;

export default function AnchorScrollFix() {
  useEffect(() => {
    let timer: number | undefined;
    const cancel = () => window.clearTimeout(timer);

    const finish = (target: HTMLElement, corrections: number) => {
      let lastY = window.scrollY;
      let still = 0;
      const check = () => {
        still = Math.abs(window.scrollY - lastY) < 1 ? still + 1 : 0;
        lastY = window.scrollY;
        if (still < STILL_CHECKS) {
          timer = window.setTimeout(check, SETTLE_CHECK_MS);
          return;
        }
        const offset = target.getBoundingClientRect().top - (parseFloat(getComputedStyle(target).scrollMarginTop) || 0);
        const atPageEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
        if (Math.abs(offset) < 4 || corrections <= 0 || (offset > 0 && atPageEnd)) return;
        target.scrollIntoView({ behavior: "smooth", block: "start" });
        finish(target, corrections - 1);
      };
      timer = window.setTimeout(check, SETTLE_CHECK_MS);
    };

    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.('a[href^="#"]');
      const id = decodeURIComponent(link?.getAttribute("href")?.slice(1) ?? "");
      const target = id ? document.getElementById(id) : null;
      if (!target) return;
      cancel();
      finish(target, MAX_CORRECTIONS);
    };

    // If the visitor starts scrolling themselves, leave the page where they put it.
    const userEvents = ["wheel", "touchstart", "keydown"] as const;
    document.addEventListener("click", onClick);
    userEvents.forEach((name) => window.addEventListener(name, cancel, { passive: true }));
    return () => {
      cancel();
      document.removeEventListener("click", onClick);
      userEvents.forEach((name) => window.removeEventListener(name, cancel));
    };
  }, []);

  return null;
}
