export default function Card({ className = "", children, ...props }) {
  return (
    <div {...props} className={`rounded-2xl border border-line bg-panel p-5 shadow-[0_8px_30px_rgb(0_0_0/0.06)] ${className}`}>
      {children}
    </div>
  );
}
