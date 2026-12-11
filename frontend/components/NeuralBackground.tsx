"use client";

import { useEffect, useRef } from "react";

// A quiet "neural network" behind the hero: drifting dots, each linked to its nearest few, with a pulse of light hopping along
// the links now and then. Purely decorative, so it is hidden from assistive technology, never blocks clicks, stops when it is
// off screen or the tab is hidden, and is a single still picture for visitors who ask for reduced motion.

const LINK_RADIUS = 170;
const LINKS_PER_NODE = 3; // linking only to the nearest few keeps the web tidy instead of a tangle of crossing lines
const AREA_PER_NODE = 12500; // px² of hero per dot, so a phone gets far fewer than a desktop
const MAX_NODES = 85;
const STRENGTH = 0.6;
const POINTER_REACH = 180;

type Node = { x: number; y: number; vx: number; vy: number; glow: number; links: Node[] };
type Pulse = { from: Node; to: Node; progress: number; hops: number };

const between = (a: number, b: number) => a + Math.random() * (b - a);
const distance = (a: Node, b: Node) => Math.hypot(a.x - b.x, a.y - b.y);

export default function NeuralBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const ctx = context;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const pointer = { x: -9999, y: -9999 };
    let width = 0;
    let height = 0;
    let nodes: Node[] = [];
    let pulses: Pulse[] = [];
    let untilNextPulse = 0;
    let frame = 0;
    let lastTime = 0;
    let frameCount = 0;
    let onScreen = true;

    // Colours follow the site theme; read on every draw so switching theme needs no restart.
    const paint = (kind: "line" | "node" | "hot", alpha: number) => {
      const dark = document.documentElement.classList.contains("dark");
      const rgb = { line: dark ? "129,140,248" : "79,70,229", node: dark ? "165,180,252" : "79,70,229", hot: dark ? "232,121,249" : "192,38,211" }[kind];
      return `rgba(${rgb},${Math.max(0, Math.min(1, alpha * STRENGTH * (dark ? 1 : 0.8))).toFixed(3)})`;
    };

    const link = () => {
      for (const node of nodes) {
        node.links = nodes
          .filter((other) => other !== node && distance(node, other) < LINK_RADIUS)
          .sort((a, b) => distance(node, a) - distance(node, b))
          .slice(0, LINKS_PER_NODE);
      }
    };

    const nextFrom = (node: Node, not?: Node) => {
      const options = node.links.filter((other) => other !== not);
      return options.length ? options[Math.floor(Math.random() * options.length)] : null;
    };

    const step = (dt: number) => {
      for (const node of nodes) {
        node.x += node.vx * dt;
        node.y += node.vy * dt;
        node.glow = Math.max(0, node.glow - dt / 900);
        if (node.x < 0 || node.x > width) node.vx *= -1;
        if (node.y < 0 || node.y > height) node.vy *= -1;
      }
      // The dots drift slowly, so who is nearest to whom rarely changes: working it out every few frames is enough.
      if (frameCount++ % 6 === 0) link();

      untilNextPulse -= dt;
      if (untilNextPulse <= 0 && nodes.length) {
        untilNextPulse = between(500, 1300);
        const from = nodes[Math.floor(Math.random() * nodes.length)];
        const to = nextFrom(from);
        if (to) {
          from.glow = 1;
          pulses.push({ from, to, progress: 0, hops: 4 });
        }
      }
      pulses = pulses.filter((pulse) => {
        pulse.progress += dt / 650;
        if (pulse.progress < 1) return true;
        pulse.to.glow = 1;
        const onward = pulse.hops > 0 ? nextFrom(pulse.to, pulse.from) : null;
        if (onward) pulses.push({ from: pulse.to, to: onward, progress: 0, hops: pulse.hops - 1 });
        return false;
      });
    };

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      ctx.lineWidth = 1;
      nodes.forEach((node, index) => {
        for (const other of node.links) {
          if (other.links.includes(node) && index > nodes.indexOf(other)) continue; // a shared link is drawn once
          let alpha = (1 - distance(node, other) / LINK_RADIUS) * 0.55 + 0.08;
          const fromPointer = Math.hypot((node.x + other.x) / 2 - pointer.x, (node.y + other.y) / 2 - pointer.y);
          if (fromPointer < POINTER_REACH) alpha += 0.45 * (1 - fromPointer / POINTER_REACH);
          ctx.strokeStyle = paint("line", alpha);
          ctx.beginPath();
          ctx.moveTo(node.x, node.y);
          ctx.lineTo(other.x, other.y);
          ctx.stroke();
        }
      });
      for (const node of nodes) {
        ctx.fillStyle = node.glow > 0.05 ? paint("hot", 0.5 + node.glow * 0.5) : paint("node", 0.85);
        ctx.beginPath();
        ctx.arc(node.x, node.y, 1.9 + node.glow * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const { from, to, progress } of pulses) {
        const at = (t: number) => [from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t] as const;
        const [tailX, tailY] = at(Math.max(0, progress - 0.35));
        const [x, y] = at(progress);
        const trail = ctx.createLinearGradient(tailX, tailY, x, y);
        trail.addColorStop(0, paint("hot", 0));
        trail.addColorStop(1, paint("hot", 0.9));
        ctx.strokeStyle = trail;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.fillStyle = paint("hot", 1);
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const tick = (now: number) => {
      step(Math.min(50, now - lastTime));
      lastTime = now;
      draw();
      frame = requestAnimationFrame(tick);
    };

    const stop = () => cancelAnimationFrame(frame);
    const run = () => {
      stop();
      if (reduceMotion.matches) return draw(); // one still picture
      if (!onScreen || document.hidden) return;
      lastTime = performance.now();
      frame = requestAnimationFrame(tick);
    };

    const build = () => {
      const box = canvas.getBoundingClientRect();
      if (Math.abs(box.width - width) < 1 && Math.abs(box.height - height) < 80) return; // a phone's address bar hiding is not a resize
      width = box.width;
      height = box.height;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const count = Math.round(Math.max(14, Math.min(MAX_NODES, (width * height) / AREA_PER_NODE)));
      nodes = Array.from({ length: count }, () => ({
        x: between(0, width), y: between(0, height), vx: between(-0.012, 0.012), vy: between(-0.012, 0.012), glow: 0, links: [],
      }));
      pulses = [];
      link();
      run();
    };

    const onPointerMove = (event: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      pointer.x = event.clientX - box.left;
      pointer.y = event.clientY - box.top;
    };

    const visibility = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      run();
    });
    const resize = new ResizeObserver(build);
    // A still picture has to be redrawn when the theme changes; a running one picks the new colours up by itself.
    const theme = new MutationObserver(() => {
      if (reduceMotion.matches) draw();
    });

    build();
    visibility.observe(canvas);
    resize.observe(canvas);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    document.addEventListener("visibilitychange", run);
    reduceMotion.addEventListener("change", run);
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    return () => {
      stop();
      visibility.disconnect();
      resize.disconnect();
      theme.disconnect();
      document.removeEventListener("visibilitychange", run);
      reduceMotion.removeEventListener("change", run);
      window.removeEventListener("pointermove", onPointerMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 h-full w-full [mask-image:linear-gradient(to_bottom,black_70%,transparent)]"
    />
  );
}
