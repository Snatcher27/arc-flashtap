export default function Card({ className = "", children, ...props }) {
  return (
    <div {...props} className={`rounded-3xl border border-line bg-panel p-5 ${className}`}>
      {children}
    </div>
  );
}
