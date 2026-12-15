"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const isApple = () => /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);

/** "⌘K" on Apple devices, "Ctrl K" everywhere else, which is also the server-rendered default. */
export default function ShortcutKey() {
  const apple = useSyncExternalStore(subscribe, isApple, () => false);
  return apple ? "⌘K" : "Ctrl K";
}
