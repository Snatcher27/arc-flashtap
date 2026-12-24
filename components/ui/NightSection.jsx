// Black section with a faint grid. .ft-night (globals.css) re-points the colour tokens, so
// text-fg, text-muted, border-line and bg-panel inside it read light-on-dark in both themes.
export default function NightSection({ className = "", children, ...props }) {
  return (
    <section {...props} className={`ft-night w-full ${className}`}>
      {children}
    </section>
  );
}
