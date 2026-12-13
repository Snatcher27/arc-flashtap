const VARIANTS = {
  primary: "bg-accent text-black hover:bg-yellow-300",
  secondary: "border border-line bg-panel text-white hover:border-zinc-500",
  danger: "bg-red-500 text-white hover:bg-red-400",
  ghost: "text-zinc-300 hover:text-white",
};

export default function Button({ variant = "primary", className = "", loading = false, disabled, children, ...props }) {
  return (
    <button
      {...props}
      disabled={disabled || loading}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${VARIANTS[variant]} ${className}`}
    >
      {loading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />}
      {children}
    </button>
  );
}
