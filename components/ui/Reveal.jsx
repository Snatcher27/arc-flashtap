"use client";
import { useEffect, useRef, useState } from "react";

// Fades and rises into view. Content stays visible without JavaScript: globals.css hides it only
// under data-reveal="on", and shows it anyway after 3 s unless the observer has reported in.
export default function Reveal({ as: Tag = "div", delay = 0, className = "", style, children, ...props }) {
  const ref = useRef(null);
  const [state, setState] = useState(""); // "" -> "is-watched" (off screen) -> "is-in"

  useEffect(() => {
    if (!("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver((entries) => {
      const seen = entries.some((e) => e.isIntersecting);
      setState(seen ? "is-in" : "is-watched");
      if (seen) observer.disconnect();
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  return (
    <Tag {...props} ref={ref} className={`ft-reveal ${state} ${className}`} style={{ "--reveal-delay": `${delay}ms`, ...style }}>
      {children}
    </Tag>
  );
}
