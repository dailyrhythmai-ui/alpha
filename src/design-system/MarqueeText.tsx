import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface MarqueeTextProps {
  text: string;
  /** Applied to the outer wrapper so callers control colour / size. */
  className?: string;
}

/**
 * Auto-scrolling text that only animates when the content overflows
 * its container. Falls back to a truncated, static label when it fits
 * or when the user prefers reduced motion. CSS keyframes live in
 * `src/styles.css` (`.animate-marquee`).
 */
export function MarqueeText({ text, className }: MarqueeTextProps) {
  const wrapperRef = useRef<HTMLSpanElement | null>(null);
  const innerRef = useRef<HTMLSpanElement | null>(null);
  const [overflowing, setOverflowing] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);

  useEffect(() => {
    const wrap = wrapperRef.current;
    const inner = innerRef.current;
    if (!wrap || !inner) return;
    const measure = () => {
      setOverflowing(inner.scrollWidth - 1 > wrap.clientWidth);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(wrap);
    ro.observe(inner);
    return () => ro.disconnect();
  }, [text]);

  const animate = overflowing && !reduced;

  return (
    <span ref={wrapperRef} className={cn("block overflow-hidden whitespace-nowrap", className)}>
      <span
        ref={innerRef}
        className={cn(
          "inline-block",
          animate ? "animate-marquee" : "max-w-full truncate align-bottom",
        )}
      >
        {text}
      </span>
    </span>
  );
}
