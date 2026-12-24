"use client";
import { useEffect, useRef } from "react";
import { tiltFor } from "@/lib/motion";

// Leans toward a mouse or trackpad pointer; on touch, globals.css gives a slight press-in.
// className goes on the outer box, innerClassName on the part that tilts (e.g. h-full).
export default function Tilt({ max = 6, className = "", innerClassName = "", onTouchStart, children, ...props }) {
  const box = useRef(null);
  const card = useRef(null);

  useEffect(() => {
    const el = box.current;
    const target = card.current;
    if (!window.matchMedia("(pointer: fine)").matches || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const move = (e) => {
      if (e.pointerType === "touch") return;
      const r = el.getBoundingClientRect();
      const { rx, ry } = tiltFor({ x: e.clientX - r.left, y: e.clientY - r.top, width: r.width, height: r.height }, max);
      target.style.transform = `perspective(800px) rotateX(${rx}deg) rotateY(${ry}deg)`;
    };
    const leave = () => { target.style.transform = ""; };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
      leave();
    };
  }, [max]);

  // Having an onTouchStart at all makes iOS Safari apply :active.
  return (
    <div {...props} ref={box} className={className} onTouchStart={(e) => onTouchStart?.(e)}>
      <div ref={card} className={`ft-tilt ${innerClassName}`}>{children}</div>
    </div>
  );
}
