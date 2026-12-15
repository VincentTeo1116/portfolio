"use client";

import { useEffect, useState } from "react";
import { AnimatePresence } from "motion/react";
import dynamic from "next/dynamic";

// Loaded on first open: most visitors never open it, so it shouldn't be in the initial bundle.
const TestimonialModal = dynamic(() => import("@/components/TestimonialModal"));

// Mounted once at the page root (like MeetingRequestLauncher) so it can be opened from anywhere.
export default function TestimonialLauncher() {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    function onExternalOpen() {
      setIsOpen(true);
    }
    window.addEventListener("portfolio:open-testimonial-request", onExternalOpen);
    return () => window.removeEventListener("portfolio:open-testimonial-request", onExternalOpen);
  }, []);

  return <AnimatePresence>{isOpen && <TestimonialModal onClose={() => setIsOpen(false)} />}</AnimatePresence>;
}
