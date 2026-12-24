// Lime highlighter block behind one or two heading words.
export default function Highlight({ className = "", children }) {
  return <span className={`rounded-sm bg-brand box-decoration-clone px-[0.15em] text-brand-fg ${className}`}>{children}</span>;
}
