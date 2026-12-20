import { User } from "lucide-react";
import { identicon } from "@/lib/avatar";

// Your own photo when given; otherwise a picture generated from the address (same address → same picture).
export default function Avatar({ address, photo = null, size = 40, className = "" }) {
  const box = { width: size, height: size };
  if (photo)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={photo} alt="" style={box} className={`shrink-0 rounded-full object-cover ${className}`} />;
  if (!address)
    return (
      <span style={box} className={`flex shrink-0 items-center justify-center rounded-full bg-field text-subtle ${className}`}>
        <User size={size * 0.55} />
      </span>
    );
  const { color, cells } = identicon(address);
  return (
    <svg viewBox="-1 -1 7 7" style={box} className={`shrink-0 rounded-full bg-field ${className}`} aria-hidden>
      {cells.map((on, i) => on && <rect key={i} x={i % 5} y={Math.floor(i / 5)} width="1.02" height="1.02" fill={color} />)}
    </svg>
  );
}
