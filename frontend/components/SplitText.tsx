import { Fragment, type CSSProperties } from "react";

/** Words slide up one after another in pure CSS, so it runs before hydration. */
export default function SplitText({
  text,
  label,
  className = "",
  delay = 0,
  stagger = 0.07,
}: {
  text: string;
  /** What screen readers and search engines read in place of the animated words. Defaults to the text itself. */
  label?: string;
  className?: string;
  delay?: number;
  stagger?: number;
}) {
  const words = text.split(" ");

  return (
    <span className={className}>
      {/* aria-label isn't allowed on a bare span, so screen readers get real text and the animated spans are hidden. */}
      <span className="sr-only">{label ?? text}</span>
      {words.map((word, i) => (
        <Fragment key={i}>
          <span aria-hidden className="inline-block overflow-hidden pb-[0.12em] -mb-[0.12em] align-bottom">
            <span
              className="enter-word inline-block"
              style={{ "--enter-delay": `${delay + i * stagger}s` } as CSSProperties}
            >
              {word}
            </span>
          </span>
          {/* The separator lives between the word blocks: a space inside an inline-block is collapsed away. */}
          {i < words.length - 1 ? " " : ""}
        </Fragment>
      ))}
    </span>
  );
}
